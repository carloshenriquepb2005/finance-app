import { BadRequestException, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CategoryType,
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateRecurringDto } from './recurring.dto.js';
import { moneyEffect } from '../transactions/money-effect.js';
import { nextRecurringDate } from './recurring-date.js';
@Injectable()
export class RecurringService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string) {
    return this.prisma.recurringTransaction.findMany({
      where: { userId },
      orderBy: { nextRunAt: 'asc' },
    });
  }
  async create(userId: string, dto: CreateRecurringDto) {
    if (
      dto.type !== TransactionType.INCOME &&
      dto.type !== TransactionType.EXPENSE
    )
      throw new BadRequestException(
        'Só entradas e gastos podem ser recorrentes.',
      );
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId, active: true },
    });
    if (!account) throw new BadRequestException('Conta inválida.');
    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: {
          id: dto.categoryId,
          active: true,
          type:
            dto.type === TransactionType.INCOME
              ? CategoryType.INCOME
              : CategoryType.EXPENSE,
          OR: [{ userId }, { userId: null, isDefault: true }],
        },
        select: { id: true },
      });
      if (!category)
        throw new BadRequestException(
          'Categoria incompatível ou não encontrada.',
        );
    }
    return this.prisma.recurringTransaction.create({
      data: { userId, ...dto, amount: new Prisma.Decimal(dto.amount) },
    });
  }
  @Cron('0 6 * * *') async generateDue() {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const due = await this.prisma.recurringTransaction.findMany({
      where: {
        active: true,
        nextRunAt: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      take: 500,
    });
    for (const item of due) {
      try {
        await this.generateOne(item.id);
      } catch {
        // One broken recurrence must not stop the others; it is retried on
        // the next run. Nothing from the record is logged on purpose.
      }
    }
  }
  async generateOne(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.recurringTransaction.findUnique({ where: { id } });
      if (!item || !item.active) return null;
      const account = await tx.account.findFirst({
        where: { id: item.accountId, userId: item.userId, active: true },
        select: { id: true },
      });
      if (!account) return null;
      const existing = await tx.transaction.findUnique({
        where: {
          recurringTransactionId_scheduledFor: {
            recurringTransactionId: id,
            scheduledFor: item.nextRunAt,
          },
        },
      });
      const nextRunAt = nextRecurringDate(
        item.nextRunAt,
        item.frequency,
        item.interval,
      );
      if (existing) {
        await tx.recurringTransaction.update({
          where: { id },
          data: { nextRunAt },
        });
        return existing;
      }
      const created = await tx.transaction.create({
        data: {
          userId: item.userId,
          accountId: item.accountId,
          categoryId: item.categoryId,
          type: item.type,
          amount: item.amount,
          description: item.description,
          transactionDate: item.nextRunAt,
          dueDate: item.nextRunAt,
          status: TransactionStatus.PAID,
          paidAt: new Date(),
          recurringTransactionId: id,
          scheduledFor: item.nextRunAt,
        },
      });
      const effect = moneyEffect(
        item.type,
        TransactionStatus.PAID,
        item.amount,
      );
      await tx.account.updateMany({
        where: { id: item.accountId, userId: item.userId },
        data: { currentBalance: { increment: effect } },
      });
      await tx.recurringTransaction.update({
        where: { id },
        data: {
          nextRunAt,
          active: item.endDate ? nextRunAt <= item.endDate : true,
        },
      });
      return created;
    });
  }
}
