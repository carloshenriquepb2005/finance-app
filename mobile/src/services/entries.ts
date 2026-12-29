import { common } from "../i18n/common";
import { entry } from "../i18n/entry";
import type { TransactionDetail } from "../types/api";
import { api } from "./api";
import { isTransferKind, type SheetKind, type SheetRow } from "./finance";

/** Everything the editor needs to save one line, whatever its kind. */
export type Draft = {
  key: string;
  id?: string;
  kind: SheetKind;
  description: string;
  /** Card purchases: the whole purchase, not one installment. */
  amount: string;
  date: string;
  categoryId?: string;
  status: "PAID" | "PENDING";
  /** "Vou pagar": the day the person plans to pay. */
  dueDate?: string;
  accountId?: string;
  creditCardId?: string;
  installments: number;
  purchaseId?: string;
  transferGroupId?: string;
  readOnly: boolean;
  locked: boolean;
};

export function draftFromRow(row: SheetRow): Draft {
  const purchase = row.purchase;
  return {
    key: row.id,
    id: row.id,
    kind: row.kind,
    description: purchase?.description ?? row.description,
    amount: purchase?.totalAmount ?? row.amount,
    date: purchase?.purchaseDate ?? row.date,
    categoryId: row.categoryId ?? undefined,
    status: row.status === "PENDING" ? "PENDING" : "PAID",
    dueDate: row.dueDate ?? undefined,
    accountId: row.accountId ?? undefined,
    creditCardId: row.creditCardId ?? undefined,
    installments: purchase?.installmentCount ?? 1,
    purchaseId: purchase?.id,
    transferGroupId: row.transferGroupId ?? undefined,
    readOnly: !row.editable,
    locked: row.locked,
  };
}

const day = (value: string) => value.slice(0, 10);

/** Paying an invoice is an entry of its own, linked to it but not a purchase. */
export const isInvoicePayment = (item: TransactionDetail) =>
  Boolean(item.creditCardInvoiceId) && !item.installmentId;

/** The editor's draft for an entry, or null when it is not edited by itself. */
export function draftFromTransaction(
  item: TransactionDetail,
  editable: boolean,
): Draft | null {
  if (item.type === "OPENING_BALANCE" || isInvoicePayment(item)) return null;
  const purchase = item.installment;
  if (item.type === "TRANSFER" && !item.transferGroupId) return null;
  return {
    key: item.id,
    id: item.id,
    kind: item.type === "TRANSFER" ? "TRANSFER" : purchase ? "CARD_PURCHASE" : item.type,
    description: purchase?.description ?? item.description,
    amount: purchase?.totalAmount ?? item.amount,
    date: day(purchase?.purchaseDate ?? item.transactionDate),
    categoryId: item.categoryId ?? undefined,
    status: item.status === "PENDING" ? "PENDING" : "PAID",
    dueDate: item.dueDate ? day(item.dueDate) : undefined,
    accountId: item.accountId ?? undefined,
    creditCardId: item.creditCardId ?? undefined,
    installments: purchase?.installmentCount ?? 1,
    purchaseId: purchase?.id,
    transferGroupId: item.transferGroupId ?? undefined,
    readOnly: !editable,
    locked: item.creditCardInvoice?.status === "PAID",
  };
}

/** One request per kind of line; the server keeps balances and invoices right. */
export async function persistDraft(draft: Draft) {
  if (isTransferKind(draft.kind)) {
    // Both halves and both balances change together.
    if (!draft.transferGroupId) throw new Error(common.genericError);
    return api(`/transfers/${draft.transferGroupId}`, {
      method: "PATCH",
      body: JSON.stringify({
        amount: draft.amount,
        description:
          draft.description.trim() ||
          (draft.kind === "SAVING" ? entry.savingsName : entry.transferName),
        transactionDate: draft.date,
      }),
    });
  }
  if (draft.kind === "CARD_PURCHASE") {
    const body = JSON.stringify({
      categoryId: draft.categoryId,
      description: draft.description.trim(),
      totalAmount: draft.amount,
      installmentCount: draft.installments,
      purchaseDate: draft.date,
    });
    if (draft.purchaseId)
      return api(`/credit-cards/purchases/${draft.purchaseId}`, { method: "PATCH", body });
    return api(`/credit-cards/${draft.creditCardId}/purchases`, { method: "POST", body });
  }
  const patch = {
    accountId: draft.accountId,
    categoryId: draft.categoryId,
    amount: draft.amount,
    description: draft.description.trim(),
    transactionDate: draft.date,
    status: draft.status,
    dueDate: draft.status === "PENDING" ? (draft.dueDate ?? draft.date) : undefined,
  };
  if (draft.id)
    return api(`/transactions/${draft.id}`, { method: "PATCH", body: JSON.stringify(patch) });
  return api("/transactions", {
    method: "POST",
    body: JSON.stringify({ ...patch, type: draft.kind }),
  });
}

/** What the person is about to lose, said before anything is deleted. */
export function deleteWarning(input: {
  kind: SheetKind;
  installments: number;
}): { title: string; message: string; confirmLabel: string } {
  const text = common.dialogs;
  if (input.kind === "TRANSFER")
    return { title: text.deleteTransfer, message: text.deleteTransferBody, confirmLabel: text.delete };
  if (input.kind === "SAVING")
    return { title: text.deleteEntry, message: text.deleteSavingBody, confirmLabel: text.delete };
  if (input.kind === "CARD_PURCHASE")
    return {
      title: text.deletePurchase,
      message: text.deletePurchaseBody(input.installments),
      confirmLabel: text.delete,
    };
  return { title: text.deleteEntry, message: text.deleteEntryBalance, confirmLabel: text.delete };
}
