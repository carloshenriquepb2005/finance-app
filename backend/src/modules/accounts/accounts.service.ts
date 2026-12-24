import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  accountAccessWhere,
  readAccess,
  type ViewScope,
} from '../../common/access/access.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateAccountDto } from './dto/create-account.dto.js';
import type { UpdateAccountDto } from './dto/update-account.dto.js';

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

  async update(userId: string, id: string, dto: UpdateAccountDto) {
    await this.get(userId, id);
    const safe = { ...dto };
    delete safe.initialBalance;
    const result = await this.prisma.account.updateMany({
      where: { id, userId },
      data: safe,
    });
    if (!result.count) throw new NotFoundException('Conta não encontrada.');
    return this.get(userId, id);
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
