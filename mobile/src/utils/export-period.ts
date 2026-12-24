import { lastDayOf, localDate, shiftMonth } from "./date";

export type PeriodPreset =
  | "sheetMonth"
  | "previousMonth"
  | "last3"
  | "last6"
  | "last12"
  | "thisYear"
  | "custom";

export type Period = { from: string; to: string };

/** Longest period the server accepts (2 years). */
export const MAX_EXPORT_DAYS = 731;

/**
 * First and last day ("YYYY-MM-DD") of a preset. `month` is the month open
 * in the sheet; the "last N months" presets end with it.
 */
export function presetPeriod(
  preset: Exclude<PeriodPreset, "custom">,
  month: string,
  today = localDate(),
): Period {
  switch (preset) {
    case "sheetMonth":
      return { from: `${month}-01`, to: lastDayOf(month) };
    case "previousMonth": {
      const previous = shiftMonth(month, -1);
      return { from: `${previous}-01`, to: lastDayOf(previous) };
    }
    case "last3":
    case "last6":
    case "last12": {
      const count = preset === "last3" ? 3 : preset === "last6" ? 6 : 12;
      return { from: `${shiftMonth(month, -(count - 1))}-01`, to: lastDayOf(month) };
    }
    case "thisYear":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** Why a period cannot be exported, or null when it can. */
export function periodProblem(period: Period): "order" | "length" | null {
  if (period.to < period.from) return "order";
  const days =
    (Date.parse(`${period.to}T00:00:00Z`) - Date.parse(`${period.from}T00:00:00Z`)) /
      86_400_000 +
    1;
  return days > MAX_EXPORT_DAYS ? "length" : null;
}
