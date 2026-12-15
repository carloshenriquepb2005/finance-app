import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CategoryType,
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { PlanLimits } from '../../common/constants/plan-limits.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateBudgetDto, UpdateBudgetDto } from './budgets.dto.js';

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}
  async list(userId: string, month: Date) {
    const start = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1),
    );
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
    );
    const [budgets, spent] = await Promise.all([
      this.prisma.budget.findMany({
        where: { userId, month: start },
        include: { category: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          type: TransactionType.EXPENSE,
          status: TransactionStatus.PAID,
          transactionDate: { gte: start, lt: end },
        },
        _sum: { amount: true },
      }),
    ]);
    const totals = new Map(
      spent.map((item) => [
        item.categoryId,
        item._sum.amount ?? new Prisma.Decimal(0),
      ]),
    );
    return budgets.map((budget) => {
      const amount = totals.get(budget.categoryId) ?? new Prisma.Decimal(0);
      const percentage = budget.limit.isZero()
        ? 0
        : amount
            .dividedBy(budget.limit)
            .times(100)
            .toDecimalPlaces(0)
            .toNumber();
      return {
        ...budget,
        spent: amount,
        percentage,
        state:
          percentage >= 100
            ? 'EXCEEDED'
            : percentage >= 90
              ? 'NEAR_LIMIT'
              : percentage >= budget.alertAt
                ? 'ATTENTION'
                : 'NORMAL',
      };
    });
  }
  async create(userId: string, dto: CreateBudgetDto) {
    const [profile, count, category] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { id: userId },
        select: { plan: true },
      }),
      this.prisma.budget.count({ where: { userId, month: dto.month } }),
      this.prisma.category.findFirst({
        where: {
          id: dto.categoryId,
          type: CategoryType.EXPENSE,
          OR: [{ userId }, { userId: null, isDefault: true }],
        },
      }),
    ]);
    if (!profile || !category)
      throw new BadRequestException('Perfil ou categoria de despesa inválida.');
    if (count >= PlanLimits[profile.plan].budgets)
      throw new BadRequestException('Limite de orçamentos do plano atingido.');
    const month = new Date(
      Date.UTC(dto.month.getUTCFullYear(), dto.month.getUTCMonth(), 1),
    );
    return this.prisma.budget.create({
      data: {
        userId,
        categoryId: dto.categoryId,
        month,
        limit: new Prisma.Decimal(dto.limit),
        alertAt: dto.alertAt,
      },
    });
  }
  async update(userId: string, id: string, dto: UpdateBudgetDto) {
    const item = await this.prisma.budget.findFirst({ where: { id, userId } });
    if (!item) throw new NotFoundException('Orçamento não encontrado.');
    return this.prisma.budget.update({
      where: { id },
      data: {
        ...dto,
        limit: dto.limit ? new Prisma.Decimal(dto.limit) : undefined,
      },
    });
  }
  async remove(userId: string, id: string) {
    const result = await this.prisma.budget.deleteMany({
      where: { id, userId },
    });
    if (!result.count) throw new NotFoundException('Orçamento não encontrado.');
    return { success: true };
  }
}
