export function addBillingMonths(
  purchaseDate: Date,
  closingDay: number,
  installmentIndex: number,
): Date {
  const year = purchaseDate.getUTCFullYear();
  const month =
    purchaseDate.getUTCMonth() +
    (purchaseDate.getUTCDate() > closingDay ? 1 : 0) +
    installmentIndex;
  return new Date(Date.UTC(year, month, 1));
}

export function splitInstallments(
  totalMinorUnits: bigint,
  count: number,
): bigint[] {
  if (count < 1 || count > 999)
    throw new RangeError('Invalid installment count');
  const base = totalMinorUnits / BigInt(count);
  const remainder = totalMinorUnits % BigInt(count);
  return Array.from(
    { length: count },
    (_, index) => base + (BigInt(index) < remainder ? 1n : 0n),
  );
}
