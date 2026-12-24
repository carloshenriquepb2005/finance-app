import { periodProblem, presetPeriod } from "./export-period";

describe("export periods", () => {
  it("uses the month open in the sheet", () => {
    expect(presetPeriod("sheetMonth", "2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(presetPeriod("previousMonth", "2026-01")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });

  it("ends the last N months with the sheet month", () => {
    expect(presetPeriod("last3", "2026-12")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(presetPeriod("last12", "2026-03")).toEqual({ from: "2025-04-01", to: "2026-03-31" });
  });

  it("runs this year until today", () => {
    expect(presetPeriod("thisYear", "2026-05", "2026-12-24")).toEqual({ from: "2026-01-01", to: "2026-12-24" });
  });

  it("refuses inverted or longer than two years", () => {
    expect(periodProblem({ from: "2026-12-10", to: "2026-12-01" })).toBe("order");
    expect(periodProblem({ from: "2024-01-01", to: "2026-12-31" })).toBe("length");
    expect(periodProblem({ from: "2025-01-01", to: "2026-12-31" })).toBeNull();
  });
});
