import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { GoalStatus } from '../../generated/prisma/enums.js';
import { PlanLimits } from '../../common/constants/plan-limits.js';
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
    const [profile, count] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { id: userId },
        select: { plan: true },
      }),
      this.prisma.financialGoal.count({
        where: { userId, status: GoalStatus.ACTIVE },
      }),
    ]);
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    if (count >= PlanLimits[profile.plan].goals)
      throw new BadRequestException('Limite de metas do plano atingido.');
    return this.prisma.financialGoal.create({
      data: {
        userId,
        ...dto,
        targetAmount: new Prisma.Decimal(dto.targetAmount),
      },
    });
  }
  async contribute(userId: string, id: string, dto: ContributeGoalDto) {
    const goal = await this.prisma.financialGoal.findFirst({
      where: { id, userId, status: GoalStatus.ACTIVE },
    });
    if (!goal) throw new NotFoundException('Meta ativa não encontrada.');
    const amount = new Prisma.Decimal(dto.amount);
    return this.prisma.$transaction(async (tx) => {
      const contribution = await tx.goalContribution.create({
        data: { goalId: id, amount, date: dto.date, note: dto.note },
      });
      const nextAmount = goal.currentAmount.plus(amount);
      await tx.financialGoal.update({
        where: { id },
        data: {
          currentAmount: { increment: amount },
          status: nextAmount.greaterThanOrEqualTo(goal.targetAmount)
            ? GoalStatus.COMPLETED
            : GoalStatus.ACTIVE,
        },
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
