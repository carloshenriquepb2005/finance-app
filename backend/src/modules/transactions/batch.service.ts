import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { AccountType, TransactionType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import { CreditCardsService } from '../credit-cards/credit-cards.service.js';
import type { BatchItemDto, BatchRequestDto } from './dto/batch.dto.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersService } from './transfers.service.js';

export type BatchResult = { index: number; kind: string; id: string };

const SAVING_ACCOUNT_TYPES: string[] = [
  AccountType.SAVINGS,
  AccountType.INVESTMENT,
];

@Injectable()
export class BatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly transfers: TransfersService,
    private readonly cards: CreditCardsService,
  ) {}

  /** Saves every item in one database transaction: all of them, or none. */
  async create(userId: string, dto: BatchRequestDto) {
    const results = await this.prisma.$transaction(
      async (tx) => {
        const out: BatchResult[] = [];
        for (const [index, item] of dto.items.entries()) {
          try {
            out.push({
              index,
              kind: item.kind,
              id: await this.saveItem(tx, userId, item),
            });
          } catch (error) {
            throw this.withLine(error, index);
          }
        }
        return out;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    return { created: results.length, results };
  }

  private async saveItem(
    tx: Prisma.TransactionClient,
    userId: string,
    item: BatchItemDto,
  ): Promise<string> {
    switch (item.kind) {
      case 'EXPENSE':
      case 'INCOME': {
        const created = await this.transactions.createInTx(tx, userId, {
          accountId: item.accountId,
          categoryId: item.categoryId,
          type:
            item.kind === 'INCOME'
              ? TransactionType.INCOME
              : TransactionType.EXPENSE,
          amount: item.amount,
          description: item.description,
          transactionDate: item.transactionDate,
          status: item.status,
        });
        return created.id;
      }
      case 'CARD_PURCHASE': {
        const installment = await this.cards.addPurchaseInTx(
          tx,
          userId,
          item.creditCardId,
          {
            categoryId: item.categoryId,
            description: item.description,
            totalAmount: item.totalAmount,
            installmentCount: item.installmentCount ?? 1,
            purchaseDate: item.purchaseDate,
          },
        );
        return installment.id;
      }
      case 'SAVING': {
        const destination = await tx.account.findFirst({
          where: { id: item.destinationAccountId, userId, active: true },
          select: { type: true },
        });
        if (!destination || !SAVING_ACCOUNT_TYPES.includes(destination.type))
          throw new BadRequestException(
            'Escolha uma conta de poupança ou investimento para guardar.',
          );
        const transfer = await this.transfers.createInTx(tx, userId, {
          sourceAccountId: item.sourceAccountId,
          destinationAccountId: item.destinationAccountId,
          amount: item.amount,
          description: item.description ?? 'Guardado',
          transactionDate: item.transactionDate,
        });
        return transfer.id;
      }
    }
  }

  /** Tells the user which line failed without echoing any of its content. */
  private withLine(error: unknown, index: number) {
    if (!(error instanceof HttpException)) return error;
    const raw = error.getResponse();
    const text =
      typeof raw === 'object' && raw && 'message' in raw
        ? [(raw as { message: string | string[] }).message].flat().join(' ')
        : error.message;
    return new HttpException(
      { message: `Linha ${index + 1}: ${text}`, itemIndex: index },
      error.getStatus(),
    );
  }
}
