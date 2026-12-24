import { ConflictException } from '@nestjs/common';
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
    account: { findFirst: jest.fn().mockResolvedValue({ id: 'acc', userId: 'u' }) },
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
    const service = new TransactionsService(prisma(tx) as never);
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
    const service = new TransactionsService(prisma(tx) as never);
    await expect(service.remove('u', 't')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.account.update).not.toHaveBeenCalled();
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
