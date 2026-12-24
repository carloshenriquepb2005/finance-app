/** Local calendar date; toISOString() would jump to tomorrow in the Brazilian evening. */
export function localDate(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Database dates arrive as UTC midnight; formatting them locally would show the previous day. */
export function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

/** "2026-12" or "2026-12-05" -> [2026, 12, 5]; missing parts become 0. */
function numbers(value: string): [number, number, number] {
  const [a, b, c] = value.split("-").map(Number);
  return [a ?? 0, b ?? 0, c ?? 0];
}

/** "dd/mm" without the year, for compact rows. */
export function formatDay(value: string) {
  const [, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}`;
}

export function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = numbers(value);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** "YYYY-MM" of the given date in local time. */
export function localMonth(date = new Date()) {
  return localDate(date).slice(0, 7);
}

/** Moves a "YYYY-MM" by whole months (one per call, never skipping a month). */
export function shiftMonth(month: string, delta: number) {
  const [year, index] = numbers(month);
  const moved = new Date(Date.UTC(year, index - 1 + delta, 1));
  return `${moved.getUTCFullYear()}-${String(moved.getUTCMonth() + 1).padStart(2, "0")}`;
}

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/** "2026-12" -> "Dezembro de 2026". */
export function monthLabel(month: string) {
  const [year, index] = numbers(month);
  return `${MONTHS[index - 1] ?? ""} de ${year}`;
}

/** First day of a "YYYY-MM" month, or today when it is the current month. */
export function defaultDateIn(month: string) {
  const today = localDate();
  return today.startsWith(month) ? today : `${month}-01`;
}

export function lastDayOf(month: string) {
  const [year, index] = numbers(month);
  const day = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}
