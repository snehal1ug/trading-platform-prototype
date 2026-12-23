import { describe, expect, it } from "vitest";
import {
  BACKTEST_INSTRUMENTS,
  BACKTEST_STRATEGIES,
  buildLeaderboard,
  runSimulatedBacktest,
  type BacktestInstrument,
} from "./backtest";

describe("simulated backtest engine", () => {
  it("is deterministic for the same inputs", () => {
    const a = runSimulatedBacktest("max-pain-pin", "NIFTY");
    const b = runSimulatedBacktest("max-pain-pin", "NIFTY");
    expect(a.metrics.finalEquity).toBe(b.metrics.finalEquity);
    expect(a.equityCurve).toEqual(b.equityCurve);
  });

  it("produces five years of monthly equity points and coherent metrics", () => {
    const result = runSimulatedBacktest("straddle-pressure-short", "BANKNIFTY");
    expect(result.equityCurve).toHaveLength(61);
    expect(result.metrics.trades).toBeGreaterThan(0);
    expect(result.metrics.wins + result.metrics.losses).toBe(result.metrics.trades);
    expect(result.metrics.maxDrawdownPct).toBeGreaterThanOrEqual(0);
    expect(result.metrics.profitFactor).toBeGreaterThan(0);
    expect(Number.isFinite(result.metrics.sharpe)).toBe(true);
    expect(result.metrics.netReturnPct).toBeCloseTo(
      ((result.metrics.finalEquity - result.metrics.startEquity) / result.metrics.startEquity) * 100,
      6,
    );
  });

  it("varies results by instrument and strategy", () => {
    const nifty = runSimulatedBacktest("orb-15m", "NIFTY");
    const full = runSimulatedBacktest("orb-15m", "Full F&O");
    const other = runSimulatedBacktest("pivot-bounce", "NIFTY");
    expect(nifty.equityCurve).not.toEqual(full.equityCurve);
    expect(nifty.equityCurve).not.toEqual(other.equityCurve);
  });

  it("ranks every strategy in the leaderboard", () => {
    const rows = buildLeaderboard("NIFTY");
    expect(rows).toHaveLength(BACKTEST_STRATEGIES.length);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4, 5]);
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i - 1].sharpe).toBeGreaterThanOrEqual(rows[i].sharpe);
    }
    expect(Object.keys(BACKTEST_INSTRUMENTS)).toEqual(["NIFTY", "BANKNIFTY", "Full F&O"]);
  });

  it("rejects empty windows, invalid capital and unknown instruments with clear errors", () => {
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { years: 0 })).toThrow(/whole number between 1 and 10/);
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { years: -1 })).toThrow(/whole number between 1 and 10/);
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { years: Number.NaN })).toThrow(
      /whole number between 1 and 10/,
    );
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { years: 2.5 })).toThrow(/whole number between 1 and 10/);
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { startEquity: 0 })).toThrow(/positive number/);
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { startEquity: -500 })).toThrow(/positive number/);
    expect(() => runSimulatedBacktest("max-pain-pin", "NIFTY", { startEquity: Number.NaN })).toThrow(/positive number/);
    expect(() => runSimulatedBacktest("max-pain-pin", "DOGE" as BacktestInstrument)).toThrow(/Unknown backtest instrument/);
  });

  it("never emits NaN or Infinity in simulated metrics or equity points", () => {
    for (const instrument of Object.keys(BACKTEST_INSTRUMENTS) as BacktestInstrument[]) {
      for (const strategy of BACKTEST_STRATEGIES) {
        for (const years of [1, 3, 5, 10]) {
          const result = runSimulatedBacktest(strategy.id, instrument, { years });
          for (const [key, value] of Object.entries(result.metrics)) {
            expect(Number.isFinite(value), `${strategy.id}.${instrument}.${key} = ${value}`).toBe(true);
          }
          for (const point of result.equityCurve) {
            expect(Number.isFinite(point.equity)).toBe(true);
            expect(Number.isFinite(point.drawdownPct)).toBe(true);
          }
        }
      }
    }
  });
});
