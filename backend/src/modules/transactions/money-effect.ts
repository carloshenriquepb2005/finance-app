import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';

export function moneyEffect(
  type: TransactionType,
  status: TransactionStatus,
  amount: Prisma.Decimal,
): Prisma.Decimal {
  if (status !== TransactionStatus.PAID || type === TransactionType.TRANSFER)
    return new Prisma.Decimal(0);
  return type === TransactionType.INCOME ? amount : amount.negated();
}
