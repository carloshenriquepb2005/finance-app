import {
  ConflictException,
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
import {
  cardAccessWhere,
  readAccess,
  resourceOwner,
  type ViewScope,
} from '../../common/access/access.js';
import { brazilianDay } from '../../common/validation/calendar-date.js';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  CreateCreditCardDto,
  CreateInstallmentPurchaseDto,
  PayInvoiceDto,
  UpdateCreditCardDto,
  UpdateInstallmentPurchaseDto,
} from './credit-cards.dto.js';
import { addBillingMonths, splitInstallments } from './installment-dates.js';
const UNPAID_STATUSES = [
  InvoiceStatus.OPEN,
  InvoiceStatus.CLOSED,
  InvoiceStatus.OVERDUE,
];
function clampedDate(year: number, month: number, day: number) {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last)));
}
@Injectable()
export class CreditCardsService {
  constructor(private readonly prisma: PrismaService) {}
  async list(userId: string, view: ViewScope = 'mine') {
    const access = await readAccess(this.prisma, userId, view);
    return this.prisma.creditCard.findMany({
      where: { AND: [cardAccessWhere(access)], active: true },
      include: {
        user: { select: { id: true, name: true } },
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
  async get(userId: string, id: string) {
    const access = await readAccess(this.prisma, userId);
    const card = await this.prisma.creditCard.findFirst({
      where: { id, AND: [cardAccessWhere(access)], active: true },
      include: {
        user: { select: { id: true, name: true } },
        invoices: { orderBy: { referenceMonth: 'asc' } },
        installments: { orderBy: { purchaseDate: 'desc' }, take: 50 },
      },
    });
    if (!card) throw new NotFoundException('Cartão não encontrado.');
    return card;
  }
  async create(userId: string, dto: CreateCreditCardDto) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    return this.prisma.creditCard.create({
      data: { userId, ...dto, limit: new Prisma.Decimal(dto.limit) },
    });
  }
  /** Owner only. Invoices that already exist keep their dates. */
  async update(userId: string, id: string, dto: UpdateCreditCardDto) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.creditCard.updateMany({
        where: { id, userId, active: true },
        data: {
          ...dto,
          limit: dto.limit ? new Prisma.Decimal(dto.limit) : undefined,
        },
      });
      if (changed.count !== 1)
        throw new NotFoundException('Cartão não encontrado.');
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'CREDIT_CARD_UPDATED',
          entityType: 'CreditCard',
          entityId: id,
        },
      });
      return tx.creditCard.findFirstOrThrow({ where: { id, userId } });
    });
  }
  async addPurchase(
    userId: string,
    cardId: string,
    dto: CreateInstallmentPurchaseDto,
  ) {
    return this.prisma.$transaction((tx) =>
      this.addPurchaseInTx(tx, userId, cardId, dto),
    );
  }

  /** Same as addPurchase but joins the caller's database transaction. */
  async addPurchaseInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    cardId: string,
    dto: CreateInstallmentPurchaseDto,
  ) {
    // Own card, or one shared with the caller: the purchase goes on the
    // owner's invoice and records who bought it.
    const ownerId = await resourceOwner(tx, userId, { creditCardId: cardId });
    const card = ownerId
      ? await tx.creditCard.findFirst({
          where: { id: cardId, userId: ownerId, active: true },
        })
      : null;
    if (!ownerId || !card)
      throw new NotFoundException('Cartão não encontrado.');
    const createdById = ownerId === userId ? null : userId;
    await this.assertExpenseCategory(tx, [userId], dto.categoryId);
    const installment = await tx.creditCardInstallment.create({
      data: {
        creditCardId: cardId,
        createdById,
        description: dto.description,
        totalAmount: new Prisma.Decimal(dto.totalAmount),
        installmentCount: dto.installmentCount,
        purchaseDate: dto.purchaseDate,
      },
    });
    await this.createInstallmentRows(
      tx,
      ownerId,
      createdById,
      card,
      installment.id,
      dto,
    );
    await tx.auditEvent.create({
      data: {
        userId,
        event: 'INSTALLMENT_PURCHASE_CREATED',
        entityType: 'CreditCardInstallment',
        entityId: installment.id,
      },
    });
    return installment;
  }

  async updatePurchase(
    userId: string,
    installmentId: string,
    dto: UpdateInstallmentPurchaseDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const { installment, card, first, ownerId } =
        await this.loadEditablePurchase(tx, userId, installmentId);
      const merged: CreateInstallmentPurchaseDto = {
        categoryId: dto.categoryId ?? first?.categoryId ?? '',
        description: dto.description ?? installment.description,
        totalAmount: dto.totalAmount ?? installment.totalAmount.toFixed(2),
        installmentCount: dto.installmentCount ?? installment.installmentCount,
        purchaseDate: dto.purchaseDate ?? installment.purchaseDate,
        notes: dto.notes ?? first?.notes ?? undefined,
      };
      if (!merged.categoryId)
        throw new BadRequestException('Escolha uma categoria de despesa.');
      await this.assertExpenseCategory(
        tx,
        [userId, ...(installment.createdById ? [installment.createdById] : [])],
        merged.categoryId,
      );
      await this.revertInstallmentRows(tx, ownerId, installmentId);
      await tx.creditCardInstallment.updateMany({
        where: { id: installmentId, creditCard: { userId: ownerId } },
        data: {
          description: merged.description,
          totalAmount: new Prisma.Decimal(merged.totalAmount),
          installmentCount: merged.installmentCount,
          purchaseDate: merged.purchaseDate,
        },
      });
      await this.createInstallmentRows(
        tx,
        ownerId,
        installment.createdById,
        card,
        installmentId,
        merged,
      );
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'INSTALLMENT_PURCHASE_UPDATED',
          entityType: 'CreditCardInstallment',
          entityId: installmentId,
        },
      });
      return tx.creditCardInstallment.findFirstOrThrow({
        where: { id: installmentId, creditCard: { userId: ownerId } },
      });
    });
  }

  async removePurchase(userId: string, installmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { ownerId } = await this.loadEditablePurchase(
        tx,
        userId,
        installmentId,
      );
      await this.revertInstallmentRows(tx, ownerId, installmentId);
      const deleted = await tx.creditCardInstallment.deleteMany({
        where: { id: installmentId, creditCard: { userId: ownerId } },
      });
      if (deleted.count !== 1)
        throw new ConflictException('Esta compra já foi excluída.');
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'INSTALLMENT_PURCHASE_DELETED',
          entityType: 'CreditCardInstallment',
          entityId: installmentId,
        },
      });
      return { success: true };
    });
  }

  async payInvoice(userId: string, invoiceId: string, dto: PayInvoiceDto) {
    return this.prisma.$transaction((tx) =>
      this.payInvoiceInTx(tx, userId, invoiceId, dto.accountId),
    );
  }

  /** Same as payInvoice but joins the caller's database transaction. */
  async payInvoiceInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    invoiceId: string,
    accountId: string,
    paidOn: Date = brazilianDay(),
  ) {
    {
      const invoice = await tx.creditCardInvoice.findFirst({
        where: {
          id: invoiceId,
          creditCard: { userId },
          status: { in: UNPAID_STATUSES },
        },
      });
      const account = await tx.account.findFirst({
        where: { id: accountId, userId, active: true },
      });
      if (!invoice || !account)
        throw new NotFoundException('Fatura ou conta não encontrada.');
      // The conditional update is the lock: only one concurrent request can
      // move the invoice to PAID, and only that one debits the account.
      const claimed = await tx.creditCardInvoice.updateMany({
        where: {
          id: invoice.id,
          creditCard: { userId },
          status: { in: UNPAID_STATUSES },
        },
        data: { status: InvoiceStatus.PAID, paidAt: new Date() },
      });
      if (claimed.count !== 1)
        throw new ConflictException('Esta fatura já foi paga.');
      const paid = await tx.creditCardInvoice.findFirstOrThrow({
        where: { id: invoice.id, creditCard: { userId } },
      });
      await tx.account.updateMany({
        where: { id: account.id, userId },
        data: { currentBalance: { decrement: paid.total } },
      });
      await tx.transaction.create({
        data: {
          userId,
          accountId: account.id,
          type: TransactionType.TRANSFER,
          transferDirection: TransferDirection.DEBIT,
          amount: paid.total,
          description: 'Pagamento de fatura',
          transactionDate: paidOn,
          paidAt: new Date(),
          status: TransactionStatus.PAID,
          creditCardInvoiceId: invoice.id,
        },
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
    }
  }

  /** Undoes payInvoice: reopens the invoice and gives the money back. */
  async undoInvoicePayment(userId: string, invoiceId: string) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.transaction.findFirst({
        where: {
          userId,
          creditCardInvoiceId: invoiceId,
          type: TransactionType.TRANSFER,
          creditCardId: null,
        },
      });
      if (!payment?.accountId)
        throw new NotFoundException('Pagamento da fatura não encontrado.');
      const claimed = await tx.creditCardInvoice.updateMany({
        where: {
          id: invoiceId,
          creditCard: { userId },
          status: InvoiceStatus.PAID,
        },
        data: { status: InvoiceStatus.OPEN, paidAt: null },
      });
      if (claimed.count !== 1)
        throw new ConflictException('Esta fatura não está paga.');
      const deleted = await tx.transaction.deleteMany({
        where: { id: payment.id, userId },
      });
      if (deleted.count !== 1)
        throw new ConflictException('Este pagamento já foi desfeito.');
      await tx.account.updateMany({
        where: { id: payment.accountId, userId },
        data: { currentBalance: { increment: payment.amount } },
      });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'CREDIT_CARD_INVOICE_PAYMENT_UNDONE',
          entityType: 'CreditCardInvoice',
          entityId: invoiceId,
        },
      });
      return { success: true };
    });
  }

  /** A default category or one of `userIds` (the caller, and the buyer). */
  private async assertExpenseCategory(
    tx: Prisma.TransactionClient,
    userIds: string[],
    categoryId: string,
  ) {
    const category = await tx.category.findFirst({
      where: {
        id: categoryId,
        type: 'EXPENSE',
        active: true,
        OR: [{ userId: { in: userIds } }, { userId: null, isDefault: true }],
      },
      select: { id: true },
    });
    if (!category)
      throw new BadRequestException('Categoria de despesa inválida.');
  }

  /**
   * Loads a purchase the caller may change (the card owner, or the family
   * member who bought it on a card still shared with them) and refuses it
   * once any invoice is paid.
   */
  private async loadEditablePurchase(
    tx: Prisma.TransactionClient,
    userId: string,
    installmentId: string,
  ) {
    const installment = await tx.creditCardInstallment.findFirst({
      where: {
        id: installmentId,
        OR: [{ creditCard: { userId } }, { createdById: userId }],
      },
      include: { creditCard: true },
    });
    if (!installment) throw new NotFoundException('Compra não encontrada.');
    const ownerId = installment.creditCard.userId;
    if (
      ownerId !== userId &&
      (await resourceOwner(tx, userId, {
        creditCardId: installment.creditCardId,
      })) !== ownerId
    )
      throw new NotFoundException('Compra não encontrada.');
    const rows = await tx.transaction.findMany({
      where: { installmentId, userId: ownerId },
      include: { creditCardInvoice: { select: { status: true } } },
      orderBy: { transactionDate: 'asc' },
    });
    if (rows.some((row) => row.creditCardInvoice?.status === 'PAID'))
      throw new ConflictException(
        'Esta compra tem parcelas em fatura já paga e não pode ser alterada.',
      );
    return {
      installment,
      card: installment.creditCard,
      first: rows[0],
      ownerId,
    };
  }

  /** Takes every installment of a purchase out of its invoices. */
  private async revertInstallmentRows(
    tx: Prisma.TransactionClient,
    userId: string,
    installmentId: string,
  ) {
    const rows = await tx.transaction.findMany({
      where: { installmentId, userId },
      select: { id: true, amount: true, creditCardInvoiceId: true },
    });
    for (const row of rows) {
      if (!row.creditCardInvoiceId) continue;
      await tx.creditCardInvoice.updateMany({
        where: { id: row.creditCardInvoiceId, creditCard: { userId } },
        data: { total: { decrement: row.amount } },
      });
    }
    await tx.transaction.deleteMany({ where: { installmentId, userId } });
  }

  /**
   * Creates one transaction per installment and adds it to the invoice of its
   * billing month. Invoices that are already paid are skipped: the charge
   * moves to the next invoice that is still open.
   */
  private async createInstallmentRows(
    tx: Prisma.TransactionClient,
    userId: string,
    createdById: string | null,
    card: { id: string; closingDay: number; dueDay: number },
    installmentId: string,
    dto: CreateInstallmentPurchaseDto,
  ) {
    const totalMinor = BigInt(
      new Prisma.Decimal(dto.totalAmount).times(100).toFixed(0),
    );
    const parts = splitInstallments(totalMinor, dto.installmentCount);
    let shift = 0;
    for (let index = 0; index < parts.length; index += 1) {
      let referenceMonth = addBillingMonths(
        dto.purchaseDate,
        card.closingDay,
        index + shift,
      );
      for (let guard = 0; guard < 120; guard += 1) {
        const existing = await tx.creditCardInvoice.findUnique({
          where: {
            creditCardId_referenceMonth: {
              creditCardId: card.id,
              referenceMonth,
            },
          },
          select: { status: true },
        });
        if (existing?.status !== InvoiceStatus.PAID) break;
        shift += 1;
        referenceMonth = addBillingMonths(
          dto.purchaseDate,
          card.closingDay,
          index + shift,
        );
      }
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
            creditCardId: card.id,
            referenceMonth,
          },
        },
        create: {
          creditCardId: card.id,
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
          createdById,
          accountId: null,
          categoryId: dto.categoryId,
          type: TransactionType.EXPENSE,
          amount: part,
          description:
            parts.length > 1
              ? `${dto.description} (${index + 1}/${parts.length})`
              : dto.description,
          transactionDate: referenceMonth,
          dueDate,
          paidAt: dto.purchaseDate,
          status: TransactionStatus.PAID,
          notes: dto.notes,
          creditCardId: card.id,
          creditCardInvoiceId: invoice.id,
          installmentId,
        },
      });
    }
  }
}
