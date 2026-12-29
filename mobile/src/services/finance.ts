import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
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
      "transaction",
    ].map((key) => client.invalidateQueries({ queryKey: [key] })),
  );
}

export const SAVING_ACCOUNT_TYPES = ["SAVINGS", "INVESTMENT"];
export const isSavingsAccount = (account: { type?: string }) =>
  Boolean(account.type && SAVING_ACCOUNT_TYPES.includes(account.type));

export type NewAccountType = "CHECKING" | "SAVINGS" | "INVESTMENT" | "CASH";
export type NewAccount = {
  name: string;
  type: NewAccountType;
  institution?: string;
  /** Decimal string ("1500.00", or "-150.00" when overdrawn), never a float. */
  initialBalance: string;
};
/** Accounts created elsewhere may have a type the app does not offer. */
export type AccountEdit = Omit<NewAccount, "type"> & { type: string };
export type NewCard = {
  name: string;
  lastFourDigits?: string;
  /** Decimal string, never a float. */
  limit: string;
  closingDay: number;
  dueDay: number;
};
type Created = { id: string; name: string };

const ACCOUNT_LOOK: Record<NewAccountType, { color: string; icon: string }> = {
  CHECKING: { color: "#5B5CE2", icon: "wallet" },
  SAVINGS: { color: "#16A36A", icon: "cash" },
  INVESTMENT: { color: "#16A36A", icon: "trending-up" },
  CASH: { color: "#F5A524", icon: "cash" },
};

/** Creates an account and refreshes every list that shows accounts. */
export function useCreateAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewAccount) =>
      api<Created & { type: string }>("/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: input.name.trim(),
          type: input.type,
          institution: input.institution?.trim() || undefined,
          initialBalance: input.initialBalance,
          ...ACCOUNT_LOOK[input.type],
        }),
      }),
    onSuccess: () => invalidateFinance(client),
  });
}

/** Changes an account; a new opening balance moves the current one by the difference. */
export function useUpdateAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: AccountEdit & { id: string }) =>
      api<Created>(`/accounts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: input.name.trim(),
          type: input.type,
          institution: input.institution?.trim() ?? "",
          initialBalance: input.initialBalance,
        }),
      }),
    onSuccess: () => invalidateFinance(client),
  });
}

/** Changes a card; invoices that already exist keep their dates. */
export function useUpdateCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: NewCard & { id: string }) =>
      api<Created>(`/credit-cards/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: input.name.trim(),
          lastFourDigits: input.lastFourDigits || null,
          limit: input.limit,
          closingDay: input.closingDay,
          dueDay: input.dueDay,
        }),
      }),
    onSuccess: () => invalidateFinance(client),
  });
}

/** Creates a credit card and refreshes every list that shows cards. */
export function useCreateCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCard) =>
      api<Created>("/credit-cards", {
        method: "POST",
        body: JSON.stringify({
          name: input.name.trim(),
          lastFourDigits: input.lastFourDigits || undefined,
          limit: input.limit,
          closingDay: input.closingDay,
          dueDay: input.dueDay,
        }),
      }),
    onSuccess: () => invalidateFinance(client),
  });
}

export type SheetKind =
  | "INCOME"
  | "EXPENSE"
  | "CARD_PURCHASE"
  | "SAVING"
  | "TRANSFER";
/** Both change two balances (or one, for savings without an origin) at once. */
export const isTransferKind = (kind: SheetKind) =>
  kind === "SAVING" || kind === "TRANSFER";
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
  /** Savings and transfers: both accounts, when the person may see them. */
  fromAccountName?: string | null;
  toAccountName?: string | null;
  /** Savings that did not leave an account: they do not reduce "Sobrou". */
  external?: boolean;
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
  /** Between accounts, without being savings: outside every total. */
  transfers: SheetRow[];
  totals: {
    income: string;
    expense: string;
    saved: string;
    savedExternal: string;
    remaining: string;
  };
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
  transfers: [],
  totals: { income: "0", expense: "0", saved: "0", savedExternal: "0", remaining: "0" },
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
      /** Left out when the money did not leave one of the person's accounts. */
      sourceAccountId?: string;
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
