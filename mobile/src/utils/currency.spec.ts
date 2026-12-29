import {
  balanceAfterOpening,
  isNegativeMoney,
  isZeroMoney,
  withSign,
  formatCurrency,
  maskMoneyDigits,
  MONEY_MAX_TEXT,
  parseCurrencyInput,
} from "./currency";

describe("currency helpers", () => {
  it("parses a Brazilian digit stream into decimal text", () => {
    expect(parseCurrencyInput("R$ 1.234,56")).toBe("1234.56");
  });

  it("hides sensitive values consistently", () => {
    expect(formatCurrency("8420.50", true)).toBe("••••••••");
  });
});

describe("maskMoneyDigits", () => {
  it("fills digits in from the cents as the person types", () => {
    expect(maskMoneyDigits("1")).toEqual({ display: "0,01", value: "0.01" });
    expect(maskMoneyDigits("0,012")).toEqual({ display: "0,12", value: "0.12" });
    expect(maskMoneyDigits("0,123")).toEqual({ display: "1,23", value: "1.23" });
    expect(maskMoneyDigits("1.234,567")).toEqual({ display: "12.345,67", value: "12345.67" });
  });

  it("goes back one digit on backspace", () => {
    expect(maskMoneyDigits("1,2")).toEqual({ display: "0,12", value: "0.12" });
  });

  it("is empty when there is nothing but zeros", () => {
    expect(maskMoneyDigits("0,0")).toEqual({ display: "", value: "" });
    expect(maskMoneyDigits("")).toEqual({ display: "", value: "" });
  });

  it("stops at 17 digits, the most the database holds", () => {
    const result = maskMoneyDigits("123456789012345678901");
    expect(result.value).toBe("123456789012345.67");
    expect(result.display).toBe("123.456.789.012.345,67");
    expect(result.display.length).toBeLessThanOrEqual(MONEY_MAX_TEXT);
  });
});

describe("overdrawn balances", () => {
  it("keeps the sign apart from the digits and puts it back", () => {
    expect(withSign("150.00", true)).toBe("-150.00");
    expect(withSign("-150.00", true)).toBe("-150.00");
    expect(withSign("-150.00", false)).toBe("150.00");
    expect(withSign("0.00", true)).toBe("0.00");
    expect(withSign("", true)).toBe("");
  });

  it("recognises negative and zero amounts", () => {
    expect(isNegativeMoney("-0.01")).toBe(true);
    expect(isNegativeMoney("-0.00")).toBe(false);
    expect(isNegativeMoney(null)).toBe(false);
    expect(isZeroMoney("0")).toBe(true);
    expect(isZeroMoney("0.0100")).toBe(false);
  });

  it("moves the current balance only by the change in the opening one", () => {
    expect(balanceAfterOpening("700", "1000", "1200.00")).toBe("900.00");
    expect(balanceAfterOpening("-150", "-150", "50.00")).toBe("50.00");
    expect(balanceAfterOpening("30.10", "0", "-150.00")).toBe("-119.90");
  });
});
