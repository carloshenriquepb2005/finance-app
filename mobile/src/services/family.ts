import { useQuery } from "@tanstack/react-query";
import { demoCards, demoFamily, demoOptions } from "../constants/demo-family";
import { useAuth } from "../providers/auth-provider";
import { api } from "./api";
import { demoMode } from "./supabase";

export type Scope = "mine" | "family";
type Owner = { id: string; name: string };
export type FamilyMember = {
  id: string;
  userId: string;
  name: string;
  role: "ADMIN" | "MEMBER";
};
export type Family = {
  id: string;
  name: string;
  role: "ADMIN" | "MEMBER";
  memberId: string;
  members: FamilyMember[];
};
export type AccountItem = {
  id: string;
  name: string;
  type?: string;
  color?: string;
  institution?: string | null;
  /** Decimal strings; negative when the account is overdrawn. */
  initialBalance?: string;
  currentBalance?: string;
  user?: Owner;
  /** Set when a family member shared it with you: their name. */
  sharedBy?: string;
};
export type CategoryItem = {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
};
export type Invoice = {
  id: string;
  referenceMonth: string;
  dueDate: string;
  total: string;
  status: "OPEN" | "CLOSED" | "PAID" | "OVERDUE";
};
export type CardItem = {
  id: string;
  name: string;
  lastFourDigits?: string | null;
  limit: string;
  closingDay: number;
  dueDay: number;
  color?: string;
  /** In the list: only the oldest invoice still to be paid. */
  invoices?: Invoice[];
  user?: Owner;
  /** Set when a family member shared it with you: their name. */
  sharedBy?: string;
};
export type CardDetail = CardItem & {
  invoices: Invoice[];
  installments: {
    id: string;
    description: string;
    totalAmount: string;
    installmentCount: number;
    purchaseDate: string;
  }[];
};

export function useFamily() {
  return useQuery({
    queryKey: ["family"],
    queryFn: () =>
      demoMode
        ? Promise.resolve({ family: demoFamily })
        : api<{ family: Family | null }>("/families/me"),
  });
}

export function useAccounts(scope: Scope = "mine") {
  return useQuery({
    queryKey: ["accounts", scope],
    queryFn: () =>
      demoMode
        ? Promise.resolve<AccountItem[]>(demoOptions.accounts)
        : api<AccountItem[]>(`/accounts?scope=${scope}`),
  });
}

export function useCards(scope: Scope = "mine") {
  return useQuery({
    queryKey: ["credit-cards", scope],
    queryFn: () =>
      demoMode
        ? Promise.resolve<CardItem[]>(demoCards)
        : api<CardItem[]>(`/credit-cards?scope=${scope}`),
  });
}

/**
 * Where the person can post: their own accounts and cards plus the ones a
 * family member shared with them (marked with `sharedBy`). Posting on a
 * shared one is what makes an entry show up in the family view.
 */
export function usePostable() {
  const { session } = useAuth();
  const me = session?.user.id;
  const family = useFamily();
  const hasFamily = Boolean(family.data?.family);
  const accounts = useAccounts("mine");
  const cards = useCards("mine");
  const familyAccounts = useQuery({
    queryKey: ["accounts", "family"],
    enabled: hasFamily && !demoMode,
    queryFn: () => api<AccountItem[]>("/accounts?scope=family"),
  });
  const familyCards = useQuery({
    queryKey: ["credit-cards", "family"],
    enabled: hasFamily && !demoMode,
    queryFn: () => api<CardItem[]>("/credit-cards?scope=family"),
  });
  const merge = <T extends { id: string; user?: Owner }>(
    own: T[] | undefined,
    shared: T[] | undefined,
  ): T[] => {
    const ids = new Set((own ?? []).map((item) => item.id));
    const extra = (shared ?? [])
      .filter((item) => !ids.has(item.id) && item.user && item.user.id !== me)
      .map((item) => ({ ...item, sharedBy: item.user?.name }));
    return [...(own ?? []), ...extra];
  };
  return {
    accounts: merge(accounts.data, familyAccounts.data),
    cards: merge(cards.data, familyCards.data),
    isLoading: accounts.isLoading || cards.isLoading,
  };
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () =>
      demoMode
        ? Promise.resolve<CategoryItem[]>(demoOptions.categories)
        : api<CategoryItem[]>("/categories"),
  });
}

export { formatDate, localDate } from "../utils/date";
