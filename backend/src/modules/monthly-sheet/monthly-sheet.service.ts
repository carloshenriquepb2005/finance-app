import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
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
import { isSavingAccountType } from '../../common/finance/saving-accounts.js';
import { PrismaService } from '../../database/prisma.service.js';

const MAX_ROWS = 1000;

export type SheetRow = {
  id: string;
  kind: 'INCOME' | 'EXPENSE' | 'CARD_PURCHASE' | 'SAVING' | 'TRANSFER';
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
  /** Savings and transfers: id of the group, used to edit or undo it. */
  transferGroupId: string | null;
  /** Savings and transfers: both accounts, when the caller may see them. */
  fromAccountName: string | null;
  toAccountName: string | null;
  /** Savings that did not leave a visible account: not taken from "Sobrou". */
  external: boolean;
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
      fromAccountName: null,
      toAccountName: null,
      external: false,
      locked: item.creditCardInvoice?.status === 'PAID',
    });

    const incomes: SheetRow[] = [];
    const accountRows: SheetRow[] = [];
    const cardRows: SheetRow[] = [];
    const transfers = new Map<string, typeof rows>();
    for (const item of rows) {
      // Part of the balance, never income, expense or savings of the month.
      if (item.type === TransactionType.OPENING_BALANCE) continue;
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

    // Money put into a savings/investment account, from a normal account or
    // without an origin. Every other transfer only changes places.
    const savings: SheetRow[] = [];
    const moved: SheetRow[] = [];
    for (const group of transfers.values()) {
      const credit = group.find(
        (item) => item.transferDirection === TransferDirection.CREDIT,
      );
      const debit = group.find(
        (item) => item.transferDirection === TransferDirection.DEBIT,
      );
      const shown = credit ?? debit;
      if (!shown) continue;
      const names = {
        fromAccountName: debit?.account?.name ?? null,
        toAccountName: credit?.account?.name ?? null,
      };
      if (
        credit?.account &&
        isSavingAccountType(credit.account.type) &&
        !isSavingAccountType(debit?.account?.type)
      )
        savings.push({
          ...toRow(credit, 'SAVING'),
          ...names,
          accountId: debit?.accountId ?? credit.accountId,
          accountName: debit?.account?.name ?? credit.account.name,
          external: !debit,
        });
      else moved.push({ ...toRow(shown, 'TRANSFER'), ...names });
    }

    const sum = (list: SheetRow[]) =>
      list.reduce(
        (total, row) => total.plus(row.amount),
        new Prisma.Decimal(0),
      );
    const income = sum(incomes);
    const expense = sum(accountRows).plus(sum(cardRows));
    const saved = sum(savings);
    const savedExternal = sum(savings.filter((row) => row.external));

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
      /** Between the person's own accounts: outside every total. */
      transfers: moved,
      totals: {
        income: money(income),
        expense: money(expense),
        saved: money(saved),
        savedExternal: money(savedExternal),
        remaining: money(
          income.minus(expense).minus(saved.minus(savedExternal)),
        ),
      },
    };
  }
}
