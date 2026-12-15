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
