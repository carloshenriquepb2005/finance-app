import PDFDocument from 'pdfkit';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Bucket, ReportData, Slice } from './report-data.js';

/** Most rows the detailed list prints; the rest is in the CSV export. */
export const MAX_LIST_ROWS = 600;

const C = {
  primary: '#5B5CE2',
  success: '#16A36A',
  danger: '#E5484D',
  warning: '#F5A524',
  text: '#111318',
  body: '#33343A',
  muted: '#71717A',
  border: '#E8E8ED',
  soft: '#F7F8FA',
};
const PALETTE = [
  '#5B5CE2',
  '#E5484D',
  '#16A36A',
  '#F5A524',
  '#0EA5E9',
  '#A855F7',
  '#EC4899',
  '#14B8A6',
  '#F97316',
  '#71717A',
];
const PAGE = { margin: 40, width: 595.28, height: 841.89 };
const INNER = PAGE.width - PAGE.margin * 2;
const BOTTOM = PAGE.height - PAGE.margin - 24;

export type ReportMeta = {
  personName: string;
  from: Date;
  to: Date;
  scopeLabel: string;
  filters: string[];
  issuedAt: Date;
};

const money = (value: Prisma.Decimal) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    value.toNumber(),
  );
const day = (date: Date) =>
  date.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
/** Short axis labels: R$ 950, R$ 1,2 mil, R$ 3,4 mi. */
function compact(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const fmt = (n: number) =>
    n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (abs >= 1_000_000) return `${sign}R$ ${fmt(abs / 1_000_000)} mi`;
  if (abs >= 1_000) return `${sign}R$ ${fmt(abs / 1_000)} mil`;
  return `${sign}R$ ${Math.round(abs)}`;
}
/** Cuts text to the width with "…" (the current font and size apply). */
function fit(doc: PDFKit.PDFDocument, text: string, width: number) {
  if (doc.widthOfString(text) <= width) return text;
  let end = text.length;
  while (end > 0 && doc.widthOfString(`${text.slice(0, end)}…`) > width)
    end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}
const colorOf = (slice: Slice, index: number) =>
  slice.color && /^#[0-9a-f]{6}$/i.test(slice.color)
    ? slice.color
    : (PALETTE[index % PALETTE.length] ?? C.primary);

export function renderReportPdf(
  report: ReportData,
  meta: ReportMeta,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PAGE.margin,
      bufferPages: true,
      info: { Title: 'Relatório financeiro Finora', Author: 'Finora' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = PAGE.margin;
    const ensure = (space: number) => {
      if (doc.y + space > BOTTOM) doc.addPage();
    };
    const heading = (title: string, subtitle?: string) => {
      ensure(60);
      doc.moveDown(1.2);
      doc.font('Helvetica-Bold').fontSize(14).fillColor(C.text);
      doc.text(title, left, doc.y, { width: INNER });
      if (subtitle)
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(C.muted)
          .text(subtitle, { width: INNER });
      doc.moveDown(0.6);
    };
    const cell = (
      text: string,
      x: number,
      y: number,
      width: number,
      options: { align?: 'left' | 'right' | 'center'; color?: string } = {},
    ) =>
      doc.fillColor(options.color ?? C.body).text(fit(doc, text, width), x, y, {
        width,
        align: options.align ?? 'left',
        lineBreak: false,
      });

    // Header
    doc.font('Helvetica-Bold').fontSize(24).fillColor(C.primary);
    doc.text('finora', left, PAGE.margin);
    doc.font('Helvetica-Bold').fontSize(18).fillColor(C.text);
    doc.text('Relatório financeiro');
    doc.font('Helvetica').fontSize(10).fillColor(C.muted);
    doc.text(
      `${day(meta.from)} a ${day(meta.to)} · ${meta.scopeLabel} · ${meta.personName}`,
    );
    doc.text(
      `Emitido em ${meta.issuedAt.toLocaleDateString('pt-BR')} às ${meta.issuedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    );
    if (meta.filters.length)
      doc.text(`Filtros: ${meta.filters.join(' · ')}`, { width: INNER });

    // Summary tiles
    heading('Resumo do período');
    const tiles: { label: string; value: string; color: string }[] = [
      { label: 'Entrou', value: money(report.income), color: C.success },
      { label: 'Gastou', value: money(report.expense), color: C.danger },
      { label: 'Guardou', value: money(report.saved), color: C.primary },
      {
        label: 'Sobrou',
        value: money(report.left),
        color: report.left.isNegative() ? C.danger : C.text,
      },
      {
        label: 'Sobra sobre a renda',
        value:
          report.savingsRate === null
            ? '—'
            : `${report.savingsRate.toLocaleString('pt-BR')}%`,
        color: C.text,
      },
      { label: 'Lançamentos', value: String(report.entries), color: C.text },
      {
        label: 'Gasto médio',
        value: money(report.averageExpense),
        color: C.text,
      },
      {
        label: 'Gastos no cartão',
        value: money(report.cardExpense),
        color: C.text,
      },
    ];
    const gap = 8;
    const tileW = (INNER - gap * 3) / 4;
    const tileH = 50;
    ensure(tileH * 2 + gap + 10);
    const top = doc.y;
    tiles.forEach((tile, index) => {
      const x = left + (index % 4) * (tileW + gap);
      const y = top + Math.floor(index / 4) * (tileH + gap);
      doc.roundedRect(x, y, tileW, tileH, 8).fill(C.soft);
      doc.font('Helvetica').fontSize(8);
      cell(tile.label, x + 10, y + 10, tileW - 20, { color: C.muted });
      doc.font('Helvetica-Bold').fontSize(12);
      cell(tile.value, x + 10, y + 26, tileW - 20, { color: tile.color });
    });
    doc.y = top + tileH * 2 + gap;
    doc.x = left;
    if (report.pending.count) {
      doc.moveDown(0.6).font('Helvetica').fontSize(9).fillColor(C.warning);
      doc.text(
        `${report.pending.count} lançamento(s) "Vou pagar" ainda em aberto: ${money(report.pending.amount)}.`,
        left,
        doc.y,
        { width: INNER },
      );
    }

    // Insights
    if (report.insights.length) {
      heading('Destaques');
      doc.font('Helvetica').fontSize(10).fillColor(C.body);
      for (const insight of report.insights) {
        ensure(18);
        doc.text(`•  ${insight}`, left, doc.y, { width: INNER });
        doc.moveDown(0.3);
      }
    }

    // Cash flow
    heading(
      report.granularity === 'month' ? 'Fluxo mensal' : 'Fluxo semanal',
      'Barras: entradas, gastos e o que foi guardado. Linha: o que sobrou.',
    );
    flowChart(doc, report.buckets);

    // Categories
    if (report.expenseByCategory.length) {
      heading('Gastos por categoria', `Total: ${money(report.expense)}`);
      shareBars(doc, report.expenseByCategory);
    }
    if (report.incomeByCategory.length) {
      heading('Entradas por categoria', `Total: ${money(report.income)}`);
      shareBars(doc, report.incomeByCategory);
    }
    if (report.expenseByPayment.length) {
      heading('Gastos por forma de pagamento');
      shareBars(doc, report.expenseByPayment);
    }
    if (report.expenseByPerson.length > 1) {
      heading('Gastos por pessoa');
      shareBars(doc, report.expenseByPerson);
    }

    // Biggest expenses
    if (report.topExpenses.length) {
      heading('Maiores gastos');
      table(
        doc,
        [
          { title: 'Data', width: 62 },
          { title: 'Descrição', width: 190 },
          { title: 'Categoria', width: 110 },
          { title: 'Conta / cartão', width: 88 },
          { title: 'Valor', width: 65, align: 'right' },
        ],
        report.topExpenses.map((row) => ({
          cells: [
            day(row.transactionDate),
            row.description,
            row.category?.name ?? 'Sem categoria',
            row.creditCard?.name ?? row.account?.name ?? '',
            money(row.amount),
          ],
          color: C.danger,
        })),
      );
    }

    // Every line
    if (report.lines.length) {
      const shown = report.lines.slice(0, MAX_LIST_ROWS);
      heading(
        'Todos os lançamentos',
        report.lines.length > shown.length
          ? `Mostrando os primeiros ${shown.length} de ${report.lines.length}. Exporte em CSV para ver todos.`
          : `${report.lines.length} lançamento(s).`,
      );
      const label = { INCOME: 'Entrada', EXPENSE: 'Gasto', SAVING: 'Guardado' };
      table(
        doc,
        [
          { title: 'Data', width: 58 },
          { title: 'Descrição', width: 150 },
          { title: 'Tipo', width: 52 },
          { title: 'Categoria', width: 90 },
          { title: 'Conta / cartão', width: 82 },
          { title: 'Valor', width: 83, align: 'right' },
        ],
        shown.map(({ row, kind }) => ({
          cells: [
            day(row.transactionDate),
            `${row.description}${row.status === 'PENDING' ? ' (vou pagar)' : ''}`,
            label[kind],
            kind === 'SAVING' ? '—' : (row.category?.name ?? 'Sem categoria'),
            row.creditCard?.name ?? row.account?.name ?? '',
            `${kind === 'INCOME' ? '+' : '-'} ${money(row.amount)}`,
          ],
          color:
            kind === 'INCOME'
              ? C.success
              : kind === 'SAVING'
                ? C.primary
                : C.text,
        })),
      );
    }

    // Page numbers
    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index);
      // Writing under the bottom margin would otherwise start a new page.
      doc.page.margins.bottom = 0;
      doc.font('Helvetica').fontSize(8).fillColor(C.muted);
      doc.text(
        `Finora · Página ${index + 1} de ${range.count}`,
        left,
        PAGE.height - PAGE.margin - 8,
        { width: INNER, align: 'center', lineBreak: false },
      );
    }
    doc.end();
  });
}

function flowChart(doc: PDFKit.PDFDocument, buckets: Bucket[]) {
  const height = 190;
  const axisW = 58;
  const left = PAGE.margin;
  if (doc.y + height + 50 > BOTTOM) doc.addPage();
  const top = doc.y + 6;
  const plotX = left + axisW;
  const plotW = INNER - axisW;
  const series = buckets.flatMap((bucket) => [
    bucket.income.toNumber(),
    bucket.expense.toNumber(),
    bucket.saved.toNumber(),
    bucket.net.toNumber(),
  ]);
  const max = Math.max(1, ...series);
  const min = Math.min(0, ...series);
  const y = (value: number) => top + ((max - value) / (max - min)) * height;

  // Grid and axis labels
  doc.font('Helvetica').fontSize(7);
  for (let step = 0; step <= 4; step += 1) {
    const value = min + ((max - min) * step) / 4;
    const lineY = y(value);
    doc
      .moveTo(plotX, lineY)
      .lineTo(plotX + plotW, lineY)
      .lineWidth(0.5)
      .strokeColor(C.border)
      .stroke();
    doc.fillColor(C.muted).text(compact(value), left, lineY - 4, {
      width: axisW - 6,
      align: 'right',
      lineBreak: false,
    });
  }
  if (min < 0)
    doc
      .moveTo(plotX, y(0))
      .lineTo(plotX + plotW, y(0))
      .lineWidth(0.8)
      .strokeColor(C.muted)
      .stroke();

  const withSaved = buckets.some((bucket) => !bucket.saved.isZero());
  const bars = withSaved ? 3 : 2;
  const groupW = plotW / Math.max(1, buckets.length);
  const barW = Math.max(2, Math.min(18, (groupW * 0.7) / bars));
  const labelEvery = Math.ceil(buckets.length / 12);
  const points: [number, number][] = [];
  buckets.forEach((bucket, index) => {
    const center = plotX + groupW * index + groupW / 2;
    const values: [number, string][] = [
      [bucket.income.toNumber(), C.success],
      [bucket.expense.toNumber(), C.danger],
      ...(withSaved
        ? ([[bucket.saved.toNumber(), C.primary]] as [number, string][])
        : []),
    ];
    values.forEach(([value, color], bar) => {
      const x = center - (bars * barW) / 2 + bar * barW;
      const barTop = y(Math.max(0, value));
      const barHeight = Math.abs(y(0) - y(value));
      if (barHeight > 0.2) doc.rect(x, barTop, barW - 1, barHeight).fill(color);
    });
    points.push([center, y(bucket.net.toNumber())]);
    if (index % labelEvery === 0)
      doc
        .font('Helvetica')
        .fontSize(buckets.length > 8 ? 6 : 7)
        .fillColor(C.muted)
        .text(
          bucket.label,
          center - groupW * labelEvery * 0.5,
          top + height + 5,
          {
            width: groupW * labelEvery,
            align: 'center',
            lineBreak: false,
          },
        );
  });
  // Net line
  if (points.length > 1) {
    const [first, ...rest] = points;
    if (first) doc.moveTo(first[0], first[1]);
    for (const [px, py] of rest) doc.lineTo(px, py);
    doc.lineWidth(1.4).strokeColor(C.text).stroke();
  }
  for (const [px, py] of points) doc.circle(px, py, 2).fill(C.text);

  // Legend
  const legendY = top + height + 20;
  const legend: [string, string][] = [
    ['Entradas', C.success],
    ['Gastos', C.danger],
    ...(withSaved ? ([['Guardado', C.primary]] as [string, string][]) : []),
    ['Sobrou', C.text],
  ];
  let legendX = plotX;
  doc.font('Helvetica').fontSize(8);
  for (const [name, color] of legend) {
    doc.rect(legendX, legendY + 1, 8, 8).fill(color);
    doc.fillColor(C.body).text(name, legendX + 12, legendY, {
      lineBreak: false,
    });
    legendX += 12 + doc.widthOfString(name) + 16;
  }
  doc.x = PAGE.margin;
  doc.y = legendY + 16;
}

/** A 100% stacked strip plus one labelled bar per slice. */
function shareBars(doc: PDFKit.PDFDocument, items: Slice[]) {
  const left = PAGE.margin;
  const nameW = 150;
  const valueW = 120;
  const barX = left + nameW + 8;
  const barMax = INNER - nameW - valueW - 16;
  const rowH = 17;
  if (doc.y + 30 + rowH * Math.min(items.length, 4) > BOTTOM) doc.addPage();

  // Stacked strip
  let stripX = left;
  const stripY = doc.y;
  items.forEach((item, index) => {
    const width = (INNER * item.share) / 100;
    if (width > 0.3)
      doc.rect(stripX, stripY, width, 10).fill(colorOf(item, index));
    stripX += width;
  });
  doc.y = stripY + 20;

  const biggest = Math.max(...items.map((item) => item.share), 1);
  items.forEach((item, index) => {
    if (doc.y + rowH > BOTTOM) doc.addPage();
    const rowY = doc.y;
    const color = colorOf(item, index);
    doc.circle(left + 4, rowY + 5, 4).fill(color);
    doc.font('Helvetica').fontSize(9).fillColor(C.body);
    doc.text(fit(doc, item.name, nameW - 16), left + 14, rowY, {
      width: nameW - 14,
      lineBreak: false,
    });
    doc.roundedRect(barX, rowY + 1, barMax, 9, 3).fill(C.soft);
    const width = (barMax * item.share) / biggest;
    if (width > 0.5) doc.roundedRect(barX, rowY + 1, width, 9, 3).fill(color);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.text);
    doc.text(
      `${money(item.amount)}  ·  ${item.share.toLocaleString('pt-BR')}%`,
      barX + barMax + 8,
      rowY,
      { width: valueW, align: 'right', lineBreak: false },
    );
    doc.y = rowY + rowH;
  });
  doc.x = left;
}

type Column = { title: string; width: number; align?: 'left' | 'right' };

function table(
  doc: PDFKit.PDFDocument,
  columns: Column[],
  rows: { cells: string[]; color?: string }[],
) {
  const left = PAGE.margin;
  const rowH = 16;
  const header = () => {
    const y = doc.y;
    doc.rect(left, y, INNER, rowH).fill(C.soft);
    let x = left + 4;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted);
    for (const column of columns) {
      doc.text(column.title, x, y + 4, {
        width: column.width - 6,
        align: column.align ?? 'left',
        lineBreak: false,
      });
      x += column.width;
    }
    doc.y = y + rowH;
  };
  if (doc.y + rowH * 3 > BOTTOM) doc.addPage();
  header();
  rows.forEach((row) => {
    if (doc.y + rowH > BOTTOM) {
      doc.addPage();
      header();
    }
    const y = doc.y;
    let x = left + 4;
    doc.font('Helvetica').fontSize(8);
    row.cells.forEach((text, index) => {
      const column = columns[index];
      if (!column) return;
      const last = index === row.cells.length - 1;
      doc
        .fillColor(last && row.color ? row.color : C.body)
        .text(fit(doc, text, column.width - 8), x, y + 4, {
          width: column.width - 6,
          align: column.align ?? 'left',
          lineBreak: false,
        });
      x += column.width;
    });
    doc
      .moveTo(left, y + rowH)
      .lineTo(left + INNER, y + rowH)
      .lineWidth(0.5)
      .strokeColor(C.border)
      .stroke();
    doc.y = y + rowH;
  });
  doc.x = left;
}
