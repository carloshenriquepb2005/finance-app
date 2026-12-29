import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Prisma } from './generated/prisma/client.js';
import { AccountsService } from './modules/accounts/accounts.service.js';
import { CreateAccountDto } from './modules/accounts/dto/create-account.dto.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { buildReport, type ReportRow } from './modules/exports/report-data.js';
import { MonthlySheetService } from './modules/monthly-sheet/monthly-sheet.service.js';
import { RecurringService } from './modules/recurring-transactions/recurring.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';
import { TransfersService } from './modules/transactions/transfers.service.js';

const dec = (value: string | number) => new Prisma.Decimal(value);
const run = (tx: object) =>
  jest.fn((work: (client: object) => unknown) => Promise.resolve(work(tx)));
type Call = { where: Record<string, unknown>; data: Record<string, unknown> };
const call = (mock: jest.Mock, index = 0) =>
  (mock.mock.calls as [Call][])[index][0];

describe('opening balance', () => {
  const account = {
    id: 'acc',
    userId: 'u',
    initialBalance: dec(1000),
    currentBalance: dec(700),
    createdAt: new Date('2026-12-06T01:30:00.000Z'),
  };
  const client = (over: object = {}) => ({
    account: {
      create: jest.fn(({ data }: { data: object }) =>
        Promise.resolve({ ...account, ...data }),
      ),
      findFirst: jest.fn().mockResolvedValue(account),
      findFirstOrThrow: jest.fn().mockResolvedValue(account),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      ...over,
    },
    transaction: {
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    auditEvent: { create: jest.fn() },
  });
  const service = (tx: object) =>
    new AccountsService({
      profile: { findUnique: jest.fn().mockResolvedValue({ id: 'u' }) },
      $transaction: run(tx),
    } as never);

  it('writes the first statement line together with the account', async () => {
    const tx = client();
    await service(tx).create('u', {
      name: 'Itaú',
      type: 'CHECKING',
      initialBalance: '1000.00',
    });
    expect(call(tx.transaction.create).data).toMatchObject({
      userId: 'u',
      accountId: 'acc',
      type: 'OPENING_BALANCE',
      transferDirection: 'CREDIT',
      amount: dec(1000),
      status: 'PAID',
      // 22:30 of the 5th in Brazil, although already the 6th in UTC.
      transactionDate: new Date('2026-12-05T00:00:00.000Z'),
    });
  });

  it('keeps an overdrawn start as a debit with a positive amount', async () => {
    const tx = client();
    await service(tx).create('u', {
      name: 'Itaú',
      type: 'CHECKING',
      initialBalance: '-150.00',
    });
    expect(call(tx.account.create as never).data.currentBalance).toEqual(
      dec(-150),
    );
    expect(call(tx.transaction.create).data).toMatchObject({
      transferDirection: 'DEBIT',
      amount: dec(150),
    });
  });

  it('requires the opening balance and accepts zero and negative ones', async () => {
    const problems = async (initialBalance?: string) =>
      (
        await validate(
          plainToInstance(CreateAccountDto, {
            name: 'Itaú',
            type: 'CHECKING',
            initialBalance,
          }),
        )
      ).length;
    expect(await problems()).toBe(1);
    expect(await problems('')).toBe(1);
    expect(await problems('0.00')).toBe(0);
    expect(await problems('-150.00')).toBe(0);
  });

  it('moves the current balance only by the difference', async () => {
    const tx = client();
    await service(tx).update('u', 'acc', {
      name: 'Itaú PJ',
      initialBalance: '1200.00',
    });
    const { where, data } = call(tx.account.updateMany);
    expect(where).toEqual({
      id: 'acc',
      userId: 'u',
      initialBalance: dec(1000),
    });
    expect(data).toMatchObject({
      name: 'Itaú PJ',
      initialBalance: dec(1200),
      currentBalance: { increment: dec(200) },
    });
    expect(call(tx.transaction.updateMany)).toEqual({
      where: { userId: 'u', accountId: 'acc', type: 'OPENING_BALANCE' },
      data: { amount: dec(1200), transferDirection: 'CREDIT' },
    });
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('creates the line when an older account still has none', async () => {
    const tx = client();
    tx.transaction.updateMany.mockResolvedValue({ count: 0 });
    await service(tx).update('u', 'acc', { initialBalance: '-20.00' });
    expect(call(tx.transaction.create).data).toMatchObject({
      type: 'OPENING_BALANCE',
      transferDirection: 'DEBIT',
      amount: dec(20),
    });
  });

  it('leaves balance and line alone when only the details change', async () => {
    const tx = client();
    await service(tx).update('u', 'acc', { type: 'SAVINGS' });
    expect(call(tx.account.updateMany).data).toMatchObject({
      type: 'SAVINGS',
      currentBalance: { increment: dec(0) },
    });
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
  });

  it('refuses an edit based on a stale opening balance', async () => {
    const tx = client({
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    });
    await expect(
      service(tx).update('u', 'acc', { initialBalance: '1.00' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
  });

  it('refuses to edit an account the caller does not own', async () => {
    const tx = client({ findFirst: jest.fn().mockResolvedValue(null) });
    await expect(
      service(tx).update('intruder', 'acc', { name: 'Minha' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  it('cannot be created, repeated or changed as an ordinary entry', async () => {
    const line = {
      id: 't',
      userId: 'u',
      accountId: 'acc',
      type: 'OPENING_BALANCE',
      status: 'PAID',
      amount: dec(10),
    };
    const entries = new TransactionsService(
      {
        transaction: { findFirst: jest.fn().mockResolvedValue(line) },
        $transaction: run({}),
      } as never,
      {} as never,
      {} as never,
    );
    for (const attempt of [
      entries.create('u', { type: 'OPENING_BALANCE' } as never),
      entries.update('u', 't', { amount: '5.00' }),
      entries.remove('u', 't'),
      entries.duplicate('u', 't'),
      new RecurringService({} as never).create('u', {
        type: 'OPENING_BALANCE',
      } as never),
    ])
      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('credit card edit', () => {
  it('changes only a card of the caller', async () => {
    const tx = {
      creditCard: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findFirstOrThrow: jest.fn(),
      },
      auditEvent: { create: jest.fn() },
    };
    const cards = new CreditCardsService({ $transaction: run(tx) } as never);
    await expect(
      cards.update('intruder', 'card', { limit: '10.00' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
    tx.creditCard.updateMany.mockResolvedValue({ count: 1 });
    await cards.update('u', 'card', { limit: '5000.00', dueDay: 15 });
    expect(call(tx.creditCard.updateMany, 1)).toEqual({
      where: { id: 'card', userId: 'u', active: true },
      data: { limit: dec(5000), dueDay: 15 },
    });
  });
});

describe('savings without an origin', () => {
  const credit = {
    id: 'c',
    accountId: 'sav',
    transferDirection: 'CREDIT',
    amount: dec(200),
  };
  const client = (accounts: object[], entries: object[] = [credit]) => ({
    account: {
      findMany: jest.fn().mockResolvedValue(accounts),
      updateMany: jest.fn(),
    },
    transaction: {
      create: jest.fn(({ data }: { data: object }) => Promise.resolve(data)),
      findMany: jest.fn().mockResolvedValue(entries),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: entries.length }),
    },
    auditEvent: { create: jest.fn() },
  });
  const dto = {
    destinationAccountId: 'sav',
    amount: '200.00',
    description: 'Guardado',
    transactionDate: new Date('2026-12-05'),
  };

  it('credits the savings account and debits nobody', async () => {
    const tx = client([{ id: 'sav', type: 'SAVINGS' }]);
    await new TransfersService({ $transaction: run(tx) } as never).create(
      'u',
      dto,
    );
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    expect(call(tx.transaction.create as never).data).toMatchObject({
      accountId: 'sav',
      type: 'TRANSFER',
      transferDirection: 'CREDIT',
    });
    expect(tx.account.updateMany).toHaveBeenCalledTimes(1);
    expect(call(tx.account.updateMany)).toEqual({
      where: { id: 'sav', userId: 'u' },
      data: { currentBalance: { increment: dec(200) } },
    });
  });

  it('is refused for an account that is not for savings', async () => {
    const tx = client([{ id: 'sav', type: 'CHECKING' }]);
    await expect(
      new TransfersService({ $transaction: run(tx) } as never).create('u', dto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('can be edited and deleted like any transfer', async () => {
    const tx = client([]);
    const service = new TransfersService({
      transaction: tx.transaction,
      $transaction: run(tx),
    } as never);
    await service.update('u', 'g', { amount: '250.00' });
    expect(tx.account.updateMany).toHaveBeenCalledTimes(1);
    expect(call(tx.account.updateMany).data).toEqual({
      currentBalance: { increment: dec(50) },
    });
    await service.remove('u', 'g');
    expect(tx.account.updateMany).toHaveBeenCalledTimes(2);
    expect(call(tx.account.updateMany, 1)).toEqual({
      where: { id: 'sav', userId: 'u' },
      data: { currentBalance: { decrement: dec(200) } },
    });
  });

  it('still refuses a transfer that lost its credit half', async () => {
    const tx = client([], [{ ...credit, transferDirection: 'DEBIT' }]);
    const service = new TransfersService({
      transaction: tx.transaction,
      $transaction: run(tx),
    } as never);
    await expect(service.remove('u', 'g')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('deleting from anywhere', () => {
  const setup = (over: object, share: object | null = null) => {
    const row = {
      id: 't',
      userId: 'u',
      accountId: 'acc',
      creditCardId: null,
      installmentId: null,
      creditCardInvoiceId: null,
      transferGroupId: null,
      type: 'TRANSFER',
      status: 'PAID',
      amount: dec(10),
      ...over,
    };
    const transfers = {
      remove: jest.fn().mockResolvedValue({ success: true }),
      update: jest.fn(),
    };
    const cards = {
      undoInvoicePayment: jest.fn().mockResolvedValue({ success: true }),
      removePurchase: jest.fn().mockResolvedValue({ success: true }),
    };
    const service = new TransactionsService(
      {
        transaction: { findFirst: jest.fn().mockResolvedValue(row) },
        creditCard: { findFirst: jest.fn().mockResolvedValue({ userId: 'u' }) },
        resourceShare: { findFirst: jest.fn().mockResolvedValue(share) },
      } as never,
      transfers as never,
      cards as never,
    );
    return { service, transfers, cards };
  };

  it('removes both halves of a transfer', async () => {
    const { service, transfers } = setup({ transferGroupId: 'g' });
    await service.remove('u', 't');
    expect(transfers.remove).toHaveBeenCalledWith('u', 'g');
  });

  it('undoes an invoice payment', async () => {
    const { service, cards } = setup({ creditCardInvoiceId: 'inv' });
    await service.remove('u', 't');
    expect(cards.undoInvoicePayment).toHaveBeenCalledWith('u', 'inv');
  });

  const purchase = {
    type: 'EXPENSE',
    accountId: null,
    creditCardId: 'card',
    creditCardInvoiceId: 'inv',
    installmentId: 'inst',
  };
  it('removes the whole card purchase, also for the member who bought it', async () => {
    const own = setup(purchase);
    await own.service.remove('u', 't');
    expect(own.cards.removePurchase).toHaveBeenCalledWith('u', 'inst');
    expect(own.cards.undoInvoicePayment).not.toHaveBeenCalled();

    const member = setup({ ...purchase, createdById: 'filho' }, { id: 's' });
    await member.service.remove('filho', 't');
    expect(member.cards.removePurchase).toHaveBeenCalledWith('filho', 'inst');

    const left = setup({ ...purchase, createdById: 'filho' }, null);
    await expect(left.service.remove('filho', 't')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(left.cards.removePurchase).not.toHaveBeenCalled();
  });

  it('edits a transfer through its group and refuses unrelated fields', async () => {
    const { service, transfers } = setup({ transferGroupId: 'g' });
    await service.update('u', 't', { amount: '20.00' });
    expect(transfers.update).toHaveBeenCalledWith(
      'u',
      'g',
      expect.objectContaining({ amount: '20.00' }),
    );
    await expect(
      service.update('u', 't', { accountId: 'other' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup({ creditCardInvoiceId: 'inv' }).service.update('u', 't', {
        amount: '20.00',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('statement queries', () => {
  const from = new Date('2026-12-01T00:00:00.000Z');
  const to = new Date('2026-12-31T00:00:00.000Z');
  const setup = (rows: object[], earlier: Date | null) => {
    const transaction = {
      findMany: jest.fn().mockResolvedValue(rows),
      findFirst: jest
        .fn()
        .mockResolvedValue(earlier && { transactionDate: earlier }),
    };
    return {
      transaction,
      service: new TransactionsService(
        { transaction } as never,
        {} as never,
        {} as never,
      ),
    };
  };

  it('points to the closest earlier month with the same filters and scope', async () => {
    const { service, transaction } = setup(
      [{ id: 'a' }],
      new Date('2026-09-18T00:00:00.000Z'),
    );
    const page = await service.list('u', {
      from,
      to,
      type: 'EXPENSE',
      accountId: 'acc',
    });
    expect(page.previousMonth).toBe('2026-09');
    expect(call(transaction.findFirst).where).toMatchObject({
      AND: [{ OR: [{ userId: { in: ['u'] } }] }],
      type: 'EXPENSE',
      accountId: 'acc',
      transactionDate: { lt: from },
    });
  });

  it('has no earlier month before the first entry, nor before the last page', async () => {
    const first = setup([{ id: 'a' }], null);
    expect((await first.service.list('u', { from })).previousMonth).toBeNull();
    const full = setup(
      Array.from({ length: 21 }, (_, index) => ({ id: String(index) })),
      new Date('2026-09-18'),
    );
    const page = await full.service.list('u', { from });
    expect(page.previousMonth).toBeNull();
    expect(page.nextCursor).toBe('19');
    expect(full.transaction.findFirst).not.toHaveBeenCalled();
  });

  it('filters savings by the credit half, except between savings accounts', async () => {
    const { service, transaction } = setup(
      [{ id: 'a', transferGroupId: 'poupanca-para-cdb' }],
      null,
    );
    await service.list('u', { from, to, kind: 'SAVING' });
    expect(call(transaction.findMany, 1).where).toMatchObject({
      type: 'TRANSFER',
      transferDirection: 'CREDIT',
      account: { type: { in: ['SAVINGS', 'INVESTMENT'] } },
      transferGroupId: { not: null, notIn: ['poupanca-para-cdb'] },
      transactionDate: { gte: from, lte: to },
    });
  });
});

describe('month totals', () => {
  const checking = { name: 'Itaú', type: 'CHECKING' };
  const savings = { name: 'Poupança', type: 'SAVINGS' };
  let seq = 0;
  const row = (over: object) => ({
    id: `r${(seq += 1)}`,
    userId: 'u',
    type: 'TRANSFER',
    amount: dec(10),
    description: 'x',
    transactionDate: new Date('2026-12-05'),
    status: 'PAID',
    accountId: 'acc',
    categoryId: null,
    creditCardId: null,
    transferGroupId: null,
    transferDirection: null,
    account: checking,
    creditCard: null,
    category: null,
    user: { name: 'Ana' },
    installment: null,
    creditCardInvoice: null,
    ...over,
  });
  const half = (
    transferGroupId: string,
    transferDirection: string,
    amount: number,
    account: object,
  ) =>
    row({ transferGroupId, transferDirection, amount: dec(amount), account });
  const rows = [
    row({
      type: 'OPENING_BALANCE',
      transferDirection: 'CREDIT',
      amount: dec(9999),
    }),
    row({ type: 'INCOME', amount: dec(1000) }),
    row({ type: 'EXPENSE', amount: dec(300) }),
    // Saved without an origin: counts as saved, not against what is left.
    half('sem-origem', 'CREDIT', 200, savings),
    // Saved from a checking account: counts against what is left.
    half('com-origem', 'DEBIT', 100, checking),
    half('com-origem', 'CREDIT', 100, savings),
    // Between two checking accounts: outside every total.
    half('comum', 'DEBIT', 40, checking),
    half('comum', 'CREDIT', 40, { name: 'Nubank', type: 'CHECKING' }),
    // Taken out of the savings account.
    half('resgate', 'DEBIT', 30, savings),
    half('resgate', 'CREDIT', 30, checking),
  ];

  it('the sheet takes from what is left only savings that left an account', async () => {
    const none = { findMany: jest.fn().mockResolvedValue([]) };
    const sheet = await new MonthlySheetService({
      account: none,
      creditCard: none,
      creditCardInvoice: none,
      transaction: { findMany: jest.fn().mockResolvedValue(rows) },
    } as never).get('u', '2026-12');
    expect(sheet.totals).toEqual({
      income: '1000.0000',
      expense: '300.0000',
      saved: '300.0000',
      savedExternal: '200.0000',
      remaining: '600.0000',
    });
    expect(sheet.savings.map((item) => item.external)).toEqual([true, false]);
    expect(
      sheet.transfers.map((item) => [
        item.fromAccountName,
        item.toAccountName,
        item.amount,
      ]),
    ).toEqual([
      ['Itaú', 'Nubank', '40.0000'],
      ['Poupança', 'Itaú', '30.0000'],
    ]);
  });

  it('the report agrees with the sheet', () => {
    const report = buildReport(rows as unknown as ReportRow[], {
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2026-12-31T00:00:00.000Z'),
    });
    expect(report.income.toString()).toBe('1000');
    expect(report.expense.toString()).toBe('300');
    expect(report.saved.toString()).toBe('300');
    expect(report.savedExternal.toString()).toBe('200');
    expect(report.left.toString()).toBe('600');
    expect(report.buckets[0]?.net.toString()).toBe('600');
    expect(report.entries).toBe(4);
  });

  it('the home chart has twelve months', async () => {
    const empty = {
      findMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _sum: {} }),
    };
    const summary = await new DashboardService({
      account: empty,
      transaction: empty,
      category: empty,
      budget: empty,
    } as never).summary('u');
    expect(summary.cashFlow).toHaveLength(12);
    expect(summary.cashFlow.at(-1)?.month).toBe(
      new Date().toISOString().slice(0, 7),
    );
  });
});
