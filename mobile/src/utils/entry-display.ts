import { home } from "../i18n/home";
import { statement } from "../i18n/statement";
import type { Transaction } from "../types/api";
import { formatCurrency, isZeroMoney } from "./currency";

/** Did this entry put money in the account? Transfers say it in their direction. */
export const isMoneyIn = (item: Transaction) =>
  item.type === "INCOME" ||
  (item.type !== "EXPENSE" && item.transferDirection === "CREDIT");

/** "+ R$ 10,00" or "− R$ 10,00"; nothing in front of zero. */
export function signedAmount(item: Transaction, hidden = false) {
  const sign = isZeroMoney(item.amount) ? "" : isMoneyIn(item) ? "+ " : "- ";
  return `${sign}${formatCurrency(item.amount, hidden)}`;
}

/** What the entry is, in the person's words. */
export function kindLabel(item: Transaction) {
  if (item.creditCardInvoiceId && !item.installmentId) return statement.kinds.INVOICE_PAYMENT;
  if (item.installmentId) return statement.kinds.CARD_PURCHASE;
  return statement.kinds[item.type];
}

/** Category when there is one; otherwise the kind explains the entry. */
export const categoryLabel = (item: Transaction) =>
  item.category?.name ??
  (item.type === "TRANSFER" || item.type === "OPENING_BALANCE" ? kindLabel(item) : null);

export const sourceLabel = (item: Transaction) =>
  item.creditCard ? home.card(item.creditCard.name) : (item.account?.name ?? "");

export const isCancelled = (item: Transaction) => item.status === "CANCELLED";

export function entryIcon(item: Transaction) {
  if (item.category?.icon) return item.category.icon;
  if (item.type === "OPENING_BALANCE") return "flag-outline";
  if (item.type === "TRANSFER") return "swap-horizontal-outline";
  return "receipt-outline";
}
