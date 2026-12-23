import { describe, expect, it } from "vitest";
import { isWeekendIsoDate, todayInIndia, validateVaultFetchInput } from "./vaultFetch";

describe("Data Vault fetch form validation", () => {
  it("computes the India calendar date across UTC boundaries", () => {
    expect(todayInIndia(new Date("2025-01-02T20:00:00Z"))).toBe("2025-01-03");
    expect(todayInIndia(new Date("2025-01-02T18:20:00Z"))).toBe("2025-01-02");
  });

  it("accepts past/today dates and all three datasets", () => {
    const now = new Date("2025-01-03T12:00:00Z");
    expect(validateVaultFetchInput({ date: "2025-01-02", kind: "both" }, { now })).toEqual({
      values: { date: "2025-01-02", kind: "both" },
      errors: {},
    });
    expect(validateVaultFetchInput({ date: "2025-01-03", kind: "cash" }, { now }).values).toEqual({
      date: "2025-01-03",
      kind: "cash",
    });
  });

  it("rejects blank, malformed, impossible and future dates", () => {
    const now = new Date("2025-01-03T12:00:00Z");
    expect(validateVaultFetchInput({ date: "", kind: "fno" }, { now }).errors.date).toMatch(/Choose a trade date/);
    expect(validateVaultFetchInput({ date: "02/01/2025", kind: "fno" }, { now }).errors.date).toMatch(/YYYY-MM-DD/);
    expect(validateVaultFetchInput({ date: "2025-02-30", kind: "fno" }, { now }).errors.date).toMatch(/valid calendar/);
    expect(validateVaultFetchInput({ date: "2025-01-04", kind: "fno" }, { now }).errors.date).toMatch(/future/);
    expect(validateVaultFetchInput({ date: "2025-01-02", kind: "all" }, { now }).errors.kind).toMatch(/Choose F&O/);
  });

  it("detects weekends in India", () => {
    expect(isWeekendIsoDate("2025-01-04")).toBe(true);
    expect(isWeekendIsoDate("2025-01-05")).toBe(true);
    expect(isWeekendIsoDate("2025-01-03")).toBe(false);
    expect(isWeekendIsoDate("bad")).toBe(false);
    expect(isWeekendIsoDate("2025-02-30")).toBe(false);
  });
});
