import { ForbiddenException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { Plan } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}
@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}
  private async requirePremium(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { plan: true, name: true },
    });
    if (!profile || profile.plan !== Plan.PREMIUM)
      throw new ForbiddenException('Este recurso faz parte do Finora Premium.');
    return profile;
  }
  async csv(userId: string) {
    await this.requirePremium(userId);
    const rows = await this.prisma.transaction.findMany({
      where: { userId },
      include: {
        account: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: { transactionDate: 'desc' },
    });
    const header = [
      'Data',
      'Descrição',
      'Tipo',
      'Valor',
      'Status',
      'Conta',
      'Categoria',
    ]
      .map(csvCell)
      .join(',');
    const body = rows.map((item) =>
      [
        item.transactionDate.toISOString().slice(0, 10),
        item.description,
        item.type,
        item.amount.toFixed(2),
        item.status,
        item.account?.name ?? '',
        item.category?.name ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
    return `\uFEFF${[header, ...body].join('\r\n')}`;
  }
  async pdf(userId: string) {
    const profile = await this.requirePremium(userId);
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
