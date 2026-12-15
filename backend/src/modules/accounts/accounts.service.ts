import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PlanLimits } from '../../common/constants/plan-limits.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateAccountDto } from './dto/create-account.dto.js';
import type { UpdateAccountDto } from './dto/update-account.dto.js';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.account.findMany({
      where: { userId, active: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async get(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!account) throw new NotFoundException('Conta não encontrada.');
    return account;
  }

  async create(userId: string, dto: CreateAccountDto) {
    const [profile, accountCount] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { id: userId },
        select: { plan: true },
      }),
      this.prisma.account.count({ where: { userId, active: true } }),
    ]);
    if (!profile)
      throw new NotFoundException(
        'Perfil não encontrado. Confirme seu e-mail e entre novamente.',
      );
    if (accountCount >= PlanLimits[profile.plan].accounts) {
      throw new BadRequestException(
        'Você atingiu o limite de contas do plano atual.',
      );
    }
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
    return this.prisma.account.update({ where: { id }, data: safe });
  }

  async deactivate(userId: string, id: string) {
    const account = await this.get(userId, id);
    if (account.currentBalance.toDecimalPlaces(4).isZero() === false) {
      throw new BadRequestException(
        'Transfira ou ajuste o saldo para zero antes de desativar a conta.',
      );
    }
    await this.prisma.account.update({
      where: { id },
      data: { active: false },
    });
    return { success: true };
  }
}
