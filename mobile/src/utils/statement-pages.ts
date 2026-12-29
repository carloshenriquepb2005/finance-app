import type { Transaction } from "../types/api";

export type StatementPage = {
  /** Month asked for, or null when listing every month at once. */
  month: string | null;
  items: Transaction[];
  nextCursor?: string | null;
  /** Closest earlier month with entries; null when there is none. */
  previousMonth?: string | null;
};
export type PageParam = { month: string | null; cursor?: string };
export type MonthSection = { month: string; data: Transaction[] };

/** First the rest of the same month, then the closest earlier one with entries. */
export function nextPage(page: StatementPage): PageParam | undefined {
  if (page.nextCursor) return { month: page.month, cursor: page.nextCursor };
  if (page.month && page.previousMonth) return { month: page.previousMonth };
  return undefined;
}

/** One section per month, in order; a month that was asked for shows even when empty. */
export function monthSections(pages: StatementPage[]): MonthSection[] {
  const sections: MonthSection[] = [];
  const at = (month: string) => {
    const found = sections.find((section) => section.month === month);
    if (found) return found;
    const created = { month, data: [] };
    sections.push(created);
    return created;
  };
  for (const page of pages) {
    if (page.month) at(page.month);
    for (const item of page.items)
      at(page.month ?? item.transactionDate.slice(0, 7)).data.push(item);
  }
  return sections;
}
