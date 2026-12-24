import { Prisma } from '../../../generated/prisma/client.js';

/**
 * Reads a money value written the Brazilian way ("1.234,56", "R$ 12,00",
 * "-45,9") or the plain way ("-1234.56"). Returns null when it is not a number.
 */
export function parseAmount(raw: string): Prisma.Decimal | null {
  let text = raw.replace(/[^0-9,.\-+()]/g, '');
  if (!text) return null;
  let negative = false;
  if (text.startsWith('(') && text.endsWith(')')) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.startsWith('-')) negative = true;
  text = text.replace(/[-+()]/g, '');
  if (!text) return null;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // The separator that comes last is the decimal one.
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    text = text.split(thousands).join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    text = text.split('.').join('').replace(',', '.');
  } else if (lastDot >= 0) {
    // "1.500" or "1.500.000" is thousands; "12.50" and "1.5" are decimals.
    if (/^[0-9]{1,3}([.][0-9]{3})+$/.test(text))
      text = text.split('.').join('');
  }
  if (!/^[0-9]+([.][0-9]{1,4})?$/.test(text)) return null;
  const value = new Prisma.Decimal(text);
  return negative ? value.negated() : value;
}

/** Accepts dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd and yyyymmdd. Real dates only. */
export function parseDate(raw: string): string | null {
  const text = raw.trim();
  let year: number;
  let month: number;
  let day: number;
  let match = /^([0-9]{2})[/.-]([0-9]{2})[/.-]([0-9]{4})/.exec(text);
  if (match)
    [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})/.exec(text)))
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^([0-9]{4})([0-9]{2})([0-9]{2})/.exec(text)))
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return date.toISOString().slice(0, 10);
}

/** Signed value -> direction + positive amount string; null for zero. */
export function toDirectional(value: Prisma.Decimal) {
  if (value.isZero()) return null;
  return {
    direction: value.isNegative() ? ('OUT' as const) : ('IN' as const),
    amount: value
      .abs()
      .toFixed(4)
      .replace(/0{1,2}$/, ''),
  };
}
