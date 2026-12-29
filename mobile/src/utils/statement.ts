import { create } from "zustand";
import type { Scope } from "../services/family";
import { localMonth } from "./date";
import { openInnerTab, type Tab } from "./navigation";

export type StatementFilters = Partial<
  Record<
    "ownerId" | "creditCardId" | "accountId" | "categoryId" | "type" | "status",
    string
  >
>;

type StatementState = {
  scope: Scope;
  /** Month the list starts at ("YYYY-MM"), or null for every month. */
  month: string | null;
  filters: StatementFilters;
  search: string;
  set: (
    next: Partial<Pick<StatementState, "scope" | "month" | "filters" | "search">>,
  ) => void;
};

/**
 * What the statement is showing. Tabs stay mounted, so route params would keep
 * the previous filter; a store is always what the person asked for last.
 */
export const useStatement = create<StatementState>((set) => ({
  scope: "mine",
  month: localMonth(),
  filters: {},
  search: "",
  set: (next) => set(next),
}));

/** Opens the statement showing exactly what was tapped, from the current month. */
export function openStatement(
  from: Tab,
  options: { scope?: Scope; month?: string; filters?: StatementFilters } = {},
) {
  useStatement.getState().set({
    scope: options.scope ?? "mine",
    month: options.month ?? localMonth(),
    filters: options.filters ?? {},
    search: "",
  });
  openInnerTab("transactions", from);
}

/** Query string for the API; "Guardado" is a rule of its own, not a type. */
export function statementParams(
  state: Pick<StatementState, "scope" | "filters">,
  search: string,
) {
  const params = new URLSearchParams({ scope: state.scope });
  for (const [key, value] of Object.entries(state.filters)) {
    if (!value) continue;
    if (key === "type" && value === "SAVING") params.set("kind", "SAVING");
    else params.set(key, value);
  }
  if (search) params.set("search", search);
  return params.toString();
}
