import { formatCurrency, parseCurrencyInput } from "./currency";

describe("currency helpers", () => {
  it("parses a Brazilian digit stream into decimal text", () => {
    expect(parseCurrencyInput("R$ 1.234,56")).toBe("1234.56");
  });

  it("hides sensitive values consistently", () => {
    expect(formatCurrency("8420.50", true)).toBe("••••••••");
  });
});
