import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from './generated/prisma/client.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';
import { TransfersService } from './modules/transactions/transfers.service.js';

const run = (tx: object) =>
  jest.fn((work: (client: object) => unknown) => Promise.resolve(work(tx)));

describe('concurrent balance changes', () => {
  it('does not debit an invoice that another request already paid', async () => {
    const tx = {
      creditCardInvoice: {
        findFirst: jest.fn().mockResolvedValue({ id: 'inv' }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      account: {
        findFirst: jest.fn().mockResolvedValue({ id: 'acc', userId: 'u' }),
        updateMany: jest.fn(),
      },
    };
    const service = new CreditCardsService({ $transaction: run(tx) } as never);
    await expect(
      service.payInvoice('u', 'inv', { accountId: 'acc' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  const existing = {
    id: 't',
    userId: 'u',
    accountId: 'acc',
    categoryId: null,
    creditCardId: null,
    type: 'EXPENSE',
    status: 'PAID',
    amount: new Prisma.Decimal(10),
    paidAt: new Date(),
  };
  const prisma = (tx: object) => ({
    transaction: { findFirst: jest.fn().mockResolvedValue(existing) },
    account: {
      findFirst: jest.fn().mockResolvedValue({ id: 'acc', userId: 'u' }),
    },
    $transaction: run(tx),
  });

  it('does not touch the balance when the edited row changed underneath', async () => {
    const tx = {
      transaction: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      account: {
        findFirst: jest.fn().mockResolvedValue({ id: 'acc', userId: 'u' }),
        updateMany: jest.fn(),
      },
    };
    const service = new TransactionsService(
      prisma(tx) as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.update('u', 't', { amount: '20' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  it('does not refund a transaction that was already deleted', async () => {
    const tx = {
      transaction: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      account: { update: jest.fn() },
    };
    const service = new TransactionsService(
      prisma(tx) as never,
      {} as never,
      {} as never,
    );
    await expect(service.remove('u', 't')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  const transferRows = (amount: Prisma.Decimal) => [
    { id: 'd', accountId: 'a', transferDirection: 'DEBIT', amount },
    { id: 'c', accountId: 'b', transferDirection: 'CREDIT', amount },
  ];

  it('edits both halves of a transfer and moves only the difference', async () => {
    const tx = {
      transaction: {
        findMany: jest
          .fn()
          .mockResolvedValue(transferRows(new Prisma.Decimal(100))),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      account: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditEvent: { create: jest.fn() },
    };
    const service = new TransfersService({ $transaction: run(tx) } as never);
    await service.update('u', 'group', {
      amount: '150.00',
      description: 'Mais',
    });
    expect(tx.transaction.findMany).toHaveBeenCalledWith({
      where: { userId: 'u', transferGroupId: 'group', type: 'TRANSFER' },
    });
    expect(tx.transaction.updateMany).toHaveBeenCalledTimes(2);
    type RowCall = { where: object; data: { description?: string } };
    const [firstRow] = tx.transaction.updateMany.mock.calls[0] as [RowCall];
    expect(firstRow.where).toEqual({
      id: 'd',
      userId: 'u',
      amount: new Prisma.Decimal(100),
    });
    expect(firstRow.data.description).toBe('Mais');
    type BalanceCall = {
      where: object;
      data: { currentBalance: Record<string, Prisma.Decimal> };
    };
    const [debit, credit] = (
      tx.account.updateMany.mock.calls as [BalanceCall][]
    ).map(([call]) => call);
    expect(debit?.where).toEqual({ id: 'a', userId: 'u' });
    expect(debit?.data.currentBalance.decrement?.toString()).toBe('50');
    expect(credit?.where).toEqual({ id: 'b', userId: 'u' });
    expect(credit?.data.currentBalance.increment?.toString()).toBe('50');
  });

  it('does not touch balances when only the words of a transfer change', async () => {
    const tx = {
      transaction: {
        findMany: jest
          .fn()
          .mockResolvedValue(transferRows(new Prisma.Decimal(100))),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      account: { updateMany: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    const service = new TransfersService({ $transaction: run(tx) } as never);
    await service.update('u', 'group', { description: 'Reserva' });
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  it('does not move balances when a transfer changed during the edit', async () => {
    const tx = {
      transaction: {
        findMany: jest
          .fn()
          .mockResolvedValue(transferRows(new Prisma.Decimal(100))),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      account: { updateMany: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    const service = new TransfersService({ $transaction: run(tx) } as never);
    await expect(
      service.update('u', 'group', { amount: '150.00' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  it('refuses to edit a transfer the caller does not own', async () => {
    const tx = {
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn(),
      },
      account: { updateMany: jest.fn() },
    };
    const service = new TransfersService({ $transaction: run(tx) } as never);
    await expect(
      service.update('intruder', 'group', { amount: '1.00' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
  });

  it('does not reverse a transfer that was already deleted', async () => {
    const amount = new Prisma.Decimal(10);
    const tx = {
      transaction: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      account: { update: jest.fn() },
    };
    const service = new TransfersService({
      transaction: {
        findMany: jest.fn().mockResolvedValue([
          { accountId: 'a', transferDirection: 'DEBIT', amount },
          { accountId: 'b', transferDirection: 'CREDIT', amount },
        ]),
      },
      $transaction: run(tx),
    } as never);
    await expect(service.remove('u', 'group')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.account.update).not.toHaveBeenCalled();
  });
});
