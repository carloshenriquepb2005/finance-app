import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { moneyEffect } from './money-effect.js';

describe('moneyEffect', () => {
  it('credits paid income and debits paid expense without float loss', () => {
    expect(
      moneyEffect(
        TransactionType.INCOME,
        TransactionStatus.PAID,
        new Prisma.Decimal('0.1'),
      ).toFixed(4),
    ).toBe('0.1000');
    expect(
      moneyEffect(
        TransactionType.EXPENSE,
        TransactionStatus.PAID,
        new Prisma.Decimal('182.40'),
      ).toFixed(4),
    ).toBe('-182.4000');
  });
  it('does not affect balance for pending or transfer records', () => {
    expect(
      moneyEffect(
        TransactionType.INCOME,
        TransactionStatus.PENDING,
        new Prisma.Decimal(10),
      ).isZero(),
    ).toBe(true);
    expect(
      moneyEffect(
        TransactionType.TRANSFER,
        TransactionStatus.PAID,
        new Prisma.Decimal(10),
      ).isZero(),
    ).toBe(true);
  });
});
