import { BadRequestException, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '../../generated/prisma/client.js';
import {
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
    if (dto.type === TransactionType.TRANSFER)
      throw new BadRequestException(
        'Recorrência de transferência não é suportada.',
      );
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId, active: true },
    });
    if (!account) throw new BadRequestException('Conta inválida.');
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
    for (const item of due) await this.generateOne(item.id);
  }
  async generateOne(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.recurringTransaction.findUnique({ where: { id } });
      if (!item || !item.active) return null;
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
      await tx.account.update({
        where: { id: item.accountId },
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
