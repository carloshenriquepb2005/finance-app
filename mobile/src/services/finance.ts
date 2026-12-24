import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { entry } from "../i18n/entry";
import { api } from "./api";
import { demoMode } from "./supabase";
import type { Scope } from "./family";

/** Refreshes every screen that shows money after anything was saved. */
export async function invalidateFinance(client: QueryClient) {
  await Promise.all(
    [
      "dashboard",
      "transactions",
      "accounts",
      "credit-cards",
      "budgets",
      "sheet",
      "statement-imports",
    ].map((key) => client.invalidateQueries({ queryKey: [key] })),
  );
}

export const SAVING_ACCOUNT_TYPES = ["SAVINGS", "INVESTMENT"];
export const isSavingsAccount = (account: { type?: string }) =>
  Boolean(account.type && SAVING_ACCOUNT_TYPES.includes(account.type));

/**
 * Creates a savings account on the spot and refreshes every account list, so
 * the caller can select it right away (`onCreated` gets the new account).
 */
export function useCreateSavings(onCreated: (account: { id: string; name: string; type: string }) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<{ id: string; name: string; type: string }>("/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: entry.savingsName,
          type: "SAVINGS",
          initialBalance: "0.00",
          color: "#16A36A",
          icon: "cash",
        }),
      }),
    onSuccess: async (account) => {
      await client.invalidateQueries({ queryKey: ["accounts"] });
      onCreated(account);
    },
  });
}

export type SheetKind = "INCOME" | "EXPENSE" | "CARD_PURCHASE" | "SAVING";
export type SheetRow = {
  id: string;
  kind: SheetKind;
  description: string;
  amount: string;
  date: string;
  status: string;
  /** "Vou pagar": the day the person plans to pay. */
  dueDate?: string | null;
  accountId: string | null;
  accountName: string | null;
  creditCardId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  ownerId: string;
  ownerName: string | null;
  /** Family member who posted it on a shared account or card. */
  createdByName?: string | null;
  editable: boolean;
  purchase: null | {
    id: string;
    description: string;
    totalAmount: string;
    installmentCount: number;
    purchaseDate: string;
  };
  transferGroupId: string | null;
  locked: boolean;
};
export type SheetCard = {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  ownerId: string;
  editable: boolean;
  invoice: null | { id: string; status: string; total: string; dueDate: string };
};
export type SheetAccount = {
  id: string;
  name: string;
  type: string;
  ownerId: string;
  editable: boolean;
};
export type Sheet = {
  month: string;
  truncated: boolean;
  accounts: SheetAccount[];
  cards: SheetCard[];
  incomes: SheetRow[];
  accountRows: SheetRow[];
  cardRows: SheetRow[];
  savings: SheetRow[];
  totals: { income: string; expense: string; saved: string; remaining: string };
};

const emptySheet = (month: string): Sheet => ({
  month,
  truncated: false,
  accounts: [],
  cards: [],
  incomes: [],
  accountRows: [],
  cardRows: [],
  savings: [],
  totals: { income: "0", expense: "0", saved: "0", remaining: "0" },
});

export function useSheet(month: string, scope: Scope) {
  return useQuery({
    queryKey: ["sheet", month, scope],
    queryFn: () =>
      demoMode
        ? Promise.resolve(emptySheet(month))
        : api<Sheet>(`/monthly-sheet?month=${month}&scope=${scope}`),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

export type BatchItem =
  | {
      kind: "EXPENSE" | "INCOME";
      accountId: string;
      categoryId?: string;
      amount: string;
      description: string;
      transactionDate: string;
      status?: "PAID" | "PENDING";
    }
  | {
      kind: "CARD_PURCHASE";
      creditCardId: string;
      categoryId: string;
      totalAmount: string;
      installmentCount?: number;
      description: string;
      purchaseDate: string;
    }
  | {
      kind: "SAVING";
      sourceAccountId: string;
      destinationAccountId: string;
      amount: string;
      transactionDate: string;
      description?: string;
    };

export function saveBatch(items: BatchItem[]) {
  if (demoMode) return Promise.resolve({ created: items.length, results: [] });
  return api<{ created: number; results: { index: number; id: string }[] }>(
    "/transactions/batch",
    { method: "POST", body: JSON.stringify({ items }) },
  );
}

/** Remembers the last "Como pagou?" choice and the categories used, per device. */
const LAST_PAYMENT_KEY = "finora.lastPayment";
const RECENT_CATEGORIES_KEY = "finora.recentCategories";
export type PaymentChoice = { kind: "account" | "card"; id: string };

export async function loadLastPayment(): Promise<PaymentChoice | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_PAYMENT_KEY);
    return raw ? (JSON.parse(raw) as PaymentChoice) : null;
  } catch {
    return null;
  }
}
export function rememberPayment(choice: PaymentChoice) {
  void AsyncStorage.setItem(LAST_PAYMENT_KEY, JSON.stringify(choice));
}
export async function loadRecentCategories(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_CATEGORIES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}
export async function rememberCategory(id: string) {
  const current = await loadRecentCategories();
  await AsyncStorage.setItem(
    RECENT_CATEGORIES_KEY,
    JSON.stringify([id, ...current.filter((item) => item !== id)].slice(0, 20)),
  );
}

export type ImportLineStatus = "PENDING" | "IMPORTED" | "MATCHED" | "SKIPPED";
export type ImportLine = {
  id: string;
  position: number;
  date: string;
  amount: string;
  direction: "IN" | "OUT";
  description: string;
  status: ImportLineStatus;
  suggestedKind: string | null;
  suggestedCategoryId: string | null;
  matchTransactionId: string | null;
  matchTransaction: {
    id: string;
    description: string;
    transactionDate: string;
  } | null;
};
export type ImportCounts = {
  PENDING: number;
  IMPORTED: number;
  MATCHED: number;
  SKIPPED: number;
  total: number;
};
export type ImportDetail = {
  id: string;
  status: "IN_PROGRESS" | "DONE" | "DISCARDED";
  fileName: string;
  accountId: string;
  account: { name: string; currentBalance: string };
  counts: ImportCounts;
  balanceCheck: { statementBalance: string; appBalance: string } | null;
  lines: ImportLine[];
};
export type ImportSummary = {
  id: string;
  fileName: string;
  createdAt: string;
  account: { name: string };
  counts: ImportCounts;
};
export type ConfirmAction =
  | "EXPENSE"
  | "INCOME"
  | "SAVING"
  | "TRANSFER"
  | "INVOICE_PAYMENT"
  | "MATCH";
