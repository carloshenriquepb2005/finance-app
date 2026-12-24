import {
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
