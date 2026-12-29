import type { Transaction } from "../types/api";
import { isMoneyIn, kindLabel, signedAmount } from "./entry-display";
import { openStatement, statementParams, useStatement } from "./statement";
import { monthSections, nextPage, type StatementPage } from "./statement-pages";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));

const item = (over: Partial<Transaction>): Transaction => ({
  id: "t",
  description: "x",
  amount: "10",
  type: "EXPENSE",
  transactionDate: "2026-12-05T00:00:00.000Z",
  ...over,
});
/** Intl puts a non-breaking space after "R$". */
const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("statement pages", () => {
  const page = (over: Partial<StatementPage>): StatementPage => ({
    month: "2026-12",
    items: [],
    nextCursor: null,
    previousMonth: null,
    ...over,
  });

  it("finishes the month before moving to the previous one", () => {
    expect(nextPage(page({ nextCursor: "c", previousMonth: "2026-11" }))).toEqual({
      month: "2026-12",
      cursor: "c",
    });
    expect(nextPage(page({ previousMonth: "2026-09" }))).toEqual({ month: "2026-09" });
    expect(nextPage(page({}))).toBeUndefined();
  });

  it("groups by month and keeps the header of an empty one", () => {
    const sections = monthSections([
      page({ month: "2026-12" }),
      page({ month: "2026-09", items: [item({ id: "a" })], nextCursor: "a" }),
      page({ month: "2026-09", items: [item({ id: "b" })] }),
    ]);
    expect(sections.map((section) => [section.month, section.data.length])).toEqual([
      ["2026-12", 0],
      ["2026-09", 2],
    ]);
  });

  it("splits the list of every month by the entry's own date", () => {
    const sections = monthSections([
      page({
        month: null,
        items: [item({ id: "a" }), item({ id: "b", transactionDate: "2026-11-30T00:00:00.000Z" })],
      }),
    ]);
    expect(sections.map((section) => section.month)).toEqual(["2026-12", "2026-11"]);
  });
});

describe("statement filters", () => {
  it("sends savings as a rule of their own, not as a type", () => {
    const params = (type: string) => statementParams({ scope: "mine", filters: { type } }, "");
    expect(params("SAVING")).toBe("scope=mine&kind=SAVING");
    expect(params("EXPENSE")).toBe("scope=mine&type=EXPENSE");
  });

  it("replaces what was filtered before", () => {
    openStatement("index", { filters: { type: "INCOME" }, month: "2026-10" });
    openStatement("sheet", { filters: { accountId: "a" }, scope: "family", month: "2026-12" });
    expect(useStatement.getState()).toMatchObject({
      scope: "family",
      month: "2026-12",
      filters: { accountId: "a" },
      search: "",
    });
    expect(useStatement.getState().filters.type).toBeUndefined();
  });
});

describe("entry signs and names", () => {
  it("shows a received transfer as money in", () => {
    const received = item({ type: "TRANSFER", transferDirection: "CREDIT" });
    expect(isMoneyIn(received)).toBe(true);
    expect(plain(signedAmount(received))).toBe("+ R$ 10,00");
    expect(plain(signedAmount(item({ type: "TRANSFER", transferDirection: "DEBIT" })))).toBe("- R$ 10,00");
  });

  it("shows an overdrawn opening balance as money out and zero without a sign", () => {
    const opening = { type: "OPENING_BALANCE" as const };
    expect(plain(signedAmount(item({ ...opening, transferDirection: "DEBIT" })))).toBe("- R$ 10,00");
    expect(plain(signedAmount(item({ ...opening, transferDirection: "CREDIT", amount: "0" })))).toBe("R$ 0,00");
  });

  it("never calls a transfer or an opening balance an expense", () => {
    expect(kindLabel(item({ type: "TRANSFER" }))).toBe("Transferência");
    expect(kindLabel(item({ type: "OPENING_BALANCE" }))).toBe("Saldo inicial");
    expect(kindLabel(item({ type: "EXPENSE", creditCardInvoiceId: "i" }))).toBe("Pagamento de fatura");
    expect(kindLabel(item({ creditCardInvoiceId: "i", installmentId: "p" }))).toBe("Compra no cartão");
  });
});
