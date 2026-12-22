import { describe, expect, it } from "vitest";
import { tradesToCsv } from "./tradeCsv";
import type { TradeLog } from "../types/trade";

const sample: TradeLog = {
  id: "trd_1",
  source: "AI",
  symbol: "NIFTY",
  timeframe: "15m",
  side: "Buy",
  qty: 75,
  entry: 100,
  exit: 120,
  stopLoss: 95,
  target: 110,
  target2: 120,
  target3: 130,
  tightSl: 97,
  trailingSl: 102,
  rr: 2,
  setup: "Max Pain Bounce",
  setupView: "Bullish",
  logic: "Spot below max pain, put wall support",
  note: 'note, with "quotes"',
  trigger: "Retest VWAP",
  warning: "Theta decay",
  planA: "Book 50% at T1",
  planB: "Exit on SL",
  ifPlan: "Flip below S1",
  takeaway: "Trail worked",
  logicalEntry: "Above max pain",
  exitReason: "Target hit",
  dedupeKey: "NIFTY|15m|Buy|100|setup",
  status: "closed",
  pnl: 1500,
  createdAt: "2026-12-22T00:00:00.000Z",
};

describe("tradesToCsv", () => {
  it("exports every required trade-log field in the header", () => {
    const [header] = tradesToCsv([sample]).split("\n");
    for (const label of [
      "Instrument",
      "View/Setup",
      "Side",
      "Timeframe",
      "Entry",
      "SL",
      "Tight SL",
      "Trailing SL",
      "Target 1",
      "Target 2",
      "Target 3",
      "R:R",
      "Trigger",
      "Warning",
      "Plan A",
      "Plan B",
      "If-Plan",
      "Takeaway",
      "Logical Entry",
      "Setup View",
      "Logic",
      "Status",
      "Exit Reason",
      "PnL",
    ]) {
      expect(header).toContain(label);
    }
  });

  it("escapes commas and quotes correctly", () => {
    const csv = tradesToCsv([sample]);
    expect(csv).toContain('"note, with ""quotes"""');
    expect(csv.split("\n")).toHaveLength(2);
    expect(csv).toContain("Target hit");
    expect(csv).toContain("1500");
  });

  it("handles an empty list with just a header row", () => {
    const csv = tradesToCsv([]);
    expect(csv.split("\n")).toHaveLength(1);
    expect(csv).toContain("Instrument");
  });
});
