import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { GoalStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { ContributeGoalDto, CreateGoalDto } from './goals.dto.js';
@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string) {
    return this.prisma.financialGoal.findMany({
      where: { userId },
      include: { contributions: { orderBy: { date: 'desc' }, take: 5 } },
      orderBy: { createdAt: 'desc' },
    });
  }
  async create(userId: string, dto: CreateGoalDto) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    return this.prisma.financialGoal.create({
      data: {
        userId,
        ...dto,
        targetAmount: new Prisma.Decimal(dto.targetAmount),
      },
    });
  }
  async contribute(userId: string, id: string, dto: ContributeGoalDto) {
    const amount = new Prisma.Decimal(dto.amount);
    return this.prisma.$transaction(async (tx) => {
      const goal = await tx.financialGoal.findFirst({
        where: { id, userId, status: GoalStatus.ACTIVE },
      });
      if (!goal) throw new NotFoundException('Meta ativa não encontrada.');
      const contribution = await tx.goalContribution.create({
        data: { goalId: id, amount, date: dto.date, note: dto.note },
      });
      // The row returned by the increment already holds the new total, so a
      // concurrent contribution cannot make us decide on a stale amount.
      const updated = await tx.financialGoal.update({
        where: { id, userId },
        data: { currentAmount: { increment: amount } },
      });
      if (updated.currentAmount.greaterThanOrEqualTo(updated.targetAmount))
        await tx.financialGoal.updateMany({
          where: { id, userId },
          data: { status: GoalStatus.COMPLETED },
        });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'GOAL_CONTRIBUTION_CREATED',
          entityType: 'FinancialGoal',
          entityId: id,
        },
      });
      return contribution;
    });
  }
}
