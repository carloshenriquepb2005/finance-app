import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CategoryType,
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { PlanLimits } from '../../common/constants/plan-limits.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateTransactionDto } from './dto/create-transaction.dto.js';
import type { TransactionQueryDto } from './dto/transaction-query.dto.js';
import type { UpdateTransactionDto } from './dto/update-transaction.dto.js';
import { moneyEffect } from './money-effect.js';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: TransactionQueryDto) {
    const where: Prisma.TransactionWhereInput = {
      userId,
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
    };
    const items = await this.prisma.transaction.findMany({
      where,
      include: {
        account: { select: { name: true, color: true } },
        category: { select: { name: true, icon: true, color: true } },
      },
      orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
      take: 21,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
    });
    const hasMore = items.length > 20;
    if (hasMore) items.pop();
    return { items, nextCursor: hasMore ? items.at(-1)?.id : null };
  }

  async get(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
    });
    if (!transaction)
      throw new NotFoundException('Movimentação não encontrada.');
    return transaction;
  }

  async create(userId: string, dto: CreateTransactionDto) {
    this.assertManualType(dto.type);
    const status = dto.status ?? TransactionStatus.PAID;
    const amount = new Prisma.Decimal(dto.amount);
    await this.assertReferences(
      userId,
      dto.accountId,
      dto.categoryId,
      dto.type,
    );
    await this.assertMonthlyLimit(userId, dto.transactionDate);

    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          ...dto,
          userId,
          amount,
          status,
          paidAt: status === TransactionStatus.PAID ? new Date() : null,
        },
      });
      const effect = moneyEffect(dto.type, status, amount);
      if (!effect.isZero())
        await tx.account.update({
          where: { id: dto.accountId },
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
    });
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto) {
    const existing = await this.get(userId, id);
    if (existing.type === TransactionType.TRANSFER)
      throw new BadRequestException(
        'Edite transferências pelo fluxo de transferência.',
      );
    if (existing.creditCardId)
      throw new BadRequestException(
        'Compras no cartão devem ser alteradas pelo fluxo da fatura.',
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
    await this.assertReferences(userId, accountId, categoryId, type);

    return this.prisma.$transaction(async (tx) => {
      const oldEffect = moneyEffect(
        existing.type,
        existing.status,
        existing.amount,
      );
      if (!oldEffect.isZero())
        await tx.account.update({
          where: { id: existingAccountId },
          data: { currentBalance: { decrement: oldEffect } },
        });
      const updated = await tx.transaction.update({
        where: { id },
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
        await tx.account.update({
          where: { id: accountId },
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
    const existing = await this.get(userId, id);
    if (existing.type === TransactionType.TRANSFER)
      throw new BadRequestException(
        'Exclua transferências pelo fluxo de transferência.',
      );
    if (existing.creditCardId)
      throw new BadRequestException(
        'Compras no cartão devem ser excluídas pelo fluxo da fatura.',
      );
    if (!existing.accountId)
      throw new BadRequestException('Movimentação sem conta associada.');
    const accountId = existing.accountId;
    return this.prisma.$transaction(async (tx) => {
      const effect = moneyEffect(
        existing.type,
        existing.status,
        existing.amount,
      );
      if (!effect.isZero())
        await tx.account.update({
          where: { id: accountId },
          data: { currentBalance: { decrement: effect } },
        });
      await tx.transaction.delete({ where: { id } });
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
    if (item.type === TransactionType.TRANSFER || item.creditCardId)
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
      transactionDate: new Date(),
      status: item.status,
      notes: item.notes ?? undefined,
    });
  }

  private async assertReferences(
    userId: string,
    accountId: string,
    categoryId: string | undefined,
    type: TransactionType,
  ) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId, active: true },
      select: { id: true },
    });
    if (!account)
      throw new BadRequestException('Conta inválida ou desativada.');
    if (categoryId) {
      const categoryType =
        type === TransactionType.INCOME
          ? CategoryType.INCOME
          : CategoryType.EXPENSE;
      const category = await this.prisma.category.findFirst({
        where: {
          id: categoryId,
          active: true,
          type: categoryType,
          OR: [{ userId }, { userId: null, isDefault: true }],
        },
        select: { id: true },
      });
      if (!category)
        throw new BadRequestException(
          'Categoria incompatível ou não encontrada.',
        );
    }
  }

  private assertManualType(type: TransactionType) {
    if (type === TransactionType.TRANSFER)
      throw new BadRequestException('Use o endpoint de transferências.');
  }

  private async assertMonthlyLimit(userId: string, date: Date) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { plan: true },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    const start = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1),
    );
    const end = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1),
    );
    const count = await this.prisma.transaction.count({
      where: { userId, transactionDate: { gte: start, lt: end } },
    });
    if (count >= PlanLimits[profile.plan].monthlyTransactions)
      throw new BadRequestException('Limite mensal de movimentações atingido.');
  }
}
