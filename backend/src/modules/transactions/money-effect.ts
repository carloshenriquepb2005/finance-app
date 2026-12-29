import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';

/**
 * What an entry does to its account's balance. Transfers and opening balances
 * are zero here: their own services move the balance.
 */
export function moneyEffect(
  type: TransactionType,
  status: TransactionStatus,
  amount: Prisma.Decimal,
): Prisma.Decimal {
  if (status !== TransactionStatus.PAID) return new Prisma.Decimal(0);
  if (type === TransactionType.INCOME) return amount;
  if (type === TransactionType.EXPENSE) return amount.negated();
  return new Prisma.Decimal(0);
}
