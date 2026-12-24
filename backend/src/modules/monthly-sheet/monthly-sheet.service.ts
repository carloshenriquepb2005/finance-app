import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  AccountType,
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import {
  accountAccessWhere,
  cardAccessWhere,
  readAccess,
  transactionAccessWhere,
  type ViewScope,
} from '../../common/access/access.js';
import { PrismaService } from '../../database/prisma.service.js';

const MAX_ROWS = 1000;
const SAVING_TYPES: string[] = [AccountType.SAVINGS, AccountType.INVESTMENT];

export type SheetRow = {
  id: string;
  kind: 'INCOME' | 'EXPENSE' | 'CARD_PURCHASE' | 'SAVING';
  description: string;
  amount: string;
  date: string;
  status: string;
  /** "Vou pagar": the day the person plans to pay. */
  dueDate: string | null;
  accountId: string | null;
  accountName: string | null;
  creditCardId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  ownerId: string;
  ownerName: string | null;
  /** Family member who posted it on a shared account or card. */
  createdByName: string | null;
  /** The owner, or the family member who posted it, may edit. */
  editable: boolean;
  /** Card rows: editing goes through the whole purchase. */
  purchase: null | {
    id: string;
    description: string;
    totalAmount: string;
    installmentCount: number;
    purchaseDate: string;
  };
  /** Savings rows: id of the transfer group, used to undo it. */
  transferGroupId: string | null;
  locked: boolean;
};

const day = (date: Date) => date.toISOString().slice(0, 10);
const money = (value: Prisma.Decimal) => value.toFixed(4);

@Injectable()
export class MonthlySheetService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string, month: string, scope: ViewScope = 'mine') {
    const [year, monthIndex] = month.split('-').map(Number);
    const start = new Date(Date.UTC(year, monthIndex - 1, 1));
    const end = new Date(Date.UTC(year, monthIndex, 1));
    const access = await readAccess(this.prisma, userId, scope);

    const [accounts, cards, invoices, rows] = await Promise.all([
      this.prisma.account.findMany({
        where: { AND: [accountAccessWhere(access)], active: true },
        select: { id: true, name: true, type: true, userId: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.creditCard.findMany({
        where: { AND: [cardAccessWhere(access)], active: true },
        select: {
          id: true,
          name: true,
          closingDay: true,
          dueDay: true,
          userId: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.creditCardInvoice.findMany({
        where: {
          referenceMonth: start,
          creditCard: { AND: [cardAccessWhere(access)], active: true },
        },
        select: {
          id: true,
          creditCardId: true,
          status: true,
          total: true,
          dueDate: true,
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          AND: [transactionAccessWhere(access)],
          transactionDate: { gte: start, lt: end },
          status: { not: TransactionStatus.CANCELLED },
        },
        include: {
          account: { select: { name: true, type: true } },
          category: { select: { name: true } },
          user: { select: { name: true } },
          createdBy: { select: { name: true } },
          installment: true,
          creditCardInvoice: { select: { status: true } },
        },
        orderBy: [{ transactionDate: 'asc' }, { createdAt: 'asc' }],
        take: MAX_ROWS + 1,
      }),
    ]);
    const truncated = rows.length > MAX_ROWS;
    if (truncated) rows.pop();

    const toRow = (
      item: (typeof rows)[number],
      kind: SheetRow['kind'],
    ): SheetRow => ({
      id: item.id,
      kind,
      description: item.description,
      amount: money(item.amount),
      date: day(item.transactionDate),
      status: item.status,
      dueDate: item.dueDate && !item.creditCardId ? day(item.dueDate) : null,
      accountId: item.accountId,
      accountName: item.account?.name ?? null,
      creditCardId: item.creditCardId,
      categoryId: item.categoryId,
      categoryName: item.category?.name ?? null,
      ownerId: item.userId,
      ownerName: item.user.name ?? null,
      createdByName: item.createdBy?.name ?? null,
      editable: item.userId === userId || item.createdById === userId,
      purchase: item.installment
        ? {
            id: item.installment.id,
            description: item.installment.description,
            totalAmount: money(item.installment.totalAmount),
            installmentCount: item.installment.installmentCount,
            purchaseDate: day(item.installment.purchaseDate),
          }
        : null,
      transferGroupId: item.transferGroupId,
      locked: item.creditCardInvoice?.status === 'PAID',
    });

    const incomes: SheetRow[] = [];
    const accountRows: SheetRow[] = [];
    const cardRows: SheetRow[] = [];
    const transfers = new Map<string, typeof rows>();
    for (const item of rows) {
      if (item.type === TransactionType.TRANSFER) {
        if (!item.transferGroupId) continue;
        const group = transfers.get(item.transferGroupId) ?? [];
        group.push(item);
        transfers.set(item.transferGroupId, group);
      } else if (item.creditCardId) cardRows.push(toRow(item, 'CARD_PURCHASE'));
      else if (item.type === TransactionType.INCOME)
        incomes.push(toRow(item, 'INCOME'));
      else accountRows.push(toRow(item, 'EXPENSE'));
    }

    // Money moved into a savings/investment account from a normal account.
    const savings: SheetRow[] = [];
    for (const group of transfers.values()) {
      const credit = group.find(
        (item) => item.transferDirection === TransferDirection.CREDIT,
      );
      const debit = group.find(
        (item) => item.transferDirection === TransferDirection.DEBIT,
      );
      if (
        credit?.account &&
        SAVING_TYPES.includes(credit.account.type) &&
        !(debit?.account && SAVING_TYPES.includes(debit.account.type))
      )
        savings.push({
          ...toRow(credit, 'SAVING'),
          accountId: debit?.accountId ?? credit.accountId,
          accountName: debit?.account?.name ?? credit.account.name,
        });
    }

    const sum = (list: SheetRow[]) =>
      list.reduce(
        (total, row) => total.plus(row.amount),
        new Prisma.Decimal(0),
      );
    const income = sum(incomes);
    const expense = sum(accountRows).plus(sum(cardRows));
    const saved = sum(savings);

    return {
      month,
      scope,
      truncated,
      accounts: accounts.map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        ownerId: item.userId,
        // Own, or shared with the caller: both can receive new entries.
        editable: item.userId === userId || access.accountIds.includes(item.id),
      })),
      cards: cards.map((card) => {
        const invoice = invoices.find((item) => item.creditCardId === card.id);
        return {
          id: card.id,
          name: card.name,
          closingDay: card.closingDay,
          dueDay: card.dueDay,
          ownerId: card.userId,
          editable: card.userId === userId || access.cardIds.includes(card.id),
          invoice: invoice
            ? {
                id: invoice.id,
                status: invoice.status,
                total: money(invoice.total),
                dueDate: day(invoice.dueDate),
              }
            : null,
        };
      }),
      incomes,
      accountRows,
      cardRows,
      savings,
      totals: {
        income: money(income),
        expense: money(expense),
        saved: money(saved),
        remaining: money(income.minus(expense).minus(saved)),
      },
    };
  }
}
