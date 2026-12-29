import { isSavingAccountType } from '../../common/finance/saving-accounts.js';
import { Prisma } from '../../generated/prisma/client.js';

const DAY = 86_400_000;
/** Longer periods are summarised month by month, shorter ones week by week. */
const MONTHLY_AFTER_DAYS = 62;
const MAX_CATEGORIES = 8;

export type ReportRow = {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'OPENING_BALANCE';
  amount: Prisma.Decimal;
  description: string;
  transactionDate: Date;
  status: string;
  transferGroupId: string | null;
  transferDirection: 'DEBIT' | 'CREDIT' | null;
  account: { name: string; type: string } | null;
  creditCard: { name: string } | null;
  category: { name: string; color: string } | null;
  user: { name: string };
};

export type Slice = {
  name: string;
  amount: Prisma.Decimal;
  count: number;
  /** Share of the group total, 0–100, one decimal. */
  share: number;
  color?: string;
};

export type Bucket = {
  label: string;
  income: Prisma.Decimal;
  expense: Prisma.Decimal;
  saved: Prisma.Decimal;
  net: Prisma.Decimal;
};

export type ReportData = {
  income: Prisma.Decimal;
  expense: Prisma.Decimal;
  saved: Prisma.Decimal;
  /** Part of `saved` that left no visible account: not taken from `left`. */
  savedExternal: Prisma.Decimal;
  left: Prisma.Decimal;
  /** left / income, in %, or null without income. */
  savingsRate: number | null;
  entries: number;
  expenseCount: number;
  averageExpense: Prisma.Decimal;
  pending: { count: number; amount: Prisma.Decimal };
  cardExpense: Prisma.Decimal;
  granularity: 'month' | 'week';
  buckets: Bucket[];
  expenseByCategory: Slice[];
  incomeByCategory: Slice[];
  expenseByPayment: Slice[];
  expenseByPerson: Slice[];
  topExpenses: ReportRow[];
  /** Rows for the detailed list: incomes, expenses and the saved amounts. */
  lines: { row: ReportRow; kind: 'INCOME' | 'EXPENSE' | 'SAVING' }[];
  insights: string[];
};

const zero = () => new Prisma.Decimal(0);
const sum = (values: Prisma.Decimal[]) =>
  values.reduce((total, value) => total.plus(value), zero());
const iso = (date: Date) => date.toISOString().slice(0, 10);
const brl = (value: Prisma.Decimal) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    value.toNumber(),
  );
const percent = (part: Prisma.Decimal, whole: Prisma.Decimal) =>
  whole.isZero()
    ? 0
    : part.dividedBy(whole).times(100).toDecimalPlaces(1).toNumber();

/**
 * Money put into a savings or investment account, from a normal account or
 * without an origin (`external`).
 */
function savedRows(rows: ReportRow[]) {
  const groups = new Map<string, ReportRow[]>();
  for (const row of rows) {
    if (row.type !== 'TRANSFER' || !row.transferGroupId) continue;
    groups.set(row.transferGroupId, [
      ...(groups.get(row.transferGroupId) ?? []),
      row,
    ]);
  }
  const saved: { row: ReportRow; external: boolean }[] = [];
  for (const group of groups.values()) {
    const credit = group.find((item) => item.transferDirection === 'CREDIT');
    const debit = group.find((item) => item.transferDirection === 'DEBIT');
    if (
      credit?.account &&
      isSavingAccountType(credit.account.type) &&
      !isSavingAccountType(debit?.account?.type)
    )
      saved.push({ row: credit, external: !debit });
  }
  return saved;
}

function slices(
  rows: ReportRow[],
  key: (row: ReportRow) => { name: string; color?: string },
  limit = Number.POSITIVE_INFINITY,
  otherLabel = 'Outras',
): Slice[] {
  const map = new Map<
    string,
    { amount: Prisma.Decimal; count: number; color?: string }
  >();
  for (const row of rows) {
    const { name, color } = key(row);
    const current = map.get(name) ?? { amount: zero(), count: 0, color };
    map.set(name, {
      amount: current.amount.plus(row.amount),
      count: current.count + 1,
      color: current.color,
    });
  }
  const total = sum([...map.values()].map((item) => item.amount));
  const sorted = [...map.entries()]
    .map(([name, item]) => ({ name, ...item }))
    .sort((a, b) => b.amount.comparedTo(a.amount));
  const kept = sorted.slice(0, limit);
  const rest = sorted.slice(limit);
  if (rest.length)
    kept.push({
      name: otherLabel,
      amount: sum(rest.map((item) => item.amount)),
      count: rest.reduce((count, item) => count + item.count, 0),
      color: undefined,
    });
  return kept.map((item) => ({ ...item, share: percent(item.amount, total) }));
}

const MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** Empty buckets for the whole period, so quiet months still show up. */
function emptyBuckets(from: Date, to: Date) {
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  const granularity: 'month' | 'week' =
    days > MONTHLY_AFTER_DAYS ? 'month' : 'week';
  const buckets: (Bucket & { start: number })[] = [];
  const blank = (label: string, start: number) => ({
    label,
    start,
    income: zero(),
    expense: zero(),
    saved: zero(),
    net: zero(),
  });
  if (granularity === 'month') {
    let year = from.getUTCFullYear();
    let month = from.getUTCMonth();
    while (Date.UTC(year, month, 1) <= to.getTime()) {
      buckets.push(
        blank(
          `${MONTHS[month]}/${String(year).slice(2)}`,
          Date.UTC(year, month, 1),
        ),
      );
      month += 1;
      if (month === 12) {
        month = 0;
        year += 1;
      }
    }
  } else {
    for (let start = from.getTime(); start <= to.getTime(); start += 7 * DAY) {
      const end = Math.min(start + 6 * DAY, to.getTime());
      const day = (time: number) => iso(new Date(time)).slice(8, 10);
      const month = (time: number) => iso(new Date(time)).slice(5, 7);
      buckets.push(
        blank(`${day(start)}/${month(start)}–${day(end)}/${month(end)}`, start),
      );
    }
  }
  return { granularity, buckets };
}

export function buildReport(
  rows: ReportRow[],
  period: { from: Date; to: Date },
  previous?: { income: Prisma.Decimal; expense: Prisma.Decimal },
): ReportData {
  const incomes = rows.filter((row) => row.type === 'INCOME');
  const expenses = rows.filter((row) => row.type === 'EXPENSE');
  const saved = savedRows(rows);
  const income = sum(incomes.map((row) => row.amount));
  const expense = sum(expenses.map((row) => row.amount));
  const savedTotal = sum(saved.map(({ row }) => row.amount));
  const savedExternal = sum(
    saved.flatMap(({ row, external }) => (external ? [row.amount] : [])),
  );
  const left = income.minus(expense).minus(savedTotal.minus(savedExternal));
  const pendingRows = [...incomes, ...expenses].filter(
    (row) => row.status === 'PENDING',
  );

  const { granularity, buckets } = emptyBuckets(period.from, period.to);
  const bucketOf = (date: Date) => {
    const time = date.getTime();
    let found = buckets[0];
    for (const bucket of buckets) if (bucket.start <= time) found = bucket;
    return found;
  };
  for (const row of incomes) {
    const bucket = bucketOf(row.transactionDate);
    if (bucket) bucket.income = bucket.income.plus(row.amount);
  }
  for (const row of expenses) {
    const bucket = bucketOf(row.transactionDate);
    if (bucket) bucket.expense = bucket.expense.plus(row.amount);
  }
  for (const { row, external } of saved) {
    const bucket = bucketOf(row.transactionDate);
    if (!bucket) continue;
    bucket.saved = bucket.saved.plus(row.amount);
    if (!external) bucket.net = bucket.net.minus(row.amount);
  }
  for (const bucket of buckets)
    bucket.net = bucket.net.plus(bucket.income).minus(bucket.expense);

  const expenseByCategory = slices(
    expenses,
    (row) => ({
      name: row.category?.name ?? 'Sem categoria',
      color: row.category?.color,
    }),
    MAX_CATEGORIES,
  );
  const incomeByCategory = slices(
    incomes,
    (row) => ({
      name: row.category?.name ?? 'Sem categoria',
      color: row.category?.color,
    }),
    6,
  );
  const expenseByPayment = slices(
    expenses,
    (row) => ({
      name: row.creditCard
        ? `Cartão ${row.creditCard.name}`
        : (row.account?.name ?? 'Sem conta'),
    }),
    8,
  );
  const expenseByPerson = slices(expenses, (row) => ({ name: row.user.name }));
  const cardExpense = sum(
    expenses.filter((row) => row.creditCard).map((row) => row.amount),
  );
  const topExpenses = [...expenses]
    .sort((a, b) => b.amount.comparedTo(a.amount))
    .slice(0, 10);
  const savingsRate = income.isZero() ? null : percent(left, income);

  const insights: string[] = [];
  const biggest = expenseByCategory[0];
  if (biggest && biggest.name !== 'Outras')
    insights.push(
      `A categoria com mais gastos foi ${biggest.name}: ${brl(biggest.amount)} (${biggest.share}% dos gastos).`,
    );
  if (savingsRate !== null)
    insights.push(
      left.isNegative()
        ? `Os gastos e o que foi guardado passaram as entradas em ${brl(left.abs())}.`
        : `Sobraram ${brl(left)}, ${savingsRate}% do que entrou.`,
    );
  if (!savedTotal.isZero())
    insights.push(
      `Você guardou ${brl(savedTotal)}${income.isZero() ? '' : ` (${percent(savedTotal, income)}% das entradas)`}.`,
    );
  if (!savedExternal.isZero())
    insights.push(
      `Do que foi guardado, ${brl(savedExternal)} não saíram das suas contas e não descontam do que sobrou.`,
    );
  if (!cardExpense.isZero() && !expense.isZero())
    insights.push(
      `${percent(cardExpense, expense)}% dos gastos foram no cartão de crédito.`,
    );
  if (granularity === 'month' && buckets.length > 1) {
    const worst = [...buckets].sort((a, b) =>
      b.expense.comparedTo(a.expense),
    )[0];
    if (worst && !worst.expense.isZero())
      insights.push(
        `O mês com mais gastos foi ${worst.label}: ${brl(worst.expense)}.`,
      );
  }
  if (previous && !previous.expense.isZero()) {
    const change = percent(expense.minus(previous.expense), previous.expense);
    insights.push(
      change === 0
        ? 'Os gastos ficaram iguais aos do período anterior.'
        : `Os gastos ${change > 0 ? 'subiram' : 'caíram'} ${Math.abs(change)}% em relação ao período anterior de mesma duração.`,
    );
  }
  if (pendingRows.length)
    insights.push(
      `${pendingRows.length} lançamento(s) ainda marcados como "Vou pagar", somando ${brl(sum(pendingRows.map((row) => row.amount)))}.`,
    );
  if (!rows.length) insights.push('Nenhum lançamento no período escolhido.');

  const lines = [
    ...incomes.map((row) => ({ row, kind: 'INCOME' as const })),
    ...expenses.map((row) => ({ row, kind: 'EXPENSE' as const })),
    ...saved.map(({ row }) => ({ row, kind: 'SAVING' as const })),
  ].sort(
    (a, b) =>
      a.row.transactionDate.getTime() - b.row.transactionDate.getTime() ||
      a.row.id.localeCompare(b.row.id),
  );

  return {
    income,
    expense,
    saved: savedTotal,
    savedExternal,
    left,
    savingsRate,
    entries: lines.length,
    expenseCount: expenses.length,
    averageExpense: expenses.length
      ? expense.dividedBy(expenses.length).toDecimalPlaces(2)
      : zero(),
    pending: {
      count: pendingRows.length,
      amount: sum(pendingRows.map((row) => row.amount)),
    },
    cardExpense,
    granularity,
    buckets: buckets.map(({ start: _start, ...bucket }) => {
      void _start;
      return bucket;
    }),
    expenseByCategory,
    incomeByCategory,
    expenseByPayment,
    expenseByPerson,
    topExpenses,
    lines,
    insights,
  };
}
