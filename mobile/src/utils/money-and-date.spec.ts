import {
  parseMoneyInput,
  subtractMoney,
  sumMoney,
  toMoneyInput,
} from "./currency";
import {
  defaultDateIn,
  formatDay,
  isRealDate,
  lastDayOf,
  localDate,
  monthLabel,
  shiftMonth,
} from "./date";

describe("parseMoneyInput", () => {
  it.each([
    ["1.500,00", "1500.00"],
    ["1500", "1500.00"],
    ["1,5", "1.50"],
    ["80", "80.00"],
    ["1.500", "1500.00"],
    ["12.5", "12.50"],
    ["R$ 2.345.678,9", "2345678.90"],
    ["0,05", "0.05"],
    ["007", "7.00"],
  ])("reads %s as %s", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });
  it("returns empty for no digits and absurd sizes", () => {
    expect(parseMoneyInput("")).toBe("");
    expect(parseMoneyInput("abc")).toBe("");
    expect(parseMoneyInput("1".repeat(16))).toBe("");
  });
  it("round-trips through the field format", () => {
    expect(toMoneyInput("1500.5")).toBe("1.500,50");
    expect(parseMoneyInput(toMoneyInput("1234567.89"))).toBe("1234567.89");
    expect(toMoneyInput("")).toBe("");
  });
});

describe("sumMoney", () => {
  it("adds in cents without float drift", () => {
    expect(sumMoney(["0.10", "0.20"])).toBe("0.30");
    expect(sumMoney(["1.500,00", "80", null, undefined, ""])).toBe("1580.00");
    expect(sumMoney([])).toBe("0.00");
  });
});

describe("dates", () => {
  it("formats the local calendar date, not UTC", () => {
    expect(localDate(new Date(2026, 11, 5, 23, 30))).toBe("2026-12-05");
  });
  it("moves one month at a time across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-03", 0)).toBe("2026-03");
  });
  it("labels months in Portuguese", () => {
    expect(monthLabel("2026-03")).toBe("Março de 2026");
    expect(lastDayOf("2028-02")).toBe("2028-02-29");
    expect(formatDay("2026-12-05")).toBe("05/12");
  });
  it("validates real dates only", () => {
    expect(isRealDate("2026-02-28")).toBe(true);
    expect(isRealDate("2026-02-31")).toBe(false);
    expect(isRealDate("05/12/2026")).toBe(false);
  });
  it("defaults to the first day for months other than the current one", () => {
    expect(defaultDateIn("1999-01")).toBe("1999-01-01");
    expect(defaultDateIn(localDate().slice(0, 7))).toBe(localDate());
  });
});

describe("subtractMoney", () => {
  it("subtracts exactly and keeps the sign", () => {
    expect(subtractMoney("3000.10", "50.30", "200")).toBe("2749.80");
    expect(subtractMoney("10", "10.01")).toBe("-0.01");
    expect(subtractMoney("0.30", "0.10", "0.20")).toBe("0.00");
  });
});
