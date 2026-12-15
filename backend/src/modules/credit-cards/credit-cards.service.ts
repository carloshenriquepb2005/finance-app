import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  InvoiceStatus,
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../../generated/prisma/enums.js';
import { PlanLimits } from '../../common/constants/plan-limits.js';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  CreateCreditCardDto,
  CreateInstallmentPurchaseDto,
  PayInvoiceDto,
} from './credit-cards.dto.js';
import { addBillingMonths, splitInstallments } from './installment-dates.js';
function clampedDate(year: number, month: number, day: number) {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last)));
}
@Injectable()
export class CreditCardsService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string) {
    return this.prisma.creditCard.findMany({
      where: { userId, active: true },
      include: {
        invoices: {
          where: {
            status: {
              in: [
                InvoiceStatus.OPEN,
                InvoiceStatus.CLOSED,
                InvoiceStatus.OVERDUE,
              ],
            },
          },
          orderBy: { referenceMonth: 'asc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
  async create(userId: string, dto: CreateCreditCardDto) {
    const [profile, count] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { id: userId },
        select: { plan: true },
      }),
      this.prisma.creditCard.count({ where: { userId, active: true } }),
    ]);
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    if (count >= PlanLimits[profile.plan].creditCards)
      throw new BadRequestException('Limite de cartões do plano atingido.');
    return this.prisma.creditCard.create({
      data: { userId, ...dto, limit: new Prisma.Decimal(dto.limit) },
    });
  }
  async addPurchase(
    userId: string,
    cardId: string,
    dto: CreateInstallmentPurchaseDto,
  ) {
    const card = await this.prisma.creditCard.findFirst({
      where: { id: cardId, userId, active: true },
    });
    if (!card) throw new NotFoundException('Cartão não encontrado.');
    const category = await this.prisma.category.findFirst({
      where: {
        id: dto.categoryId,
        type: 'EXPENSE',
        OR: [{ userId }, { userId: null, isDefault: true }],
      },
    });
    if (!category)
      throw new BadRequestException('Categoria de despesa inválida.');
    const totalMinor = BigInt(
      new Prisma.Decimal(dto.totalAmount).times(100).toFixed(0),
    );
    const parts = splitInstallments(totalMinor, dto.installmentCount);
    return this.prisma.$transaction(async (tx) => {
      const installment = await tx.creditCardInstallment.create({
        data: {
          creditCardId: cardId,
          description: dto.description,
          totalAmount: new Prisma.Decimal(dto.totalAmount),
          installmentCount: dto.installmentCount,
          purchaseDate: dto.purchaseDate,
        },
      });
      for (let index = 0; index < parts.length; index += 1) {
        const referenceMonth = addBillingMonths(
          dto.purchaseDate,
          card.closingDay,
          index,
        );
        const closingDate = clampedDate(
          referenceMonth.getUTCFullYear(),
          referenceMonth.getUTCMonth(),
          card.closingDay,
        );
        const dueMonthOffset = card.dueDay <= card.closingDay ? 1 : 0;
        const dueDate = clampedDate(
          referenceMonth.getUTCFullYear(),
          referenceMonth.getUTCMonth() + dueMonthOffset,
          card.dueDay,
        );
        const part = new Prisma.Decimal(parts[index].toString()).dividedBy(100);
        const invoice = await tx.creditCardInvoice.upsert({
          where: {
            creditCardId_referenceMonth: {
              creditCardId: cardId,
              referenceMonth,
            },
          },
          create: {
            creditCardId: cardId,
            referenceMonth,
            closingDate,
            dueDate,
            total: part,
          },
          update: { total: { increment: part } },
        });
        await tx.transaction.create({
          data: {
            userId,
            accountId: null,
            categoryId: dto.categoryId,
            type: TransactionType.EXPENSE,
            amount: part,
            description: `${dto.description} (${index + 1}/${parts.length})`,
            transactionDate: referenceMonth,
            dueDate,
            paidAt: dto.purchaseDate,
            status: TransactionStatus.PAID,
            notes: dto.notes,
            creditCardId: cardId,
            creditCardInvoiceId: invoice.id,
            installmentId: installment.id,
          },
        });
      }
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'INSTALLMENT_PURCHASE_CREATED',
          entityType: 'CreditCardInstallment',
          entityId: installment.id,
        },
      });
      return installment;
    });
  }
  async payInvoice(userId: string, invoiceId: string, dto: PayInvoiceDto) {
    const invoice = await this.prisma.creditCardInvoice.findFirst({
      where: {
        id: invoiceId,
        creditCard: { userId },
        status: {
          in: [InvoiceStatus.OPEN, InvoiceStatus.CLOSED, InvoiceStatus.OVERDUE],
        },
      },
    });
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId, active: true },
    });
    if (!invoice || !account)
      throw new NotFoundException('Fatura ou conta não encontrada.');
    return this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: account.id },
        data: { currentBalance: { decrement: invoice.total } },
      });
      await tx.transaction.create({
        data: {
          userId,
          accountId: account.id,
          type: TransactionType.TRANSFER,
          transferDirection: TransferDirection.DEBIT,
          amount: invoice.total,
          description: 'Pagamento de fatura',
          transactionDate: new Date(),
          paidAt: new Date(),
          status: TransactionStatus.PAID,
        },
      });
      const paid = await tx.creditCardInvoice.update({
        where: { id: invoice.id },
        data: { status: InvoiceStatus.PAID, paidAt: new Date() },
      });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'CREDIT_CARD_INVOICE_PAID',
          entityType: 'CreditCardInvoice',
          entityId: invoice.id,
        },
      });
      return paid;
    });
  }
}
