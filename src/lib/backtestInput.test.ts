import { describe, expect, it } from "vitest";
import { validateRealBacktestInput, type RealBacktestRawInput } from "./backtestInput";

const valid: RealBacktestRawInput = {
  instrument: "NIFTY",
  strategyId: "all",
  years: "5",
  startEquity: "1000000",
  brokeragePerTrade: "50",
  slippageBps: "5",
};

describe("real backtest input validation", () => {
  it("parses valid form values into numbers", () => {
    const { values, errors } = validateRealBacktestInput(valid);
    expect(errors).toEqual({});
    expect(values).toEqual({
      instrument: "NIFTY",
      strategyId: "all",
      years: 5,
      startEquity: 1_000_000,
      brokeragePerTrade: 50,
      slippageBps: 5,
    });
  });

  it("rejects blank fields instead of coercing them to zero", () => {
    const { values, errors } = validateRealBacktestInput({
      instrument: "NIFTY",
      strategyId: "all",
      years: "",
      startEquity: "   ",
      brokeragePerTrade: "",
      slippageBps: "",
    });
    expect(values).toBeNull();
    expect(errors.years).toMatch(/Enter a backtest window/);
    expect(errors.startEquity).toMatch(/Enter starting capital/);
    expect(errors.brokeragePerTrade).toMatch(/Enter brokerage/);
    expect(errors.slippageBps).toMatch(/Enter slippage/);
  });

  it("rejects out-of-range, fractional, non-numeric and unknown options", () => {
    const cases: Array<[Partial<RealBacktestRawInput>, keyof RealBacktestRawInput, RegExp]> = [
      [{ years: "0" }, "years", /between 1 and 10/],
      [{ years: "11" }, "years", /between 1 and 10/],
      [{ years: "2.5" }, "years", /whole number/],
      [{ years: "abc" }, "years", /must be a number/],
      [{ years: "Infinity" }, "years", /must be a number/],
      [{ startEquity: "9999" }, "startEquity", /at least ₹10,000/],
      [{ startEquity: "abc" }, "startEquity", /valid number/],
      [{ brokeragePerTrade: "-1" }, "brokeragePerTrade", /between ₹0 and ₹10,000/],
      [{ brokeragePerTrade: "10001" }, "brokeragePerTrade", /between ₹0 and ₹10,000/],
      [{ slippageBps: "-1" }, "slippageBps", /between 0 and 500/],
      [{ slippageBps: "501" }, "slippageBps", /between 0 and 500/],
      [{ instrument: "DOGE" }, "instrument", /supported instrument/],
      [{ strategyId: "bogus" }, "strategyId", /supported backtest strategy/],
    ];
    for (const [patch, field, message] of cases) {
      const { values, errors } = validateRealBacktestInput({ ...valid, ...patch });
      expect(values).toBeNull();
      expect(errors[field]).toMatch(message);
    }
  });

  it("accepts inclusive boundaries and zero-cost inputs", () => {
    const min = validateRealBacktestInput({
      ...valid,
      instrument: "Full F&O",
      strategyId: "orb-15m",
      years: "1",
      startEquity: "10000",
      brokeragePerTrade: "0",
      slippageBps: "0",
    });
    expect(min.errors).toEqual({});
    expect(min.values?.years).toBe(1);
    expect(min.values?.startEquity).toBe(10_000);

    const max = validateRealBacktestInput({
      ...valid,
      years: "10",
      brokeragePerTrade: "10000",
      slippageBps: "500",
    });
    expect(max.errors).toEqual({});
    expect(max.values?.years).toBe(10);
  });
});
