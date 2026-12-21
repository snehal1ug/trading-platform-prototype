import { describe, expect, it } from "vitest";
import { BACKTEST_INSTRUMENTS, BACKTEST_STRATEGIES, buildLeaderboard, runSimulatedBacktest } from "./backtest";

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
});
