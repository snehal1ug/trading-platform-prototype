import { describe, expect, it } from "vitest";
import { extractCsvFromBuffer, normalizeVaultFetchRequest, todayInIndia } from "./vaultFetch.mjs";

describe("vault fetch request validation", () => {
  it("uses the India calendar date and defaults to today's F&O file", () => {
    // 20:00 UTC on 2 Jan is 01:30 IST on 3 Jan.
    expect(todayInIndia(new Date("2025-01-02T20:00:00Z"))).toBe("2025-01-03");
    expect(todayInIndia(new Date("2025-01-02T18:20:00Z"))).toBe("2025-01-02");
    expect(normalizeVaultFetchRequest({}, { now: new Date("2025-01-02T12:00:00Z") })).toEqual({
      date: "2025-01-02",
      kind: "fno",
      kinds: ["fno"],
      force: false,
    });
  });

  it("expands both datasets and validates kind, date and force", () => {
    const now = { now: new Date("2025-01-02T12:00:00Z") };
    expect(normalizeVaultFetchRequest({ kind: "both", date: "2025-01-02" }, now)).toMatchObject({
      kind: "both",
      kinds: ["fno", "cash"],
    });
    expect(normalizeVaultFetchRequest({ kind: "cash", force: true }, now)).toMatchObject({
      kind: "cash",
      kinds: ["cash"],
      force: true,
    });
    expect(normalizeVaultFetchRequest({ force: "yes" }, now).force).toBe(false);
    expect(() => normalizeVaultFetchRequest({ kind: "all" }, now)).toThrow(/fno, cash or both/);
    expect(() => normalizeVaultFetchRequest({ date: "2025-02-30" }, now)).toThrow(/valid calendar date/);
    expect(() => normalizeVaultFetchRequest({ date: "02/01/2025" }, now)).toThrow(/YYYY-MM-DD/);
    expect(() => normalizeVaultFetchRequest({ date: "2025-01-05" }, now)).toThrow(/future/);
  });

  it("extracts CSV text from a plain buffer", () => {
    expect(extractCsvFromBuffer(Buffer.from("a,b\n1,2\n"), "sample.csv")).toContain("1,2");
  });
});
