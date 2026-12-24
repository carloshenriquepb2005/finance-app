import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  AccountType,
  StatementDirection,
  StatementImportStatus,
  StatementLineStatus,
  TransactionStatus,
  TransactionType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AiService } from '../ai/ai.service.js';
import { CreditCardsService } from '../credit-cards/credit-cards.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { TransfersService } from '../transactions/transfers.service.js';
import type {
  ConfirmStatementBatchItemDto,
  ConfirmStatementLineDto,
} from './statement-imports.dto.js';
import { detectFormat, readStatement } from './statement-reader.js';
import {
  findMatches,
  suggestKind,
  withOccurrences,
  type Suggestion,
} from './suggestions.js';

const MAX_LINES = 1000;
const SAVING_TYPES: string[] = [AccountType.SAVINGS, AccountType.INVESTMENT];
const DAY = 86_400_000;

type UploadedFile = { originalname: string; buffer: Buffer };

@Injectable()
export class StatementImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly transactions: TransactionsService,
    private readonly transfers: TransfersService,
    private readonly cards: CreditCardsService,
  ) {}

  async upload(userId: string, accountId: string, file: UploadedFile) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId, active: true },
      select: { id: true },
    });
    if (!account)
      throw new BadRequestException('Conta inválida ou desativada.');
    const format = detectFormat(file.originalname, file.buffer);
    const parsed = await readStatement(format, file.buffer, this.ai);
    if (!parsed.lines.length)
      throw new UnprocessableEntityException(
        'Não encontrei lançamentos neste arquivo.',
      );
    if (parsed.lines.length > MAX_LINES)
      throw new UnprocessableEntityException(
        `O extrato tem lançamentos demais (máximo ${MAX_LINES}). Envie um período menor.`,
      );

    const prepared = withOccurrences(accountId, parsed.lines);
    const known = await this.prisma.statementImportLine.findMany({
      where: {
        userId,
        accountId,
        fingerprint: { in: prepared.map((item) => item.fingerprint) },
      },
      select: { fingerprint: true, importId: true, status: true },
    });
    const knownSet = new Set(known.map((item) => item.fingerprint));
    const fresh = prepared.filter((item) => !knownSet.has(item.fingerprint));
    if (!fresh.length) {
      const pending = known.find(
        (item) => item.status === StatementLineStatus.PENDING,
      );
      return {
        id: pending?.importId ?? null,
        total: prepared.length,
        created: 0,
        alreadyHandled: prepared.length,
      };
    }

    const [categories, rules, linkedRows] = await Promise.all([
      this.prisma.category.findMany({
        where: {
          active: true,
          OR: [{ userId }, { userId: null, isDefault: true }],
        },
        select: { id: true, type: true, name: true },
      }),
      this.prisma.categoryRule.findMany({
        where: { userId },
        select: { keyword: true, categoryId: true },
      }),
      this.prisma.statementImportLine.findMany({
        where: { userId, accountId, transactionId: { not: null } },
        select: { transactionId: true },
      }),
    ]);
    const typeOf = new Map(categories.map((item) => [item.id, item.type]));
    const typedRules = rules
      .filter((rule) => typeOf.has(rule.categoryId))
      .map((rule) => ({
        ...rule,
        type: typeOf.get(rule.categoryId) === 'INCOME' ? 'INCOME' : 'EXPENSE',
      }));

    const dates = fresh.map((item) => Date.parse(item.line.date));
    const linked = new Set(linkedRows.map((row) => row.transactionId));
    const candidates = (
      await this.prisma.transaction.findMany({
        where: {
          userId,
          accountId,
          creditCardId: null,
          type: { in: [TransactionType.INCOME, TransactionType.EXPENSE] },
          status: { not: TransactionStatus.CANCELLED },
          transactionDate: {
            gte: new Date(Math.min(...dates) - 3 * DAY),
            lte: new Date(Math.max(...dates) + 3 * DAY),
          },
        },
        select: {
          id: true,
          type: true,
          amount: true,
          transactionDate: true,
        },
      })
    )
      .filter((item) => !linked.has(item.id))
      .map((item) => ({
        id: item.id,
        type: item.type,
        amount: item.amount.toFixed(4),
        date: item.transactionDate.toISOString().slice(0, 10),
      }));
    const matches = findMatches(
      fresh.map((item, index) => ({ index, line: item.line })),
      candidates,
    );

    const suggestions: {
      kind: Suggestion['kind'] | 'MATCH';
      categoryId: string | null;
    }[] = fresh.map(({ line }, index) =>
      matches.get(index)
        ? { kind: 'MATCH', categoryId: null }
        : suggestKind(line, typedRules),
    );
    // Lines the user's own rules did not categorize are asked to the AI, in bulk.
    const open = suggestions.flatMap((suggestion, index) =>
      (suggestion.kind === 'EXPENSE' || suggestion.kind === 'INCOME') &&
      !suggestion.categoryId
        ? [index]
        : [],
    );
    const guessed = await this.ai.categorizeLines(
      open.map((index) => ({
        description: fresh[index].line.description,
        direction: fresh[index].line.direction,
      })),
      categories,
    );
    guessed.forEach((categoryId, position) => {
      const suggestion = suggestions[open[position]];
      if (suggestion) suggestion.categoryId = categoryId;
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const statement = await tx.statementImport.create({
        data: {
          userId,
          accountId,
          format,
          fileName: file.originalname.slice(0, 200),
          statementBalance: parsed.balance
            ? new Prisma.Decimal(parsed.balance)
            : null,
        },
      });
      await tx.statementImportLine.createMany({
        data: fresh.map(({ line, fingerprint }, index) => {
          const matchId = matches.get(index);
          const suggestion = suggestions[index];
          return {
            importId: statement.id,
            userId,
            accountId,
            position: index,
            date: new Date(`${line.date}T00:00:00.000Z`),
            amount: new Prisma.Decimal(line.amount),
            direction:
              line.direction === 'OUT'
                ? StatementDirection.OUT
                : StatementDirection.IN,
            description: line.description,
            fingerprint,
            suggestedKind: suggestion.kind,
            suggestedCategoryId: suggestion.categoryId,
            matchTransactionId: matchId ?? null,
          };
        }),
      });
      return statement;
    });
    return {
      id: created.id,
      total: prepared.length,
      created: fresh.length,
      alreadyHandled: prepared.length - fresh.length,
    };
  }

  async list(userId: string) {
    const imports = await this.prisma.statementImport.findMany({
      where: { userId, status: StatementImportStatus.IN_PROGRESS },
      include: { account: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const counts = await this.prisma.statementImportLine.groupBy({
      by: ['importId', 'status'],
      where: { userId, importId: { in: imports.map((item) => item.id) } },
      _count: true,
    });
    return imports.map((item) => ({
      ...item,
      counts: this.countsFor(counts, item.id),
    }));
  }

  async get(userId: string, id: string) {
    const statement = await this.prisma.statementImport.findFirst({
      where: { id, userId },
      include: { account: { select: { name: true, currentBalance: true } } },
    });
    if (!statement) throw new NotFoundException('Extrato não encontrado.');
    const lines = await this.prisma.statementImportLine.findMany({
      where: { importId: id, userId },
      orderBy: { position: 'asc' },
    });
    const matchIds = lines.flatMap((line) =>
      line.matchTransactionId ? [line.matchTransactionId] : [],
    );
    const matched = matchIds.length
      ? await this.prisma.transaction.findMany({
          where: { id: { in: matchIds }, userId },
          select: { id: true, description: true, transactionDate: true },
        })
      : [];
    const byId = new Map(matched.map((item) => [item.id, item]));
    const grouped = await this.prisma.statementImportLine.groupBy({
      by: ['importId', 'status'],
      where: { importId: id, userId },
      _count: true,
      orderBy: { importId: 'asc' },
    });
    const counts = this.countsFor(grouped, id);
    return {
      ...statement,
      counts,
      balanceCheck: statement.statementBalance
        ? {
            statementBalance: statement.statementBalance,
            appBalance: statement.account.currentBalance,
          }
        : null,
      lines: lines.map((line) => ({
        ...line,
        matchTransaction: line.matchTransactionId
          ? (byId.get(line.matchTransactionId) ?? null)
          : null,
      })),
    };
  }

  async confirm(
    userId: string,
    importId: string,
    lineId: string,
    dto: ConfirmStatementLineDto,
  ) {
    const result = await this.prisma.$transaction((tx) =>
      this.confirmInTx(tx, userId, importId, lineId, dto),
    );
    await this.learnFrom(userId, [
      { dto, description: result.line.description },
    ]);
    return result;
  }

  /** Approves many lines at once: all of them are saved, or none. */
  async confirmBatch(
    userId: string,
    importId: string,
    items: ConfirmStatementBatchItemDto[],
  ) {
    const ids = new Set(items.map((item) => item.lineId));
    if (ids.size !== items.length)
      throw new BadRequestException('A mesma linha foi enviada duas vezes.');
    const results = await this.prisma.$transaction(
      async (tx) => {
        const done: Awaited<ReturnType<typeof this.confirmInTx>>[] = [];
        for (const [index, { lineId, ...dto }] of items.entries()) {
          try {
            done.push(
              await this.confirmInTx(tx, userId, importId, lineId, dto),
            );
          } catch (error) {
            if (error instanceof BadRequestException)
              throw new BadRequestException(
                `Linha ${index + 1}: ${error.message}`,
              );
            throw error;
          }
        }
        return done;
      },
      { timeout: 30_000 },
    );
    await this.learnFrom(
      userId,
      results.map((result, index) => ({
        dto: items[index],
        description: result.line.description,
      })),
    );
    return {
      confirmed: results.length,
      warnings: results.flatMap((result) =>
        result.warning ? [result.warning] : [],
      ),
    };
  }

  private async learnFrom(
    userId: string,
    entries: { dto: ConfirmStatementLineDto; description: string }[],
  ) {
    for (const { dto, description } of entries)
      if (dto.learnRule && dto.categoryId)
        await this.ai
          .learn(userId, dto.description?.trim() || description, dto.categoryId)
          .catch(() => undefined);
  }

  private async confirmInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    importId: string,
    lineId: string,
    dto: ConfirmStatementLineDto,
  ) {
    let warning: string | undefined;
    const current = await this.claim(
      tx,
      userId,
      importId,
      lineId,
      dto.action === 'MATCH'
        ? StatementLineStatus.MATCHED
        : StatementLineStatus.IMPORTED,
    );
    const amount = current.amount.toFixed(4);
    const description = (dto.description?.trim() || current.description).slice(
      0,
      160,
    );
    let transactionId: string | null = null;
    let transferGroupId: string | null = null;
    switch (dto.action) {
      case 'EXPENSE':
      case 'INCOME': {
        const expected =
          dto.action === 'EXPENSE'
            ? StatementDirection.OUT
            : StatementDirection.IN;
        if (current.direction !== expected)
          throw new BadRequestException(
            dto.action === 'EXPENSE'
              ? 'Este lançamento é uma entrada, não um gasto.'
              : 'Este lançamento é uma saída, não uma entrada.',
          );
        const created = await this.transactions.createInTx(tx, userId, {
          accountId: current.accountId,
          categoryId: dto.categoryId,
          type:
            dto.action === 'EXPENSE'
              ? TransactionType.EXPENSE
              : TransactionType.INCOME,
          amount,
          description,
          transactionDate: current.date,
          status: dto.status ?? TransactionStatus.PAID,
        });
        transactionId = created.id;
        break;
      }
      case 'SAVING':
      case 'TRANSFER': {
        if (!dto.destinationAccountId)
          throw new BadRequestException('Escolha a outra conta.');
        const outgoing = current.direction === StatementDirection.OUT;
        if (dto.action === 'SAVING') {
          if (!outgoing)
            throw new BadRequestException(
              'Guardar dinheiro só vale para saídas. Use "Transferência".',
            );
          const target = await tx.account.findFirst({
            where: { id: dto.destinationAccountId, userId, active: true },
            select: { type: true },
          });
          if (!target || !SAVING_TYPES.includes(target.type))
            throw new BadRequestException(
              'Escolha uma conta de poupança ou investimento.',
            );
        }
        const transfer = await this.transfers.createInTx(tx, userId, {
          sourceAccountId: outgoing
            ? current.accountId
            : dto.destinationAccountId,
          destinationAccountId: outgoing
            ? dto.destinationAccountId
            : current.accountId,
          amount,
          description,
          transactionDate: current.date,
        });
        transferGroupId = transfer.id;
        break;
      }
      case 'INVOICE_PAYMENT': {
        if (current.direction !== StatementDirection.OUT)
          throw new BadRequestException(
            'Pagamento de fatura precisa ser uma saída.',
          );
        if (!dto.invoiceId) throw new BadRequestException('Escolha a fatura.');
        const paid = await this.cards.payInvoiceInTx(
          tx,
          userId,
          dto.invoiceId,
          current.accountId,
          current.date,
        );
        if (!paid.total.equals(current.amount))
          warning =
            'O valor da fatura é diferente do valor no extrato. Confira na planilha.';
        const payment = await tx.transaction.findFirst({
          where: { userId, creditCardInvoiceId: dto.invoiceId },
          select: { id: true },
          orderBy: { createdAt: 'desc' },
        });
        transactionId = payment?.id ?? null;
        break;
      }
      case 'MATCH': {
        const matchId = dto.matchTransactionId ?? current.matchTransactionId;
        if (!matchId)
          throw new BadRequestException('Escolha o lançamento já feito.');
        const existing = await tx.transaction.findFirst({
          where: { id: matchId, userId },
          select: { id: true },
        });
        if (!existing)
          throw new BadRequestException('Lançamento não encontrado.');
        transactionId = existing.id;
        break;
      }
    }
    const line = await tx.statementImportLine.update({
      where: { id: lineId, userId },
      data: { transactionId, transferGroupId },
    });
    await this.finishIfDone(tx, userId, importId);
    return { line, warning };
  }

  async skip(userId: string, importId: string, lineId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.claim(
        tx,
        userId,
        importId,
        lineId,
        StatementLineStatus.SKIPPED,
      );
      await this.finishIfDone(tx, userId, importId);
      return tx.statementImportLine.findFirstOrThrow({
        where: { id: lineId, userId },
      });
    });
  }

  /** Puts a skipped or matched line back in the queue. */
  async undo(userId: string, importId: string, lineId: string) {
    return this.prisma.$transaction(async (tx) => {
      const line = await tx.statementImportLine.findFirst({
        where: { id: lineId, importId, userId },
      });
      if (!line)
        throw new NotFoundException('Lançamento do extrato não encontrado.');
      if (line.status === StatementLineStatus.IMPORTED)
        throw new BadRequestException(
          'Este lançamento já foi salvo. Para desfazer, exclua-o na planilha.',
        );
      if (line.status === StatementLineStatus.PENDING) return line;
      await tx.statementImportLine.updateMany({
        where: { id: lineId, userId },
        data: { status: StatementLineStatus.PENDING, transactionId: null },
      });
      await tx.statementImport.updateMany({
        where: { id: importId, userId, status: StatementImportStatus.DONE },
        data: { status: StatementImportStatus.IN_PROGRESS },
      });
      return tx.statementImportLine.findFirstOrThrow({
        where: { id: lineId, userId },
      });
    });
  }

  /** Stops the import: pending lines are dropped, handled ones stay recorded. */
  async discard(userId: string, importId: string) {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.statementImport.updateMany({
        where: {
          id: importId,
          userId,
          status: StatementImportStatus.IN_PROGRESS,
        },
        data: { status: StatementImportStatus.DISCARDED },
      });
      if (!result.count) throw new NotFoundException('Extrato não encontrado.');
      await tx.statementImportLine.deleteMany({
        where: { importId, userId, status: StatementLineStatus.PENDING },
      });
      return { success: true };
    });
  }

  /** Only one request can move a pending line forward; it is the lock. */
  private async claim(
    tx: Prisma.TransactionClient,
    userId: string,
    importId: string,
    lineId: string,
    status: StatementLineStatus,
  ) {
    const line = await tx.statementImportLine.findFirst({
      where: {
        id: lineId,
        importId,
        userId,
        statementImport: { status: StatementImportStatus.IN_PROGRESS },
      },
    });
    if (!line)
      throw new NotFoundException('Lançamento do extrato não encontrado.');
    const claimed = await tx.statementImportLine.updateMany({
      where: { id: lineId, userId, status: StatementLineStatus.PENDING },
      data: { status },
    });
    if (claimed.count !== 1)
      throw new ConflictException('Este lançamento já foi conferido.');
    return line;
  }

  private async finishIfDone(
    tx: Prisma.TransactionClient,
    userId: string,
    importId: string,
  ) {
    const pending = await tx.statementImportLine.count({
      where: { importId, userId, status: StatementLineStatus.PENDING },
    });
    if (pending === 0)
      await tx.statementImport.updateMany({
        where: { id: importId, userId },
        data: { status: StatementImportStatus.DONE },
      });
  }

  private countsFor(
    rows: { importId: string; status: string; _count: number }[],
    importId: string,
  ) {
    const counts = {
      PENDING: 0,
      IMPORTED: 0,
      MATCHED: 0,
      SKIPPED: 0,
      total: 0,
    };
    for (const row of rows) {
      if (row.importId !== importId) continue;
      counts[row.status as keyof typeof counts] += row._count;
      counts.total += row._count;
    }
    return counts;
  }
}
