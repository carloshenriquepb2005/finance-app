import {
  BadRequestException,
  ConflictException,
  Injectable,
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
