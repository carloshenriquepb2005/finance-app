import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { ExportsService, exportWhere } from './exports.service.js';
import { buildReport, type ReportRow } from './report-data.js';
import { renderReportPdf } from './report-pdf.js';

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
let seq = 0;
const row = (over: Partial<ReportRow>): ReportRow => ({
  id: `r${(seq += 1)}`,
  type: 'EXPENSE',
  amount: new Prisma.Decimal(10),
  description: 'Linha',
  transactionDate: d('2026-12-05'),
  status: 'PAID',
  transferGroupId: null,
  transferDirection: null,
  account: { name: 'Itaú', type: 'CHECKING' },
  creditCard: null,
  category: { name: 'Mercado', color: '#16A36A' },
  user: { name: 'Ana' },
  ...over,
});

describe('report data', () => {
  const december = { from: d('2026-12-01'), to: d('2026-12-31') };

  it('adds up incomes, expenses, savings and what is left with decimals', () => {
    const rows = [
      row({
        type: 'INCOME',
        amount: new Prisma.Decimal('5000.10'),
        category: { name: 'Salário', color: '#16A36A' },
      }),
      row({ amount: new Prisma.Decimal('1200.05') }),
      row({
        amount: new Prisma.Decimal('300.00'),
        creditCard: { name: 'Inter' },
        account: null,
        status: 'PENDING',
      }),
      // Savings: checking -> savings account, both halves of one transfer.
      row({
        type: 'TRANSFER',
        transferGroupId: 'g',
        transferDirection: 'DEBIT',
        amount: new Prisma.Decimal(500),
      }),
      row({
        type: 'TRANSFER',
        transferGroupId: 'g',
        transferDirection: 'CREDIT',
        amount: new Prisma.Decimal(500),
        account: { name: 'Poupança', type: 'SAVINGS' },
      }),
      // Between two normal accounts: not savings.
      row({
        type: 'TRANSFER',
        transferGroupId: 'h',
        transferDirection: 'DEBIT',
      }),
      row({
        type: 'TRANSFER',
        transferGroupId: 'h',
        transferDirection: 'CREDIT',
        account: { name: 'Nubank', type: 'CHECKING' },
      }),
    ];
    const report = buildReport(rows, december, {
      income: new Prisma.Decimal(5000),
      expense: new Prisma.Decimal(1000),
    });
    expect(report.income.toString()).toBe('5000.1');
    expect(report.expense.toString()).toBe('1500.05');
    expect(report.saved.toString()).toBe('500');
    expect(report.left.toString()).toBe('3000.05');
    expect(report.cardExpense.toString()).toBe('300');
    expect(report.pending).toEqual({
      count: 1,
      amount: new Prisma.Decimal(300),
    });
    expect(report.entries).toBe(4);
    expect(report.lines.map((line) => line.kind).sort()).toEqual([
      'EXPENSE',
      'EXPENSE',
      'INCOME',
      'SAVING',
    ]);
    expect(report.expenseByPayment.map((slice) => slice.name)).toEqual([
      'Itaú',
      'Cartão Inter',
    ]);
    expect(report.insights.join(' ')).toContain('subiram 50%');
  });

  it('summarises short periods by week and long ones by month, quiet ones included', () => {
    const weekly = buildReport(
      [row({ transactionDate: d('2026-12-09') })],
      december,
    );
    expect(weekly.granularity).toBe('week');
    expect(weekly.buckets).toHaveLength(5);
    expect(weekly.buckets[1]?.expense.toString()).toBe('10');

    const monthly = buildReport([row({ transactionDate: d('2026-03-15') })], {
      from: d('2026-01-01'),
      to: d('2026-06-30'),
    });
    expect(monthly.granularity).toBe('month');
    expect(monthly.buckets.map((bucket) => bucket.label)).toEqual([
      'jan/26',
      'fev/26',
      'mar/26',
      'abr/26',
      'mai/26',
      'jun/26',
    ]);
    expect(monthly.buckets[2]?.net.toString()).toBe('-10');
  });

  it('keeps the biggest categories and groups the rest as "Outras"', () => {
    const rows = Array.from({ length: 11 }, (_, index) =>
      row({
        amount: new Prisma.Decimal(100 - index),
        category: { name: `C${index}`, color: '#000000' },
      }),
    );
    const report = buildReport(rows, december);
    expect(report.expenseByCategory).toHaveLength(9);
    expect(report.expenseByCategory[0]?.name).toBe('C0');
    expect(report.expenseByCategory.at(-1)?.name).toBe('Outras');
    const shares = report.expenseByCategory.reduce(
      (total, slice) => total + slice.share,
      0,
    );
    expect(Math.round(shares)).toBe(100);
  });

  it('renders a real PDF, even for an empty period', async () => {
    const meta = {
      personName: 'Ana',
      from: december.from,
      to: december.to,
      scopeLabel: 'Meus lançamentos',
      filters: ['Só gastos'],
      issuedAt: new Date(),
    };
    const full = await renderReportPdf(
      buildReport(
        Array.from({ length: 80 }, (_, index) =>
          row({
            description: `Compra muito longa número ${index} que não cabe na coluna`,
            type: index % 5 ? 'EXPENSE' : 'INCOME',
          }),
        ),
        december,
      ),
      meta,
    );
    expect(full.subarray(0, 4).toString()).toBe('%PDF');
    const empty = await renderReportPdf(buildReport([], december), meta);
    expect(empty.subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('export filters', () => {
  const access = { userIds: ['me'], accountIds: ['shared-acc'], cardIds: [] };

  it('only narrows what the caller may read', () => {
    const where = exportWhere(access, {
      from: d('2026-12-01'),
      to: d('2026-12-31'),
      type: 'EXPENSE',
      categoryId: 'cat',
    });
    expect(where.AND).toEqual([
      {
        OR: [{ userId: { in: ['me'] } }, { accountId: { in: ['shared-acc'] } }],
      },
    ]);
    expect(where.type).toBe('EXPENSE');
    expect(where.categoryId).toBe('cat');
    expect(where.transactionDate).toEqual({
      gte: d('2026-12-01'),
      lte: d('2026-12-31'),
    });
  });

  it('rejects inverted and too long periods before reading anything', async () => {
    const prisma = {
      profile: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
      familyMember: { findUnique: jest.fn() },
      transaction: { findMany: jest.fn() },
    };
    const service = new ExportsService(prisma as never);
    await expect(
      service.report('me', { from: d('2026-12-31'), to: d('2026-12-01') }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.report('me', { from: d('2020-01-01'), to: d('2026-12-01') }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.transaction.findMany).not.toHaveBeenCalled();
  });

  it('scopes the report query by the authenticated user', async () => {
    const prisma = {
      profile: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
    };
    const service = new ExportsService(prisma as never);
    const pdf = await service.report('me', {
      from: d('2026-12-01'),
      to: d('2026-12-31'),
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    const [call] = prisma.transaction.findMany.mock.calls[0] as [
      { where: { AND: unknown[] } },
    ];
    expect(call.where.AND).toEqual([{ OR: [{ userId: { in: ['me'] } }] }]);
  });
});
