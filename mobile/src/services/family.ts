import { useQuery } from "@tanstack/react-query";
import { demoCards, demoFamily, demoOptions } from "../constants/demo-family";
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
export type AccountItem = { id: string; name: string; user?: Owner };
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
  user?: Owner;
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
        ? Promise.resolve(demoOptions.accounts)
        : api<AccountItem[]>(`/accounts?scope=${scope}`),
  });
}

export function useCards(scope: Scope = "mine") {
  return useQuery({
    queryKey: ["credit-cards", scope],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoCards)
        : api<CardItem[]>(`/credit-cards?scope=${scope}`),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoOptions.categories)
        : api<CategoryItem[]>("/categories"),
  });
}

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
