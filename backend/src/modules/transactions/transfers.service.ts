import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type Transaction } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import { isSavingAccountType } from '../../common/finance/saving-accounts.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateTransferDto } from './dto/create-transfer.dto.js';
import type { UpdateTransferDto } from './dto/update-transfer.dto.js';

type Half = Pick<Transaction, 'id' | 'accountId' | 'amount'>;

/**
 * The two halves of a transfer. Savings without an origin have only the
 * credit half. Anything else is not a complete transfer: null.
 */
function halvesOf(entries: (Half & Pick<Transaction, 'transferDirection'>)[]): {
  debit: (Half & { accountId: string }) | null;
  credit: Half & { accountId: string };
} | null {
  const half = (direction: TransferDirection) => {
    const row = entries.find((item) => item.transferDirection === direction);
    return row?.accountId ? { ...row, accountId: row.accountId } : null;
  };
  const debit = half(TransferDirection.DEBIT);
  const credit = half(TransferDirection.CREDIT);
  if (!credit || entries.length !== (debit ? 2 : 1)) return null;
  return { debit, credit };
}

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateTransferDto) {
    if (dto.sourceAccountId === dto.destinationAccountId)
      throw new BadRequestException('Escolha duas contas diferentes.');
    return this.prisma.$transaction((tx) => this.createInTx(tx, userId, dto));
  }

  /**
   * Same as create but joins the caller's database transaction. Without a
   * source account only the credit half is stored: the savings balance goes
   * up and no other account pays for it.
   */
  async createInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateTransferDto,
  ) {
    if (dto.sourceAccountId === dto.destinationAccountId)
      throw new BadRequestException('Escolha duas contas diferentes.');
    const amount = new Prisma.Decimal(dto.amount);
    const ids = [
      ...(dto.sourceAccountId ? [dto.sourceAccountId] : []),
      dto.destinationAccountId,
    ];
    const accounts = await tx.account.findMany({
      where: { userId, active: true, id: { in: ids } },
      select: { id: true, type: true },
    });
    if (accounts.length !== ids.length)
      throw new BadRequestException('Conta de origem ou destino inválida.');
    if (!dto.sourceAccountId && !isSavingAccountType(accounts[0]?.type))
      throw new BadRequestException(
        'Diga de qual conta o dinheiro saiu, ou escolha uma poupança ou investimento.',
      );
    const transferGroupId = randomUUID();
    const half = (accountId: string, transferDirection: TransferDirection) =>
      tx.transaction.create({
        data: {
          userId,
          accountId,
          type: TransactionType.TRANSFER,
          transferDirection,
          transferGroupId,
          amount,
          description: dto.description,
          notes: dto.notes,
          transactionDate: dto.transactionDate,
          status: TransactionStatus.PAID,
          paidAt: new Date(),
        },
      });
    const debit = dto.sourceAccountId
      ? await half(dto.sourceAccountId, TransferDirection.DEBIT)
      : null;
    const credit = await half(
      dto.destinationAccountId,
      TransferDirection.CREDIT,
    );
    if (dto.sourceAccountId)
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
   * Changes amount, date, description or notes of every half of a transfer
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
      const halves = halvesOf(entries);
      if (!halves)
        throw new NotFoundException(
          'Transferência não encontrada ou inconsistente.',
        );
      const { debit, credit } = halves;
      const amount =
        dto.amount === undefined
          ? credit.amount
          : new Prisma.Decimal(dto.amount);
      const delta = amount.minus(credit.amount);
      const data = {
        amount,
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.transactionDate !== undefined && {
          transactionDate: dto.transactionDate,
        }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      };
      for (const row of debit ? [debit, credit] : [credit]) {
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
        if (debit)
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
    const halves = halvesOf(entries);
    if (!halves)
      throw new BadRequestException(
        'Transferência não encontrada ou inconsistente.',
      );
    const { debit, credit } = halves;
    return this.prisma.$transaction(async (tx) => {
      // The amount is part of the condition: an edit that landed in between
      // would make the reversal below use a stale value.
      const deleted = await tx.transaction.deleteMany({
        where: { userId, transferGroupId, amount: credit.amount },
      });
      if (deleted.count !== entries.length)
        throw new ConflictException(
          'Esta transferência mudou ou já foi excluída. Atualize e tente de novo.',
        );
      if (debit)
        await tx.account.updateMany({
          where: { id: debit.accountId, userId },
          data: { currentBalance: { increment: debit.amount } },
        });
      await tx.account.updateMany({
        where: { id: credit.accountId, userId },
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
