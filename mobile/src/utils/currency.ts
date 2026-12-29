export function formatCurrency(
  value: string | number,
  hidden = false,
  currency = "BRL",
) {
  if (hidden) return "••••••••";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(
    Number(value),
  );
}

export function parseCurrencyInput(input: string) {
  const digits = input.replace(/\D/g, "");
  return (Number(digits || "0") / 100).toFixed(2);
}

/**
 * Reads what a person types as an amount: "1.500,00", "1500", "1,5", "80".
 * Returns a decimal string with 2 places ("1500.00"), or "" when there is no
 * valid value. Works on the digits as text, never on floats.
 */
export function parseMoneyInput(input: string): string {
  const text = input.replace(/[^\d,.]/g, "");
  if (!/\d/.test(text)) return "";
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  let integer: string;
  let fraction = "";
  if (lastComma >= 0 && lastDot >= 0) {
    const decimalAt = Math.max(lastComma, lastDot);
    integer = text.slice(0, decimalAt).replace(/[.,]/g, "");
    fraction = text.slice(decimalAt + 1).replace(/[.,]/g, "");
  } else if (lastComma >= 0) {
    integer = text.slice(0, lastComma).replace(/[.,]/g, "");
    fraction = text.slice(lastComma + 1).replace(/[.,]/g, "");
  } else if (lastDot >= 0) {
    // "1.500" and "1.500.000" are thousands; "12.5" and "12.50" are decimals.
    if (/^\d{1,3}(\.\d{3})+$/.test(text)) integer = text.replace(/\./g, "");
    else {
      integer = text.slice(0, lastDot).replace(/\./g, "");
      fraction = text.slice(lastDot + 1);
    }
  } else integer = text;
  integer = integer.replace(/^0+(?=\d)/, "") || "0";
  if (integer.length > 15) return "";
  return `${integer}.${(fraction + "00").slice(0, 2)}`;
}

/** numeric(19,4) holds 15 integer digits; with the 2 cents that is 17. */
export const MONEY_MAX_DIGITS = 17;
/** Longest formatted amount: 17 digits, 4 thousands dots and the comma. */
export const MONEY_MAX_TEXT = MONEY_MAX_DIGITS + 5;

/**
 * Cash-register typing: digits fill in from the cents, so "1", "12", "123"
 * show "0,01", "0,12", "1,23". Keeps at most MONEY_MAX_DIGITS digits and works
 * on text only. `value` is a decimal string ("1.23") or "" when empty.
 */
export function maskMoneyDigits(input: string): { display: string; value: string } {
  const digits = input
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .slice(0, MONEY_MAX_DIGITS);
  if (!digits) return { display: "", value: "" };
  const padded = digits.padStart(3, "0");
  const value = `${padded.slice(0, -2)}.${padded.slice(-2)}`;
  return { display: toMoneyInput(value), value };
}

/** Decimal string from the API -> what the input shows ("1500.5" -> "1.500,50"). */
export function toMoneyInput(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "";
  const parsed = parseMoneyInput(String(value));
  if (!parsed) return "";
  const [integer = "0", fraction = "00"] = parsed.split(".");
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction}`;
}

/** Adds decimal strings exactly, in cents. */
export function sumMoney(values: (string | number | null | undefined)[]) {
  let cents = 0n;
  for (const value of values) {
    const parsed = value === null || value === undefined ? "" : parseMoneyInput(String(value));
    if (!parsed) continue;
    const [integer = "0", fraction = "0"] = parsed.split(".");
    cents += BigInt(integer) * 100n + BigInt(fraction);
  }
  const text = cents.toString().padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

function toCents(value: string) {
  const negative = value.startsWith("-");
  const parsed = parseMoneyInput(value);
  if (!parsed) return 0n;
  const [integer = "0", fraction = "0"] = parsed.split(".");
  const cents = BigInt(integer) * 100n + BigInt(fraction);
  return negative ? -cents : cents;
}

/** first - others, exactly, as a signed decimal string ("-12.30"). */
export function subtractMoney(first: string, ...others: string[]) {
  const cents = others.reduce((acc, value) => acc - toCents(value), toCents(first));
  const negative = cents < 0n;
  const text = (negative ? -cents : cents).toString().padStart(3, "0");
  return `${negative ? "-" : ""}${text.slice(0, -2)}.${text.slice(-2)}`;
}

export const isNegativeMoney = (value: string | null | undefined) =>
  value !== null && value !== undefined && toCents(String(value)) < 0n;

export const isZeroMoney = (value: string | null | undefined) =>
  toCents(String(value ?? "")) === 0n;

/**
 * Money fields only hold digits, so the minus sign of an overdrawn account is
 * kept apart and put back here ("150.00", true -> "-150.00").
 */
export function withSign(value: string, negative: boolean) {
  const plain = value.replace("-", "");
  return negative && !isZeroMoney(plain) ? `-${plain}` : plain;
}

/** Current balance after the opening balance changes from `before` to `after`. */
export function balanceAfterOpening(current: string, before: string, after: string) {
  const difference = subtractMoney(before, after);
  return subtractMoney(current, difference);
}
