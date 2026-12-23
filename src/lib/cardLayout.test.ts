import { describe, expect, it } from "vitest";
import { isDefaultLayout, parseCardLayoutMap } from "./cardLayout";

describe("card layout persistence helpers", () => {
  it("returns an empty map for missing or malformed storage payloads", () => {
    expect(parseCardLayoutMap(null)).toEqual({});
    expect(parseCardLayoutMap("")).toEqual({});
    expect(parseCardLayoutMap("not json")).toEqual({});
    expect(parseCardLayoutMap("[]")).toEqual({});
    expect(parseCardLayoutMap("42")).toEqual({});
    expect(parseCardLayoutMap('{"card": "minimized"}')).toEqual({});
  });

  it("keeps only cards with minimized or maximized state", () => {
    const parsed = parseCardLayoutMap(
      JSON.stringify({
        "option-chain": { minimized: false, maximized: true },
        "risk-reward": { minimized: true, maximized: false },
        "max-pain": { minimized: false, maximized: false },
        "bad-entry": ["minimized"],
      }),
    );
    expect(parsed).toEqual({
      "option-chain": { minimized: false, maximized: true },
      "risk-reward": { minimized: true, maximized: false },
    });
  });

  it("treats non-boolean flags as false and identifies default layout", () => {
    expect(parseCardLayoutMap('{"greeks-watcher":{"minimized":"yes","maximized":1}}')).toEqual({});
    expect(parseCardLayoutMap('{"greeks-watcher":{"minimized":"yes","maximized":true}}')).toEqual({
      "greeks-watcher": { minimized: false, maximized: true },
    });
    expect(isDefaultLayout({ minimized: false, maximized: false })).toBe(true);
    expect(isDefaultLayout({ minimized: true, maximized: false })).toBe(false);
    expect(isDefaultLayout({ minimized: false, maximized: true })).toBe(false);
  });
});
