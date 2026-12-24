import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { parseAmount, parseDate } from './parsers/amount.js';
import { parseCsv } from './parsers/csv.js';
import { parseOfx } from './parsers/ofx.js';
import { detectFormat, decodeText } from './statement-reader.js';
import { findMatches, suggestKind, withOccurrences } from './suggestions.js';
import { StatementImportsService } from './statement-imports.service.js';

describe('statement amount and date reading', () => {
  it('reads Brazilian and plain numbers', () => {
    expect(parseAmount('R$ 1.234,56')?.toFixed(2)).toBe('1234.56');
    expect(parseAmount('-82,90')?.toFixed(2)).toBe('-82.90');
    expect(parseAmount('1.500')?.toFixed(2)).toBe('1500.00');
    expect(parseAmount('12.50')?.toFixed(2)).toBe('12.50');
    expect(parseAmount('(45,00)')?.toFixed(2)).toBe('-45.00');
    expect(parseAmount('abc')).toBeNull();
  });

  it('accepts only real dates', () => {
    expect(parseDate('05/12/2026')).toBe('2026-12-05');
    expect(parseDate('20261205120000[-3:BRT]')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('hoje')).toBeNull();
  });
});

describe('OFX reader', () => {
  const ofx = readFileSync(
    join(import.meta.dirname ?? __dirname, '__fixtures__', 'sample.ofx'),
    'utf8',
  );
  it('reads SGML statements, skips zero rows and returns the balance', () => {
    const result = parseOfx(ofx);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toMatchObject({
      date: '2026-12-03',
      direction: 'OUT',
      description: 'SUPERMERCADO BOM PRECO',
      externalId: 'A1',
    });
    expect(result.lines[0].amount).toBe('82.90');
    expect(result.lines[1]).toMatchObject({
      direction: 'IN',
      amount: '3500.00',
    });
    expect(result.balance).toBe('1234.5600');
  });
  it('rejects text that is not OFX', () => {
    expect(() => parseOfx('data;valor')).toThrow('OFX');
  });
});

describe('CSV reader', () => {
  it('finds the header after title lines and handles ; with signed amounts', () => {
    const csv = [
      'Extrato conta corrente',
      'Periodo;01/12/2026 a 31/12/2026',
      'Data;Histórico;Valor',
      '03/12/2026;"PIX; MERCADO";-82,90',
      '05/12/2026;SALARIO;3.500,00',
      'linha quebrada',
    ].join('\n');
    const result = parseCsv(csv);
    expect(result.lines).toEqual([
      expect.objectContaining({
        date: '2026-12-03',
        direction: 'OUT',
        amount: '82.90',
        description: 'PIX; MERCADO',
      }),
      expect.objectContaining({ direction: 'IN', amount: '3500.00' }),
    ]);
  });
  it('supports separate debit and credit columns', () => {
    const result = parseCsv(
      'Data,Descrição,Débito,Crédito\n2026-12-03,Farmácia,45.90,\n2026-12-04,Depósito,,100.00',
    );
    expect(result.lines.map((line) => line.direction)).toEqual(['OUT', 'IN']);
    expect(result.lines[0].amount).toBe('45.90');
  });
  it('explains when the columns are missing', () => {
    expect(() => parseCsv('a;b\n1;2')).toThrow('colunas');
  });
});

describe('format detection and decoding', () => {
  it('detects by content first', () => {
    expect(detectFormat('x.bin', Buffer.from('%PDF-1.7 ...'))).toBe('PDF');
    expect(detectFormat('x.txt', Buffer.from('OFXHEADER:100\n<OFX>'))).toBe(
      'OFX',
    );
    expect(detectFormat('mov.csv', Buffer.from('a;b'))).toBe('CSV');
    expect(() => detectFormat('foto.png', Buffer.from('xx'))).toThrow(
      BadRequestException,
    );
  });
  it('reads delimited text sent under a cache name without ".csv" as CSV', () => {
    const csv = 'Data;Descrição;Valor\n01/12/2026;Mercado;-50,00\n';
    expect(detectFormat('7f3a9c', Buffer.from(csv))).toBe('CSV');
    expect(() =>
      detectFormat('7f3a9c', Buffer.from([0, 1, 2, 3, 59, 10, 59, 10])),
    ).toThrow(BadRequestException);
  });
  it('falls back to Windows-1252', () => {
    expect(decodeText(Buffer.from([0x53, 0xe3, 0x6f]))).toBe('São');
  });
});

describe('fingerprints, suggestions and matching', () => {
  const line = (over = {}) => ({
    date: '2026-12-03',
    amount: '10.00',
    direction: 'OUT' as const,
    description: 'Padaria',
    ...over,
  });
  it('keeps two identical lines distinct but is stable across uploads', () => {
    const first = withOccurrences('acc', [line(), line()]);
    const again = withOccurrences('acc', [line(), line()]);
    expect(first[0].fingerprint).not.toBe(first[1].fingerprint);
    expect(first.map((i) => i.fingerprint)).toEqual(
      again.map((i) => i.fingerprint),
    );
    expect(withOccurrences('other', [line()])[0].fingerprint).not.toBe(
      first[0].fingerprint,
    );
  });
  it('uses the bank id when present', () => {
    const a = withOccurrences('acc', [line({ externalId: 'X1' })])[0];
    const b = withOccurrences('acc', [
      line({ externalId: 'X1', description: 'Outro' }),
    ])[0];
    expect(a.fingerprint).toBe(b.fingerprint);
  });
  it('suggests invoice payment, saving and learned categories', () => {
    expect(
      suggestKind(line({ description: 'PAGTO FATURA NUBANK' }), []).kind,
    ).toBe('INVOICE_PAYMENT');
    expect(suggestKind(line({ description: 'Aplicação CDB' }), []).kind).toBe(
      'SAVING',
    );
    const rules = [{ keyword: 'padaria', categoryId: 'cat', type: 'EXPENSE' }];
    expect(suggestKind(line(), rules)).toEqual({
      kind: 'EXPENSE',
      categoryId: 'cat',
    });
    expect(suggestKind(line({ direction: 'IN' }), rules).kind).toBe('INCOME');
  });
  it('matches the closest same-value transaction within 3 days, once each', () => {
    const matches = findMatches(
      [
        { index: 0, line: line() },
        { index: 1, line: line() },
      ],
      [
        { id: 'far', type: 'EXPENSE', amount: '10.0000', date: '2026-12-06' },
        { id: 'near', type: 'EXPENSE', amount: '10.0000', date: '2026-12-04' },
        { id: 'wrong', type: 'INCOME', amount: '10.0000', date: '2026-12-03' },
        { id: 'other', type: 'EXPENSE', amount: '11.0000', date: '2026-12-03' },
      ],
    );
    expect(matches.get(0)).toBe('near');
    expect(matches.get(1)).toBe('far');
  });
});

describe('confirming statement lines', () => {
  const pending = {
    id: 'l',
    importId: 'i',
    userId: 'u',
    accountId: 'acc',
    direction: 'OUT',
    amount: new Prisma.Decimal('10'),
    date: new Date('2026-12-03'),
    description: 'Padaria',
    matchTransactionId: null,
  };
  const build = (claimCount: number) => {
    const tx = {
      statementImportLine: {
        findFirst: jest.fn().mockResolvedValue(pending),
        updateMany: jest.fn().mockResolvedValue({ count: claimCount }),
        update: jest.fn().mockResolvedValue(pending),
        count: jest.fn().mockResolvedValue(1),
      },
      statementImport: { updateMany: jest.fn() },
    };
    const transactions = {
      createInTx: jest.fn().mockResolvedValue({ id: 'tx1' }),
    };
    const service = new StatementImportsService(
      {
        $transaction: (work: (client: object) => unknown) =>
          Promise.resolve(work(tx)),
      } as never,
      { learn: jest.fn() } as never,
      transactions as never,
      {} as never,
      {} as never,
    );
    return { service, tx, transactions };
  };

  it('saves an expense with the statement date and amount, scoped to the owner', async () => {
    const { service, transactions, tx } = build(1);
    await service.confirm('u', 'i', 'l', {
      action: 'EXPENSE',
      categoryId: 'cat',
    });
    expect(transactions.createInTx).toHaveBeenCalledWith(
      tx,
      'u',
      expect.objectContaining({
        accountId: 'acc',
        amount: '10.0000',
        type: 'EXPENSE',
        transactionDate: pending.date,
      }),
    );
    expect(tx.statementImportLine.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'u' }) as unknown,
      }),
    );
  });
  it('refuses a line another request already handled, writing nothing', async () => {
    const { service, transactions } = build(0);
    await expect(
      service.confirm('u', 'i', 'l', { action: 'EXPENSE' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transactions.createInTx).not.toHaveBeenCalled();
  });
  it('approves many lines in one database transaction and names the line that fails', async () => {
    const { service, transactions } = build(1);
    await expect(
      service.confirmBatch('u', 'i', [
        { lineId: 'l', action: 'EXPENSE', categoryId: 'cat' },
        { lineId: 'm', action: 'INCOME' },
      ]),
    ).rejects.toThrow('Linha 2:');
    expect(transactions.createInTx).toHaveBeenCalledTimes(1);
  });
  it('refuses the same line twice in one batch', async () => {
    const { service, transactions } = build(1);
    await expect(
      service.confirmBatch('u', 'i', [
        { lineId: 'l', action: 'EXPENSE' },
        { lineId: 'l', action: 'EXPENSE' },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transactions.createInTx).not.toHaveBeenCalled();
  });
  it('refuses an income action on an outgoing line', async () => {
    const { service } = build(1);
    await expect(
      service.confirm('u', 'i', 'l', { action: 'INCOME' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('does not let a saved line be undone from the import', async () => {
    const tx = {
      statementImportLine: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ ...pending, status: 'IMPORTED' }),
      },
    };
    const service = new StatementImportsService(
      {
        $transaction: (work: (c: object) => unknown) =>
          Promise.resolve(work(tx)),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(service.undo('u', 'i', 'l')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it('rejects uploads without readable lines', async () => {
    const service = new StatementImportsService(
      {
        account: { findFirst: jest.fn().mockResolvedValue({ id: 'acc' }) },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.upload('u', 'acc', {
        originalname: 'x.csv',
        buffer: Buffer.from('Data;Valor\nnada;nada'),
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
