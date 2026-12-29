import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CategoryType,
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import { SAVING_ACCOUNT_TYPES } from '../../common/finance/saving-accounts.js';
import { brazilianDay } from '../../common/validation/calendar-date.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateTransactionDto } from './dto/create-transaction.dto.js';
import type { TransactionQueryDto } from './dto/transaction-query.dto.js';
import type { UpdateTransactionDto } from './dto/update-transaction.dto.js';
import { CreditCardsService } from '../credit-cards/credit-cards.service.js';
import { moneyEffect } from './money-effect.js';
import { TransfersService } from './transfers.service.js';
import {
  readAccess,
  resourceOwner,
  transactionAccessWhere,
  type ReadAccess,
} from '../../common/access/access.js';

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transfers: TransfersService,
    private readonly cards: CreditCardsService,
  ) {}

  async list(userId: string, query: TransactionQueryDto) {
    const access = await readAccess(this.prisma, userId, query.scope ?? 'mine');
    const where: Prisma.TransactionWhereInput = {
      AND: [transactionAccessWhere(access)],
      userId: query.ownerId,
      creditCardId: query.creditCardId,
      accountId: query.accountId,
      categoryId: query.categoryId,
      type: query.type,
      status: query.status,
      description: query.search
        ? { contains: query.search, mode: 'insensitive' }
        : undefined,
      transactionDate:
        query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
      amount:
        query.minAmount || query.maxAmount
          ? { gte: query.minAmount, lte: query.maxAmount }
          : undefined,
      ...(query.kind === 'SAVING' && (await this.savingWhere(access, query))),
    };
    const items = await this.prisma.transaction.findMany({
      where,
      include: {
        account: { select: { name: true, color: true } },
        category: { select: { name: true, icon: true, color: true } },
        creditCard: { select: { name: true, color: true } },
        user: { select: { id: true, name: true } },
      },
      orderBy: [
        { transactionDate: 'desc' },
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
      take: 21,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
    });
    const hasMore = items.length > 20;
    if (hasMore) items.pop();
    return {
      items,
      nextCursor: hasMore ? items.at(-1)?.id : null,
      previousMonth:
        hasMore || !query.from
          ? null
          : await this.previousMonth(where, query.from),
    };
  }

  /** Closest month before `from` with entries for the same filters. */
  private async previousMonth(where: Prisma.TransactionWhereInput, from: Date) {
    const last = await this.prisma.transaction.findFirst({
      where: { ...where, transactionDate: { lt: from } },
      orderBy: { transactionDate: 'desc' },
      select: { transactionDate: true },
    });
    return last?.transactionDate.toISOString().slice(0, 7) ?? null;
  }

  /**
   * "Guardado", with the monthly sheet's rule: the credit half of transfers
   * into a savings or investment account, except from another one of those.
   */
  private async savingWhere(
    access: ReadAccess,
    query: TransactionQueryDto,
  ): Promise<Prisma.TransactionWhereInput> {
    const betweenSavings = await this.prisma.transaction.findMany({
      where: {
        AND: [transactionAccessWhere(access)],
        type: TransactionType.TRANSFER,
        transferDirection: TransferDirection.DEBIT,
        transferGroupId: { not: null },
        account: { type: { in: SAVING_ACCOUNT_TYPES } },
        transactionDate: query.to ? { lte: query.to } : undefined,
      },
      select: { transferGroupId: true },
    });
    return {
      type: TransactionType.TRANSFER,
      transferDirection: TransferDirection.CREDIT,
      account: { type: { in: SAVING_ACCOUNT_TYPES } },
      transferGroupId: {
        not: null,
        notIn: betweenSavings.flatMap((row) => row.transferGroupId ?? []),
      },
    };
  }

  /**
   * "Vou pagar" entries whose payment day has come (`today` is the person's
   * local date): the app asks whether each one was really paid.
   */
  awaitingConfirmation(userId: string, today?: string) {
    const day = today ? new Date(`${today}T00:00:00.000Z`) : new Date();
    if (
      today &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(today) ||
        Number.isNaN(day.getTime()) ||
        day.toISOString().slice(0, 10) !== today)
    )
      throw new BadRequestException('Data inválida.');
    return this.prisma.transaction.findMany({
      where: {
        userId,
        status: TransactionStatus.PENDING,
        creditCardId: null,
        type: { in: [TransactionType.INCOME, TransactionType.EXPENSE] },
        dueDate: { lte: day },
      },
      select: {
        id: true,
        type: true,
        amount: true,
        description: true,
        dueDate: true,
        transactionDate: true,
        account: { select: { name: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: 20,
    });
  }

  async getVisible(userId: string, id: string) {
    const access = await readAccess(this.prisma, userId);
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, AND: [transactionAccessWhere(access)] },
      include: {
        account: { select: { name: true, color: true } },
        category: { select: { name: true, icon: true, color: true } },
        creditCard: { select: { name: true, color: true } },
        user: { select: { id: true, name: true } },
        creditCardInvoice: { select: { status: true } },
        installment: {
          select: {
            id: true,
            description: true,
            totalAmount: true,
            installmentCount: true,
            purchaseDate: true,
          },
        },
      },
    });
    if (!transaction)
      throw new NotFoundException('Movimentação não encontrada.');
    const otherHalf = transaction.transferGroupId
      ? await this.prisma.transaction.findFirst({
          where: {
            transferGroupId: transaction.transferGroupId,
            id: { not: id },
            AND: [transactionAccessWhere(access)],
          },
          select: { account: { select: { name: true } } },
        })
      : null;
    return {
      ...transaction,
      /** The other account of a transfer, when the caller may see it. */
      counterpart: otherHalf?.account ?? null,
    };
  }

  /** Owner-only lookup. */
  async get(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
    });
    if (!transaction)
      throw new NotFoundException('Movimentação não encontrada.');
    return transaction;
  }

  /**
   * Lookup for edits and deletes: the owner, or the family member who posted
   * it on an account or card still shared with them (checked by resourceOwner).
   */
  private async getWritable(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, OR: [{ userId }, { createdById: userId }] },
    });
    if (!transaction)
      throw new NotFoundException('Movimentação não encontrada.');
    if (transaction.userId !== userId) {
      const target = transaction.accountId
        ? { accountId: transaction.accountId }
        : transaction.creditCardId
          ? { creditCardId: transaction.creditCardId }
          : null;
      const owner = target
        ? await resourceOwner(this.prisma, userId, target)
        : null;
      if (owner !== transaction.userId)
        throw new NotFoundException('Movimentação não encontrada.');
    }
    return transaction;
  }

  async create(userId: string, dto: CreateTransactionDto) {
    return this.prisma.$transaction((tx) => this.createInTx(tx, userId, dto));
  }

  /** Same as create but joins the caller's database transaction. */
  async createInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateTransactionDto,
  ) {
    this.assertManualType(dto.type);
    const status = dto.status ?? TransactionStatus.PAID;
    const amount = new Prisma.Decimal(dto.amount);
    // Own account, or one shared with the caller: the row belongs to its owner.
    const ownerId = await this.assertReferences(
      tx,
      userId,
      dto.accountId,
      dto.categoryId,
      dto.type,
    );
    const transaction = await tx.transaction.create({
      data: {
        ...dto,
        userId: ownerId,
        createdById: ownerId === userId ? null : userId,
        amount,
        status,
        paidAt: status === TransactionStatus.PAID ? new Date() : null,
      },
    });
    const effect = moneyEffect(dto.type, status, amount);
    if (!effect.isZero())
      await tx.account.updateMany({
        where: { id: dto.accountId, userId: ownerId },
        data: { currentBalance: { increment: effect } },
      });
    await tx.auditEvent.create({
      data: {
        userId,
        event: 'TRANSACTION_CREATED',
        entityType: 'Transaction',
        entityId: transaction.id,
      },
    });
    return transaction;
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto) {
    const existing = await this.getWritable(userId, id);
    const ownerId = existing.userId;
    this.assertNotOpeningBalance(existing.type);
    if (existing.type === TransactionType.TRANSFER) {
      if (!existing.transferGroupId)
        throw new BadRequestException(
          'Para mudar o pagamento da fatura, exclua-o e pague de novo.',
        );
      if (dto.type || dto.accountId || dto.categoryId || dto.status)
        throw new BadRequestException(
          'Em uma transferência só dá para mudar valor, data, descrição e observações.',
        );
      await this.transfers.update(userId, existing.transferGroupId, {
        amount: dto.amount,
        description: dto.description,
        transactionDate: dto.transactionDate,
        notes: dto.notes,
      });
      return this.get(userId, id);
    }
    if (existing.creditCardId)
      throw new BadRequestException(
        'Compras no cartão são editadas pela compra (PATCH /credit-cards/purchases/:id).',
      );
    if (!existing.accountId)
      throw new BadRequestException('Movimentação sem conta associada.');
    const existingAccountId = existing.accountId;
    const type = dto.type ?? existing.type;
    this.assertManualType(type);
    const accountId = dto.accountId ?? existing.accountId;
    const categoryId = dto.categoryId ?? existing.categoryId ?? undefined;
    const status = dto.status ?? existing.status;
    const amount = dto.amount
      ? new Prisma.Decimal(dto.amount)
      : existing.amount;

    return this.prisma.$transaction(async (tx) => {
      const newOwner = await this.assertReferences(
        tx,
        userId,
        accountId,
        categoryId,
        type,
        existing.createdById ?? undefined,
      );
      if (newOwner !== ownerId)
        throw new BadRequestException(
          'Escolha uma conta do mesmo dono deste lançamento.',
        );
      // Matches only if nobody changed the balance-relevant fields since we
      // read them; otherwise the reversal below would use stale values.
      const claimed = await tx.transaction.updateMany({
        where: this.unchanged(existing),
        data: { updatedAt: new Date() },
      });
      if (claimed.count !== 1) throw this.staleError();
      const oldEffect = moneyEffect(
        existing.type,
        existing.status,
        existing.amount,
      );
      if (!oldEffect.isZero())
        await tx.account.updateMany({
          where: { id: existingAccountId, userId: ownerId },
          data: { currentBalance: { decrement: oldEffect } },
        });
      const updated = await tx.transaction.update({
        where: { id, userId: ownerId },
        data: {
          ...dto,
          amount,
          paidAt:
            status === TransactionStatus.PAID
              ? (existing.paidAt ?? new Date())
              : null,
        },
      });
      const newEffect = moneyEffect(type, status, amount);
      if (!newEffect.isZero())
        await tx.account.updateMany({
          where: { id: accountId, userId: ownerId },
          data: { currentBalance: { increment: newEffect } },
        });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'TRANSACTION_UPDATED',
          entityType: 'Transaction',
          entityId: id,
        },
      });
      return updated;
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.getWritable(userId, id);
    const ownerId = existing.userId;
    this.assertNotOpeningBalance(existing.type);
    // Entries made of several records are undone by the service that made them.
    if (existing.type === TransactionType.TRANSFER) {
      if (existing.transferGroupId)
        return this.transfers.remove(userId, existing.transferGroupId);
      if (existing.creditCardInvoiceId)
        return this.cards.undoInvoicePayment(
          userId,
          existing.creditCardInvoiceId,
        );
    }
    if (existing.installmentId)
      return this.cards.removePurchase(userId, existing.installmentId);
    if (!existing.accountId)
      throw new BadRequestException('Movimentação sem conta associada.');
    const accountId = existing.accountId;
    return this.prisma.$transaction(async (tx) => {
      const deleted = await tx.transaction.deleteMany({
        where: this.unchanged(existing),
      });
      if (deleted.count !== 1) throw this.staleError();
      const effect = moneyEffect(
        existing.type,
        existing.status,
        existing.amount,
      );
      if (!effect.isZero())
        await tx.account.updateMany({
          where: { id: accountId, userId: ownerId },
          data: { currentBalance: { decrement: effect } },
        });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'TRANSACTION_DELETED',
          entityType: 'Transaction',
          entityId: id,
        },
      });
      return { success: true };
    });
  }

  async duplicate(userId: string, id: string) {
    const item = await this.get(userId, id);
    if (
      item.creditCardId ||
      (item.type !== TransactionType.INCOME &&
        item.type !== TransactionType.EXPENSE)
    )
      throw new BadRequestException(
        'Esta movimentação não pode ser duplicada por este fluxo.',
      );
    if (!item.accountId)
      throw new BadRequestException('Movimentação sem conta associada.');
    return this.create(userId, {
      accountId: item.accountId,
      categoryId: item.categoryId ?? undefined,
      type: item.type,
      amount: item.amount.toFixed(4),
      description: item.description,
      transactionDate: brazilianDay(),
      status: item.status,
      notes: item.notes ?? undefined,
    });
  }

  /** Checks the account and category and returns the account's owner. */
  private async assertReferences(
    db: Prisma.TransactionClient,
    userId: string,
    accountId: string,
    categoryId: string | undefined,
    type: TransactionType,
    authorId?: string,
  ): Promise<string> {
    const ownerId = await resourceOwner(db, userId, { accountId });
    if (!ownerId)
      throw new BadRequestException('Conta inválida ou desativada.');
    if (categoryId) {
      const categoryType =
        type === TransactionType.INCOME
          ? CategoryType.INCOME
          : CategoryType.EXPENSE;
      const category = await db.category.findFirst({
        where: {
          id: categoryId,
          active: true,
          type: categoryType,
          // The caller's, the author's (when the owner edits it), or a default one.
          OR: [
            { userId: { in: [userId, ...(authorId ? [authorId] : [])] } },
            { userId: null, isDefault: true },
          ],
        },
        select: { id: true },
      });
      if (!category)
        throw new BadRequestException(
          'Categoria incompatível ou não encontrada.',
        );
    }
    return ownerId;
  }

  private assertManualType(type: TransactionType) {
    if (type === TransactionType.TRANSFER)
      throw new BadRequestException('Use o endpoint de transferências.');
    this.assertNotOpeningBalance(type);
  }

  /** The opening balance belongs to the account and is edited there. */
  private assertNotOpeningBalance(type: TransactionType) {
    if (type === TransactionType.OPENING_BALANCE)
      throw new BadRequestException(
        'O saldo inicial é alterado na edição da conta.',
      );
  }

  private unchanged(existing: {
    id: string;
    userId: string;
    accountId: string | null;
    type: TransactionType;
    status: TransactionStatus;
    amount: Prisma.Decimal;
  }): Prisma.TransactionWhereInput {
    return {
      id: existing.id,
      userId: existing.userId,
      accountId: existing.accountId,
      type: existing.type,
      status: existing.status,
      amount: existing.amount,
    };
  }

  private staleError() {
    return new ConflictException(
      'Esta movimentação foi alterada agora há pouco. Atualize e tente de novo.',
    );
  }
}
