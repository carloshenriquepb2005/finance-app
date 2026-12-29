import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { brazilianDay } from '../../common/validation/calendar-date.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  accountAccessWhere,
  readAccess,
  transactionAccessWhere,
  type ViewScope,
} from '../../common/access/access.js';

/** Longest period the home chart can show. */
const CASH_FLOW_MONTHS = 12;

function monthBounds(date = brazilianDay()) {
  return {
    start: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)),
    end: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)),
  };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, view: ViewScope = 'mine') {
    const access = await readAccess(this.prisma, userId, view);
    const visible = { AND: [transactionAccessWhere(access)] };
    const { start, end } = monthBounds();
    const flowStart = new Date(
      Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth() - (CASH_FLOW_MONTHS - 1),
        1,
      ),
    );
    const nextWeek = new Date();
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    const commonMonth = {
      ...visible,
      status: TransactionStatus.PAID,
      transactionDate: { gte: start, lt: end },
    };

    const [
      balance,
      income,
      expenses,
      recentTransactions,
      upcomingBills,
      categoryTotals,
      categories,
      cashFlowRows,
      budgets,
    ] = await Promise.all([
      this.prisma.account.aggregate({
        where: { AND: [accountAccessWhere(access)], active: true },
        _sum: { currentBalance: true },
      }),
      this.prisma.transaction.aggregate({
        where: { ...commonMonth, type: TransactionType.INCOME },
        _sum: { amount: true },
      }),
      this.prisma.transaction.aggregate({
        where: { ...commonMonth, type: TransactionType.EXPENSE },
        _sum: { amount: true },
      }),
      this.prisma.transaction.findMany({
        where: visible,
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        take: 5,
        include: {
          account: { select: { name: true } },
          category: { select: { name: true, icon: true, color: true } },
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          ...visible,
          status: {
            in: [TransactionStatus.PENDING, TransactionStatus.OVERDUE],
          },
          dueDate: { lte: nextWeek },
        },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          ...commonMonth,
          type: TransactionType.EXPENSE,
          categoryId: { not: null },
        },
        _sum: { amount: true },
      }),
      this.prisma.category.findMany({
        where: {
          OR: [
            { userId },
            { userId: null, isDefault: true },
            { transactions: { some: visible } },
          ],
        },
        select: { id: true, name: true, color: true, icon: true },
      }),
      this.prisma.transaction.findMany({
        where: {
          ...visible,
          status: TransactionStatus.PAID,
          type: { in: [TransactionType.INCOME, TransactionType.EXPENSE] },
          transactionDate: { gte: flowStart, lt: end },
        },
        select: { type: true, amount: true, transactionDate: true },
      }),
      this.prisma.budget.findMany({
        // Budgets are personal, so they are only compared in the personal view.
        where: { userId: view === 'mine' ? userId : { in: [] }, month: start },
        include: { category: { select: { name: true, color: true } } },
      }),
    ]);

    const categoryMap = new Map(
      categories.map((category) => [category.id, category]),
    );
    const expenseTotal = expenses._sum.amount ?? new Prisma.Decimal(0);
    const categoryBreakdown = categoryTotals
      .map((row) => {
        const amount = row._sum.amount ?? new Prisma.Decimal(0);
        const category = row.categoryId
          ? categoryMap.get(row.categoryId)
          : undefined;
        return {
          categoryId: row.categoryId,
          name: category?.name ?? 'Outros',
          color: category?.color ?? '#71717A',
          icon: category?.icon ?? 'ellipsis-horizontal',
          amount,
          percentage: expenseTotal.isZero()
            ? 0
            : amount
                .dividedBy(expenseTotal)
                .times(100)
                .toDecimalPlaces(1)
                .toNumber(),
        };
      })
      .sort((a, b) => b.amount.comparedTo(a.amount));

    const monthRows = new Map<
      string,
      { month: string; income: Prisma.Decimal; expenses: Prisma.Decimal }
    >();
    for (let index = CASH_FLOW_MONTHS - 1; index >= 0; index -= 1) {
      const date = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - index, 1),
      );
      const key = date.toISOString().slice(0, 7);
      monthRows.set(key, {
        month: key,
        income: new Prisma.Decimal(0),
        expenses: new Prisma.Decimal(0),
      });
    }
    for (const row of cashFlowRows) {
      const item = monthRows.get(row.transactionDate.toISOString().slice(0, 7));
      if (!item) continue;
      if (row.type === TransactionType.INCOME)
        item.income = item.income.plus(row.amount);
      else item.expenses = item.expenses.plus(row.amount);
    }

    const spentByCategory = new Map(
      categoryTotals.map((item) => [
        item.categoryId,
        item._sum.amount ?? new Prisma.Decimal(0),
      ]),
    );
    const budgetAlerts = budgets
      .map((budget) => {
        const spent =
          spentByCategory.get(budget.categoryId) ?? new Prisma.Decimal(0);
        const percentage = budget.limit.isZero()
          ? 0
          : spent
              .dividedBy(budget.limit)
              .times(100)
              .toDecimalPlaces(0)
              .toNumber();
        return {
          id: budget.id,
          category: budget.category.name,
          color: budget.category.color,
          limit: budget.limit,
          spent,
          percentage,
          state:
            percentage >= 100
              ? 'EXCEEDED'
              : percentage >= 90
                ? 'NEAR_LIMIT'
                : percentage >= budget.alertAt
                  ? 'ATTENTION'
                  : 'NORMAL',
        };
      })
      .filter((item) => item.state !== 'NORMAL');

    const monthIncome = income._sum.amount ?? new Prisma.Decimal(0);
    const monthExpenses = expenseTotal;
    return {
      totalBalance: balance._sum.currentBalance ?? new Prisma.Decimal(0),
      monthIncome,
      monthExpenses,
      monthNet: monthIncome.minus(monthExpenses),
      recentTransactions,
      upcomingBills,
      categoryBreakdown,
      cashFlow: [...monthRows.values()],
      budgetAlerts,
    };
  }
}
