import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import {
  accountAccessWhere,
  readAccess,
  type ViewScope,
} from '../../common/access/access.js';
import { brazilianDay } from '../../common/validation/calendar-date.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateAccountDto } from './dto/create-account.dto.js';
import type { UpdateAccountDto } from './dto/update-account.dto.js';

const OPENING_BALANCE_NAME = 'Saldo inicial';


/** The line amount is never negative: the direction carries the sign. */
function openingBalanceValue(initialBalance: Prisma.Decimal) {
  return {
    amount: initialBalance.abs(),
    transferDirection: initialBalance.isNegative()
      ? TransferDirection.DEBIT
      : TransferDirection.CREDIT,
  };
}

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, view: ViewScope = 'mine') {
    const access = await readAccess(this.prisma, userId, view);
    return this.prisma.account.findMany({
      where: { AND: [accountAccessWhere(access)], active: true },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Visible to the owner and, through readAccess, to family/share readers. */
  async getVisible(userId: string, id: string) {
    const access = await readAccess(this.prisma, userId);
    const account = await this.prisma.account.findFirst({
      where: { id, AND: [accountAccessWhere(access)] },
      include: { user: { select: { id: true, name: true } } },
    });
    if (!account) throw new NotFoundException('Conta não encontrada.');
    return account;
  }

  /** Owner-only lookup, used by every write path. */
  async get(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!account) throw new NotFoundException('Conta não encontrada.');
    return account;
  }

  async create(userId: string, dto: CreateAccountDto) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!profile)
      throw new NotFoundException(
        'Perfil não encontrado. Confirme seu e-mail e entre novamente.',
      );
    const initialBalance = new Prisma.Decimal(dto.initialBalance);
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          userId,
          ...dto,
          initialBalance,
          currentBalance: initialBalance,
        },
      });
      await this.createOpeningBalance(tx, account);
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'ACCOUNT_CREATED',
          entityType: 'Account',
          entityId: account.id,
        },
      });
      return account;
    });
  }

  /**
   * Changing the opening balance moves the current balance by the difference
   * and rewrites the statement line, all in one database transaction. The
   * account only changes if it still holds the opening balance read here, so
   * two edits at once cannot apply the difference twice.
   */
  async update(userId: string, id: string, dto: UpdateAccountDto) {
    const { initialBalance: typed, ...details } = dto;
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.account.findFirst({ where: { id, userId } });
      if (!account) throw new NotFoundException('Conta não encontrada.');
      const initialBalance = !typed
        ? account.initialBalance
        : new Prisma.Decimal(typed);
      const delta = initialBalance.minus(account.initialBalance);
      const changed = await tx.account.updateMany({
        where: { id, userId, initialBalance: account.initialBalance },
        data: {
          ...details,
          initialBalance,
          currentBalance: { increment: delta },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          'Esta conta mudou enquanto você editava. Tente de novo.',
        );
      if (!delta.isZero()) {
        const line = await tx.transaction.updateMany({
          where: {
            userId,
            accountId: id,
            type: TransactionType.OPENING_BALANCE,
          },
          data: openingBalanceValue(initialBalance),
        });
        if (!line.count)
          await this.createOpeningBalance(tx, { ...account, initialBalance });
      }
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'ACCOUNT_UPDATED',
          entityType: 'Account',
          entityId: id,
        },
      });
      return tx.account.findFirstOrThrow({ where: { id, userId } });
    });
  }

  /** The first line of the account's statement. It has no origin. */
  private createOpeningBalance(
    tx: Prisma.TransactionClient,
    account: {
      id: string;
      userId: string;
      initialBalance: Prisma.Decimal;
      createdAt: Date;
    },
  ) {
    return tx.transaction.create({
      data: {
        userId: account.userId,
        accountId: account.id,
        type: TransactionType.OPENING_BALANCE,
        ...openingBalanceValue(account.initialBalance),
        description: OPENING_BALANCE_NAME,

        transactionDate: brazilianDay(account.createdAt),
        status: TransactionStatus.PAID,
        paidAt: account.createdAt,
        createdAt: account.createdAt,
      },
    });
  }

  async deactivate(userId: string, id: string) {
    const account = await this.get(userId, id);
    if (account.currentBalance.toDecimalPlaces(4).isZero() === false) {
      throw new BadRequestException(
        'Transfira ou ajuste o saldo para zero antes de desativar a conta.',
      );
    }
    await this.prisma.account.updateMany({
      where: { id, userId },
      data: { active: false },
    });
    return { success: true };
  }
}
