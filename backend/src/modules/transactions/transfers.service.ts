import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateTransferDto } from './dto/create-transfer.dto.js';
import type { UpdateTransferDto } from './dto/update-transfer.dto.js';

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateTransferDto) {
    if (dto.sourceAccountId === dto.destinationAccountId)
      throw new BadRequestException('Escolha duas contas diferentes.');
    return this.prisma.$transaction((tx) => this.createInTx(tx, userId, dto));
  }

  /** Same as create but joins the caller's database transaction. */
  async createInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateTransferDto,
  ) {
    if (dto.sourceAccountId === dto.destinationAccountId)
      throw new BadRequestException('Escolha duas contas diferentes.');
    const amount = new Prisma.Decimal(dto.amount);
    const accounts = await tx.account.findMany({
      where: {
        userId,
        active: true,
        id: { in: [dto.sourceAccountId, dto.destinationAccountId] },
      },
      select: { id: true },
    });
    if (accounts.length !== 2)
      throw new BadRequestException('Conta de origem ou destino inválida.');
    const transferGroupId = randomUUID();
    const [debit, credit] = await Promise.all([
      tx.transaction.create({
        data: {
          userId,
          accountId: dto.sourceAccountId,
          type: TransactionType.TRANSFER,
          transferDirection: TransferDirection.DEBIT,
          transferGroupId,
          amount,
          description: dto.description,
          notes: dto.notes,
          transactionDate: dto.transactionDate,
          status: TransactionStatus.PAID,
          paidAt: new Date(),
        },
      }),
      tx.transaction.create({
        data: {
          userId,
          accountId: dto.destinationAccountId,
          type: TransactionType.TRANSFER,
          transferDirection: TransferDirection.CREDIT,
          transferGroupId,
          amount,
          description: dto.description,
          notes: dto.notes,
          transactionDate: dto.transactionDate,
          status: TransactionStatus.PAID,
          paidAt: new Date(),
        },
      }),
    ]);
    await tx.account.updateMany({
      where: { id: dto.sourceAccountId, userId },
      data: { currentBalance: { decrement: amount } },
    });
    await tx.account.updateMany({
      where: { id: dto.destinationAccountId, userId },
      data: { currentBalance: { increment: amount } },
    });
    await tx.auditEvent.create({
      data: {
        userId,
        event: 'TRANSFER_CREATED',
        entityType: 'Transfer',
        entityId: transferGroupId,
      },
    });
    return { id: transferGroupId, debit, credit };
  }

  /**
   * Changes amount, date, description or notes of both halves of a transfer
   * and moves the balance difference, all in one database transaction. Each
   * row only changes if it still holds the amount read here, so two edits at
   * once cannot apply the difference twice.
   */
  async update(
    userId: string,
    transferGroupId: string,
    dto: UpdateTransferDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const entries = await tx.transaction.findMany({
        where: { userId, transferGroupId, type: TransactionType.TRANSFER },
      });
      const debit = entries.find(
        (item) => item.transferDirection === TransferDirection.DEBIT,
      );
      const credit = entries.find(
        (item) => item.transferDirection === TransferDirection.CREDIT,
      );
      if (!debit?.accountId || !credit?.accountId || entries.length !== 2)
        throw new NotFoundException(
          'Transferência não encontrada ou inconsistente.',
        );
      const amount =
        dto.amount === undefined
          ? debit.amount
          : new Prisma.Decimal(dto.amount);
      const delta = amount.minus(debit.amount);
      const data = {
        amount,
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.transactionDate !== undefined && {
          transactionDate: dto.transactionDate,
        }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      };
      for (const row of [debit, credit]) {
        const changed = await tx.transaction.updateMany({
          where: { id: row.id, userId, amount: row.amount },
          data,
        });
        if (changed.count !== 1)
          throw new ConflictException(
            'Esta transferência mudou enquanto você editava. Tente de novo.',
          );
      }
      if (!delta.isZero()) {
        await tx.account.updateMany({
          where: { id: debit.accountId, userId },
          data: { currentBalance: { decrement: delta } },
        });
        await tx.account.updateMany({
          where: { id: credit.accountId, userId },
          data: { currentBalance: { increment: delta } },
        });
      }
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'TRANSFER_UPDATED',
          entityType: 'Transfer',
          entityId: transferGroupId,
        },
      });
      return { id: transferGroupId };
    });
  }

  async remove(userId: string, transferGroupId: string) {
    const entries = await this.prisma.transaction.findMany({
      where: { userId, transferGroupId, type: TransactionType.TRANSFER },
    });
    const debit = entries.find(
      (item) => item.transferDirection === TransferDirection.DEBIT,
    );
    const credit = entries.find(
      (item) => item.transferDirection === TransferDirection.CREDIT,
    );
    if (!debit?.accountId || !credit?.accountId || entries.length !== 2)
      throw new BadRequestException(
        'Transferência não encontrada ou inconsistente.',
      );
    const debitAccountId = debit.accountId;
    const creditAccountId = credit.accountId;
    return this.prisma.$transaction(async (tx) => {
      const deleted = await tx.transaction.deleteMany({
        where: { userId, transferGroupId },
      });
      if (deleted.count !== 2)
        throw new ConflictException('Esta transferência já foi excluída.');
      await tx.account.updateMany({
        where: { id: debitAccountId, userId },
        data: { currentBalance: { increment: debit.amount } },
      });
      await tx.account.updateMany({
        where: { id: creditAccountId, userId },
        data: { currentBalance: { decrement: credit.amount } },
      });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'TRANSFER_DELETED',
          entityType: 'Transfer',
          entityId: transferGroupId,
        },
      });
      return { success: true };
    });
  }
}
