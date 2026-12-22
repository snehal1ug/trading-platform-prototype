import { describe, expect, it } from "vitest";
import { validatePineSyntax } from "./pine";
import { PINE_SCRIPTS } from "../data/market";

describe("validatePineSyntax", () => {
  it("accepts every built-in library script (including required scripts)", () => {
    for (const script of PINE_SCRIPTS) {
      expect(validatePineSyntax(script.code), script.title).toEqual([]);
    }
    const required = [
      "EMA 9/21 + RSI + VWAP",
      "Supertrend + ATR",
      "Opening Range Breakout",
      "RSI Divergence",
      "Position Size Calculator",
    ];
    for (const title of required) {
      expect(PINE_SCRIPTS.some((script) => script.title === title), title).toBe(true);
    }
  });

  it("rejects empty scripts", () => {
    expect(validatePineSyntax("  ")).toEqual(["Script is empty."]);
  });

  it("requires //@version=5 and a declaration", () => {
    const errors = validatePineSyntax("plot(close)");
    expect(errors.some((item) => item.includes("//@version=5"))).toBe(true);
    expect(errors.some((item) => item.includes("indicator()"))).toBe(true);
  });

  it("flags v4 study() and tabs", () => {
    const errors = validatePineSyntax('//@version=5\nstudy("Old")\n\tplot(close)');
    expect(errors.some((item) => item.includes("study()"))).toBe(true);
    expect(errors.some((item) => item.includes("Tabs"))).toBe(true);
  });

  it("flags unbalanced brackets", () => {
    const errors = validatePineSyntax("//@version=5\nindicator(\"X\"\nplot(close)");
    expect(errors.some((item) => item.includes("parentheses"))).toBe(true);
  });
});
