import {
  BadRequestException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Prisma } from './generated/prisma/client.js';
import { isPositiveMoney } from './common/validation/money.js';
import { parseCalendarDate } from './common/validation/calendar-date.js';
import { BatchRequestDto } from './modules/transactions/dto/batch.dto.js';
import { CreateTransactionDto } from './modules/transactions/dto/create-transaction.dto.js';
import { BatchService } from './modules/transactions/batch.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { MonthlySheetService } from './modules/monthly-sheet/monthly-sheet.service.js';

const callArg = <T = unknown>(fn: jest.Mock, call: number) =>
  (fn.mock.calls as unknown[][])[call][0] as T;
const run = (tx: object) =>
  jest.fn((work: (client: object) => unknown) => Promise.resolve(work(tx)));

describe('shared validators', () => {
  it('rejects zero and malformed money', () => {
    expect(isPositiveMoney('0')).toBe(false);
    expect(isPositiveMoney('0.00')).toBe(false);
    expect(isPositiveMoney('12.345')).toBe(true);
    expect(isPositiveMoney('12.345', 2)).toBe(false);
    expect(isPositiveMoney('1,5')).toBe(false);
    expect(isPositiveMoney(10)).toBe(false);
    expect(isPositiveMoney('0.01')).toBe(true);
  });
  it('does not let 31/02 roll over to March', () => {
    expect(parseCalendarDate('2026-02-31')).toBe('2026-02-31');
    expect(parseCalendarDate('2026-02-28')).toEqual(
      new Date('2026-02-28T00:00:00.000Z'),
    );
  });
  it('is applied by the transaction DTO', async () => {
    const make = (over: object) =>
      plainToInstance(CreateTransactionDto, {
        accountId: '11111111-1111-4111-8111-111111111111',
        type: 'EXPENSE',
        amount: '10.00',
        description: 'x',
        transactionDate: '2026-12-05',
        ...over,
      });
    expect(await validate(make({}))).toHaveLength(0);
    expect(await validate(make({ amount: '0' }))).toHaveLength(1);
    expect(
      await validate(make({ transactionDate: '2026-02-31' })),
    ).toHaveLength(1);
  });
});

describe('batch request validation', () => {
  const account = '11111111-1111-4111-8111-111111111111';
  const card = '22222222-2222-4222-8222-222222222222';
  const category = '33333333-3333-4333-8333-333333333333';
  const build = (items: object[]) =>
    plainToInstance(BatchRequestDto, { items });
  it('accepts every item kind', async () => {
    const dto = build([
      {
        kind: 'INCOME',
        accountId: account,
        amount: '3000',
        description: 'Salário',
        transactionDate: '2026-12-05',
      },
      {
        kind: 'EXPENSE',
        accountId: account,
        amount: '80.50',
        description: 'Luz',
        transactionDate: '2026-12-06',
      },
      {
        kind: 'CARD_PURCHASE',
        creditCardId: card,
        categoryId: category,
        totalAmount: '300.00',
        installmentCount: 3,
        description: 'TV',
        purchaseDate: '2026-12-07',
      },
      {
        kind: 'SAVING',
        sourceAccountId: account,
        destinationAccountId: card,
        amount: '200',
        transactionDate: '2026-12-08',
      },
    ]);
    expect(
      await validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(0);
  });
  it('rejects unknown kinds, zero amounts, empty and oversized batches', async () => {
    const bad = build([{ kind: 'HACK', amount: '1' }]);
    expect(await validate(bad)).not.toHaveLength(0);
    const zero = build([
      {
        kind: 'EXPENSE',
        accountId: account,
        amount: '0',
        description: 'x',
        transactionDate: '2026-12-05',
      },
    ]);
    expect(await validate(zero)).not.toHaveLength(0);
    expect(await validate(build([]))).not.toHaveLength(0);
    const many = build(
      Array.from({ length: 101 }, () => ({
        kind: 'EXPENSE',
        accountId: account,
        amount: '1',
        description: 'x',
        transactionDate: '2026-12-05',
      })),
    );
    expect(await validate(many)).not.toHaveLength(0);
  });
});

describe('batch saving', () => {
  const tx = { account: { findFirst: jest.fn() } };
  const make = (createInTx: jest.Mock) => {
    const service = new BatchService(
      { $transaction: run(tx) } as never,
      { createInTx } as never,
      { createInTx: jest.fn().mockResolvedValue({ id: 'g' }) } as never,
      { addPurchaseInTx: jest.fn().mockResolvedValue({ id: 'p' }) } as never,
    );
    return service;
  };
  const item = (n: number) => ({
    kind: 'EXPENSE' as const,
    accountId: 'acc',
    amount: '1.00',
    description: `secreto ${n}`,
    transactionDate: new Date('2026-12-05'),
  });

  it('runs every item in the same database transaction and reports ids', async () => {
    const createInTx = jest
      .fn()
      .mockResolvedValueOnce({ id: 'a' })
      .mockResolvedValueOnce({ id: 'b' });
    const service = make(createInTx);
    const result = await service.create('u', { items: [item(1), item(2)] });
    expect(result.created).toBe(2);
    expect(createInTx).toHaveBeenNthCalledWith(1, tx, 'u', expect.any(Object));
    expect(result.results.map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('names the failing line without echoing its content, and aborts', async () => {
    const createInTx = jest
      .fn()
      .mockResolvedValueOnce({ id: 'a' })
      .mockRejectedValueOnce(new ConflictException('Conta inválida.'));
    const service = make(createInTx);
    const error = await service
      .create('u', { items: [item(1), item(2), item(3)] })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(JSON.stringify((error as HttpException).getResponse())).toContain(
      'Linha 2',
    );
    expect(
      JSON.stringify((error as HttpException).getResponse()),
    ).not.toContain('secreto');
    expect(createInTx).toHaveBeenCalledTimes(2);
  });
  it('only saves into savings or investment accounts', async () => {
    tx.account.findFirst.mockResolvedValue({ type: 'CHECKING' });
    const service = make(jest.fn());
    await expect(
      service.create('u', {
        items: [
          {
            kind: 'SAVING',
            sourceAccountId: 'a',
            destinationAccountId: 'b',
            amount: '5',
            transactionDate: new Date(),
          },
        ],
      }),
    ).rejects.toBeInstanceOf(HttpException);
    tx.account.findFirst.mockResolvedValue({ type: 'SAVINGS' });
    await expect(
      service.create('u', {
        items: [
          {
            kind: 'SAVING',
            sourceAccountId: 'a',
            destinationAccountId: 'b',
            amount: '5',
            transactionDate: new Date(),
          },
        ],
      }),
    ).resolves.toMatchObject({ created: 1 });
  });
});

describe('card purchases', () => {
  const card = { id: 'card', userId: 'u', closingDay: 10, dueDay: 20 };
  const baseTx = (invoiceLookup: jest.Mock) => ({
    creditCard: { findFirst: jest.fn().mockResolvedValue(card) },
    category: { findFirst: jest.fn().mockResolvedValue({ id: 'cat' }) },
    creditCardInstallment: {
      create: jest.fn().mockResolvedValue({ id: 'inst' }),
    },
    creditCardInvoice: {
      findUnique: invoiceLookup,
      upsert: jest.fn().mockResolvedValue({ id: 'inv' }),
    },
    transaction: { create: jest.fn() },
    auditEvent: { create: jest.fn() },
  });
  const dto = {
    categoryId: 'cat',
    description: 'TV',
    totalAmount: '300.00',
    installmentCount: 1,
    purchaseDate: new Date('2026-12-05T00:00:00.000Z'),
  };

  it('moves a charge that would land on a paid invoice to the next open one', async () => {
    const tx = baseTx(
      jest
        .fn()
        .mockResolvedValueOnce({ status: 'PAID' })
        .mockResolvedValue(null),
    );
    const service = new CreditCardsService({} as never);
    await service.addPurchaseInTx(tx as never, 'u', 'card', dto);
    const created = callArg<{
      data: { transactionDate: Date; description: string };
    }>(tx.transaction.create, 0).data;
    expect(created.transactionDate).toEqual(
      new Date('2027-01-01T00:00:00.000Z'),
    );
    expect(created.description).toBe('TV');
  });
  it('splits installments exactly and suffixes the description', async () => {
    const tx = baseTx(jest.fn().mockResolvedValue(null));
    const service = new CreditCardsService({} as never);
    await service.addPurchaseInTx(tx as never, 'u', 'card', {
      ...dto,
      totalAmount: '100.00',
      installmentCount: 3,
    });
    const amounts = [0, 1, 2].map((call) =>
      callArg<{ data: { amount: Prisma.Decimal } }>(
        tx.transaction.create,
        call,
      ).data.amount.toFixed(2),
    );
    expect(amounts).toEqual(['33.34', '33.33', '33.33']);
    expect(
      callArg<{ data: { description: string } }>(tx.transaction.create, 2).data
        .description,
    ).toBe('TV (3/3)');
  });

  const editTx = (rows: object[]) => ({
    creditCardInstallment: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'inst',
        description: 'TV',
        totalAmount: new Prisma.Decimal(300),
        installmentCount: 3,
        purchaseDate: new Date('2026-12-05'),
        creditCard: card,
      }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      updateMany: jest.fn(),
    },
    transaction: {
      findMany: jest.fn().mockResolvedValue(rows),
      deleteMany: jest.fn(),
    },
    creditCardInvoice: { updateMany: jest.fn() },
    auditEvent: { create: jest.fn() },
  });
  it('refuses to change a purchase that has a paid invoice', async () => {
    const tx = editTx([
      {
        id: 't',
        amount: new Prisma.Decimal(100),
        creditCardInvoiceId: 'i',
        creditCardInvoice: { status: 'PAID' },
        categoryId: 'cat',
      },
    ]);
    const service = new CreditCardsService({ $transaction: run(tx) } as never);
    await expect(service.removePurchase('u', 'inst')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      service.updatePurchase('u', 'inst', { description: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.transaction.deleteMany).not.toHaveBeenCalled();
    expect(tx.creditCardInvoice.updateMany).not.toHaveBeenCalled();
  });
  it('takes each installment out of its invoice before deleting a purchase', async () => {
    const rows = [1, 2].map((n) => ({
      id: `t${n}`,
      amount: new Prisma.Decimal(100),
      creditCardInvoiceId: `i${n}`,
      creditCardInvoice: { status: 'OPEN' },
      categoryId: 'cat',
    }));
    const tx = editTx(rows);
    const service = new CreditCardsService({ $transaction: run(tx) } as never);
    await service.removePurchase('u', 'inst');
    expect(tx.creditCardInvoice.updateMany).toHaveBeenCalledTimes(2);
    expect(callArg(tx.creditCardInvoice.updateMany, 0)).toMatchObject({
      where: { id: 'i1', creditCard: { userId: 'u' } },
      data: { total: { decrement: rows[0].amount } },
    });
    expect(tx.transaction.deleteMany).toHaveBeenCalledWith({
      where: { installmentId: 'inst', userId: 'u' },
    });
    expect(tx.creditCardInstallment.deleteMany).toHaveBeenCalledWith({
      where: { id: 'inst', creditCard: { userId: 'u' } },
    });
  });
});

describe('monthly sheet', () => {
  const row = (over: object) => ({
    id: Math.random().toString(),
    userId: 'u',
    type: 'EXPENSE',
    amount: new Prisma.Decimal('10'),
    description: 'x',
    transactionDate: new Date('2026-12-05'),
    status: 'PAID',
    accountId: 'acc',
    categoryId: null,
    creditCardId: null,
    transferGroupId: null,
    transferDirection: null,
    account: { name: 'Conta', type: 'CHECKING' },
    category: null,
    user: { name: 'Ana' },
    installment: null,
    creditCardInvoice: null,
    ...over,
  });
  it('groups rows and sums with decimals, not floats', async () => {
    const rows = [
      row({ type: 'INCOME', amount: new Prisma.Decimal('3000.10') }),
      row({ amount: new Prisma.Decimal('0.10') }),
      row({ amount: new Prisma.Decimal('0.20') }),
      row({
        creditCardId: 'card',
        accountId: null,
        account: null,
        amount: new Prisma.Decimal('50'),
      }),
      row({
        type: 'TRANSFER',
        transferGroupId: 'g',
        transferDirection: 'DEBIT',
        amount: new Prisma.Decimal('200'),
      }),
      row({
        type: 'TRANSFER',
        transferGroupId: 'g',
        transferDirection: 'CREDIT',
        accountId: 'sav',
        amount: new Prisma.Decimal('200'),
        account: { name: 'Poupança', type: 'SAVINGS' },
      }),
    ];
    const prisma = {
      account: { findMany: jest.fn().mockResolvedValue([]) },
      creditCard: { findMany: jest.fn().mockResolvedValue([]) },
      creditCardInvoice: { findMany: jest.fn().mockResolvedValue([]) },
      transaction: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const sheet = await new MonthlySheetService(prisma as never).get(
      'u',
      '2026-12',
    );
    expect(sheet.incomes).toHaveLength(1);
    expect(sheet.accountRows).toHaveLength(2);
    expect(sheet.cardRows).toHaveLength(1);
    expect(sheet.savings).toHaveLength(1);
    expect(sheet.totals).toEqual({
      income: '3000.1000',
      expense: '50.3000',
      saved: '200.0000',
      savedExternal: '0.0000',
      remaining: '2749.8000',
    });
    const where = callArg<{ where: object }>(
      prisma.transaction.findMany,
      0,
    ).where;
    expect(JSON.stringify(where)).toContain('"userId"');
  });
});

describe('"Vou pagar" confirmations', () => {
  it("lists only the caller's pending entries whose day has come", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TransactionsService(
      {
        transaction: { findMany },
      } as never,
      {} as never,
      {} as never,
    );
    await service.awaitingConfirmation('u', '2026-12-24');
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'u',
          status: 'PENDING',
          creditCardId: null,
          dueDate: { lte: new Date('2026-12-24T00:00:00.000Z') },
        }) as unknown,
      }),
    );
  });

  it('refuses an impossible date', () => {
    const service = new TransactionsService(
      {} as never,
      {} as never,
      {} as never,
    );
    expect(() => service.awaitingConfirmation('u', '2026-02-31')).toThrow(
      BadRequestException,
    );
    expect(() => service.awaitingConfirmation('u', 'amanhã')).toThrow(
      BadRequestException,
    );
  });
});
