import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { Prisma } from '../../generated/prisma/client.js';
import { TransactionType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  accountAccessWhere,
  cardAccessWhere,
  readAccess,
  transactionAccessWhere,
  type ReadAccess,
  type ViewScope,
} from '../../common/access/access.js';
import type { ExportQueryDto } from './dto/export-query.dto.js';
import { buildReport } from './report-data.js';
import { renderReportPdf } from './report-pdf.js';

const DAY = 86_400_000;
/** Longest period one export may cover. */
export const MAX_EXPORT_DAYS = 731;
/** Most rows one export reads; more than that asks for a shorter period. */
export const MAX_EXPORT_ROWS = 10_000;
const TYPE_LABEL: Record<string, string> = {
  INCOME: 'Entrada',
  EXPENSE: 'Gasto',
  TRANSFER: 'Transferência',
  OPENING_BALANCE: 'Saldo inicial',
};
const STATUS_LABEL: Record<string, string> = {
  PAID: 'Pago',
  PENDING: 'Vou pagar',
  CANCELLED: 'Cancelado',
};

/** Filters of an export, always inside what the caller may read. */
export function exportWhere(
  access: ReadAccess,
  query: Partial<ExportQueryDto>,
  period?: { from: Date; to: Date },
): Prisma.TransactionWhereInput {
  const from = period?.from ?? query.from;
  const to = period?.to ?? query.to;
  return {
    AND: [transactionAccessWhere(access)],
    transactionDate: from || to ? { gte: from, lte: to } : undefined,
    type: query.type
      ? query.type
      : {
          in: [
            TransactionType.INCOME,
            TransactionType.EXPENSE,
            TransactionType.TRANSFER,
          ],
        },
    status: query.status,
    accountId: query.accountId,
    creditCardId: query.creditCardId,
    categoryId: query.categoryId,
  };
}

function checkPeriod(from?: Date, to?: Date) {
  if (!from || !to) return;
  if (to.getTime() < from.getTime())
    throw new BadRequestException('A data final vem antes da inicial.');
  if ((to.getTime() - from.getTime()) / DAY + 1 > MAX_EXPORT_DAYS)
    throw new BadRequestException('Escolha um período de até 2 anos.');
}
function csvCell(value: string) {
  // Names and descriptions may come from other members: block spreadsheet formulas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}
  private async requireProfile(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    return profile;
  }
  async csv(userId: string, query: Partial<ExportQueryDto> = {}) {
    await this.requireProfile(userId);
    checkPeriod(query.from, query.to);
    const access = await readAccess(this.prisma, userId, query.scope ?? 'mine');
    const rows = await this.prisma.transaction.findMany({
      // The CSV keeps every kind of line (transfers too) unless one is chosen.
      where: { ...exportWhere(access, query), type: query.type },
      include: {
        user: { select: { name: true } },
        account: { select: { name: true } },
        creditCard: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
    });
    const header = [
      'Data',
      'Pessoa',
      'Descrição',
      'Tipo',
      'Valor',
      'Status',
      'Conta',
      'Cartão',
      'Categoria',
    ]
      .map(csvCell)
      .join(',');
    const body = rows.map((item) =>
      [
        item.transactionDate.toISOString().slice(0, 10),
        item.user.name,
        item.description,
        TYPE_LABEL[item.type] ?? item.type,
        item.amount.toFixed(2),
        STATUS_LABEL[item.status] ?? item.status,
        item.account?.name ?? '',
        item.creditCard?.name ?? '',
        item.category?.name ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
    return `\uFEFF${[header, ...body].join('\r\n')}`;
  }
  /**
   * The full report: summary, cash flow, categories, payment methods, the
   * biggest expenses and every line of the period, with charts.
   */
  async report(userId: string, query: ExportQueryDto) {
    const profile = await this.requireProfile(userId);
    checkPeriod(query.from, query.to);
    const view: ViewScope = query.scope ?? 'mine';
    const access = await readAccess(this.prisma, userId, view);
    const rows = await this.prisma.transaction.findMany({
      where: exportWhere(access, query),
      select: {
        id: true,
        type: true,
        amount: true,
        description: true,
        transactionDate: true,
        status: true,
        transferGroupId: true,
        transferDirection: true,
        account: { select: { name: true, type: true } },
        creditCard: { select: { name: true } },
        category: { select: { name: true, color: true } },
        user: { select: { name: true } },
      },
      orderBy: [{ transactionDate: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
    });
    if (rows.length > MAX_EXPORT_ROWS)
      throw new BadRequestException(
        'Há lançamentos demais nesse período. Escolha um período menor.',
      );
    const length = query.to.getTime() - query.from.getTime() + DAY;
    const before = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: {
        ...exportWhere(access, query, {
          from: new Date(query.from.getTime() - length),
          to: new Date(query.from.getTime() - DAY),
        }),
        type: query.type ?? {
          in: [TransactionType.INCOME, TransactionType.EXPENSE],
        },
      },
      _sum: { amount: true },
    });
    const total = (type: string) =>
      before.find((item) => item.type === type)?._sum.amount ??
      new Prisma.Decimal(0);
    const report = buildReport(
      rows,
      { from: query.from, to: query.to },
      { income: total('INCOME'), expense: total('EXPENSE') },
    );
    return renderReportPdf(report, {
      personName: profile.name,
      from: query.from,
      to: query.to,
      scopeLabel:
        view === 'family' ? 'Família (compartilhados)' : 'Meus lançamentos',
      filters: await this.filterLabels(access, userId, query),
      issuedAt: new Date(),
    });
  }

  /** Names of the chosen filters, read only where the caller has access. */
  private async filterLabels(
    access: ReadAccess,
    userId: string,
    query: ExportQueryDto,
  ) {
    const labels: string[] = [];
    if (query.type)
      labels.push(query.type === 'INCOME' ? 'Só entradas' : 'Só gastos');
    if (query.status)
      labels.push(query.status === 'PAID' ? 'Só pagos' : 'Só "Vou pagar"');
    if (query.accountId) {
      const account = await this.prisma.account.findFirst({
        where: { id: query.accountId, AND: [accountAccessWhere(access)] },
        select: { name: true },
      });
      if (account) labels.push(`Conta: ${account.name}`);
    }
    if (query.creditCardId) {
      const card = await this.prisma.creditCard.findFirst({
        where: { id: query.creditCardId, AND: [cardAccessWhere(access)] },
        select: { name: true },
      });
      if (card) labels.push(`Cartão: ${card.name}`);
    }
    if (query.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: {
          id: query.categoryId,
          OR: [{ userId }, { userId: null }],
        },
        select: { name: true },
      });
      if (category) labels.push(`Categoria: ${category.name}`);
    }
    return labels;
  }

  async pdf(userId: string) {
    const profile = await this.requireProfile(userId);
    const accounts = await this.prisma.account.findMany({
      where: { userId, active: true },
    });
    const recent = await this.prisma.transaction.findMany({
      where: { userId },
      orderBy: { transactionDate: 'desc' },
      take: 30,
    });
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 48,
        info: { Title: 'Relatório financeiro Finora', Author: 'Finora' },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fillColor('#5B5CE2').fontSize(26).text('finora');
      doc
        .moveDown(0.3)
        .fillColor('#111318')
        .fontSize(18)
        .text('Relatório financeiro');
      doc
        .fillColor('#71717A')
        .fontSize(10)
        .text(
          `${profile.name} · emitido em ${new Date().toLocaleDateString('pt-BR')}`,
        );
      doc.moveDown(1.5).fillColor('#111318').fontSize(13).text('Contas');
      for (const account of accounts)
        doc
          .fontSize(10)
          .fillColor('#33343A')
          .text(
            `${account.name}: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: account.currency }).format(account.currentBalance.toNumber())}`,
          );
      doc
        .moveDown(1.5)
        .fontSize(13)
        .fillColor('#111318')
        .text('Movimentações recentes');
      doc.moveDown(0.5);
      for (const item of recent) {
        const sign =
          item.type === 'INCOME' ? '+' : item.type === 'EXPENSE' ? '-' : '';
        doc
          .fontSize(9)
          .fillColor('#33343A')
          .text(
            `${item.transactionDate.toLocaleDateString('pt-BR')}   ${item.description}`,
            { continued: true },
          )
          .fillColor(item.type === 'INCOME' ? '#16A36A' : '#111318')
          .text(`   ${sign} R$ ${item.amount.toFixed(2)}`, { align: 'right' });
        doc
          .moveTo(48, doc.y + 3)
          .lineTo(547, doc.y + 3)
          .strokeColor('#E8E8ED')
          .stroke();
        doc.moveDown(0.6);
      }
      doc.end();
    });
  }
}
