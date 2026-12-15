import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  readAccess,
  transactionAccessWhere,
  type ViewScope,
} from '../../common/access/access.js';
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}
  async monthly(userId: string, month: Date, view: ViewScope = 'mine') {
    const access = await readAccess(this.prisma, userId, view);
    const visible = { AND: [transactionAccessWhere(access)] };
    const start = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1),
    );
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
    );
    const previousStart = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1),
    );
    const rows = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: {
        ...visible,
        status: TransactionStatus.PAID,
        transactionDate: { gte: previousStart, lt: end },
        type: { in: [TransactionType.INCOME, TransactionType.EXPENSE] },
      },
      _sum: { amount: true },
    });
    const currentRows = await this.prisma.transaction.findMany({
      where: {
        ...visible,
        status: TransactionStatus.PAID,
        transactionDate: { gte: start, lt: end },
        type: { in: [TransactionType.INCOME, TransactionType.EXPENSE] },
      },
      include: { category: { select: { name: true, color: true } } },
    });
    let income = new Prisma.Decimal(0);
    let expenses = new Prisma.Decimal(0);
    const categories = new Map<string, Prisma.Decimal>();
    for (const row of currentRows) {
      if (row.type === TransactionType.INCOME) income = income.plus(row.amount);
      else {
        expenses = expenses.plus(row.amount);
        const name = row.category?.name ?? 'Outros';
        categories.set(
          name,
          (categories.get(name) ?? new Prisma.Decimal(0)).plus(row.amount),
        );
      }
    }
    const rate = income.isZero()
      ? 0
      : income
          .minus(expenses)
          .dividedBy(income)
          .times(100)
          .toDecimalPlaces(1)
          .toNumber();
    const top = [...categories.entries()].sort((a, b) =>
      b[1].comparedTo(a[1]),
    )[0];
    return {
      month: start,
      income,
      expenses,
      net: income.minus(expenses),
      savingsRate: rate,
      categoryBreakdown: [...categories].map(([name, amount]) => ({
        name,
        amount,
      })),
      insights: [
        top
          ? `Sua maior categoria de gasto foi ${top[0]}.`
          : 'Registre despesas para receber insights.',
        rate >= 0
          ? `Você economizou ${rate}% da renda no período.`
          : 'Suas despesas superaram as receitas no período.',
      ],
      periodAggregate: rows,
    };
  }
}
