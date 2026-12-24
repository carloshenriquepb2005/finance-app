import { createHash } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { normalizeKeyword } from '../ai/text.js';
import type { ParsedLine } from './parsers/types.js';

export type Suggestion = {
  kind: 'EXPENSE' | 'INCOME' | 'SAVING' | 'INVOICE_PAYMENT';
  categoryId: string | null;
};

const INVOICE =
  /(pagamento|pgto|pagto|pag)[ ]*(de )?(da )?fatura|fatura (do )?cart|fatura cart/;
const SAVING = /poupan|aplicacao|aplic[ .]|investiment|rdb|cdb|tesouro|resgate/;

/** Stable id of a statement line so the same file never imports twice. */
export function fingerprintOf(
  accountId: string,
  line: ParsedLine,
  occurrence: number,
): string {
  const basis = line.externalId
    ? [accountId, 'id', line.externalId, line.date, line.direction, line.amount]
    : [
        accountId,
        line.date,
        line.direction,
        line.amount,
        normalizeKeyword(line.description),
        occurrence,
      ];
  return createHash('sha256').update(basis.join('|')).digest('hex');
}

/** Counts repeats of identical lines so two coffees in one day stay distinct. */
export function withOccurrences(accountId: string, lines: ParsedLine[]) {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const key = [
      line.date,
      line.direction,
      line.amount,
      normalizeKeyword(line.description),
    ].join('|');
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return { line, fingerprint: fingerprintOf(accountId, line, occurrence) };
  });
}

export function suggestKind(
  line: ParsedLine,
  rules: { keyword: string; categoryId: string; type: string }[],
): Suggestion {
  const text = normalizeKeyword(line.description);
  if (line.direction === 'OUT' && INVOICE.test(text))
    return { kind: 'INVOICE_PAYMENT', categoryId: null };
  if (line.direction === 'OUT' && SAVING.test(text))
    return { kind: 'SAVING', categoryId: null };
  const kind = line.direction === 'OUT' ? 'EXPENSE' : 'INCOME';
  const rule = rules
    .filter((item) => item.type === kind && text.includes(item.keyword))
    .sort((a, b) => b.keyword.length - a.keyword.length)[0];
  return { kind, categoryId: rule?.categoryId ?? null };
}

const DAY = 86_400_000;

/** Picks, for each line, the closest same-value transaction within 3 days. */
export function findMatches(
  lines: { index: number; line: ParsedLine }[],
  candidates: { id: string; type: string; amount: string; date: string }[],
) {
  const used = new Set<string>();
  const result = new Map<number, string>();
  for (const { index, line } of lines) {
    const type = line.direction === 'OUT' ? 'EXPENSE' : 'INCOME';
    let best: { id: string; distance: number } | undefined;
    for (const candidate of candidates) {
      if (used.has(candidate.id) || candidate.type !== type) continue;
      if (!new Prisma.Decimal(candidate.amount).equals(line.amount)) continue;
      const distance = Math.abs(
        (Date.parse(candidate.date) - Date.parse(line.date)) / DAY,
      );
      if (distance <= 3 && (!best || distance < best.distance))
        best = { id: candidate.id, distance };
    }
    if (best) {
      used.add(best.id);
      result.set(index, best.id);
    }
  }
  return result;
}
