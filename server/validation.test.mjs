import { describe, expect, it } from "vitest";
import {
  computePnl,
  mapBrokerRow,
  sanitizeAgentPatch,
  validateBrokerPatch,
  validateCloseInput,
  validateTestRunInput,
  validateTradeInput,
} from "./validation.mjs";

const validTrade = {
  source: "Manual",
  symbol: "nifty",
  timeframe: "15m",
  side: "Buy",
  qty: 75,
  entry: 100,
  stopLoss: 96,
  target: 110,
};

describe("trade validation", () => {
  it("normalises a valid Buy trade", () => {
    const trade = validateTradeInput(validTrade);
    expect(trade.symbol).toBe("NIFTY");
    expect(trade.entryPrice).toBe(100);
    expect(trade.takeProfit).toBe(110);
    expect(trade.stopLoss).toBe(96);
  });

  it("rejects wrong-side stop loss and target", () => {
    expect(() => validateTradeInput({ ...validTrade, stopLoss: 104 })).toThrow(/BELOW entry/);
    expect(() => validateTradeInput({ ...validTrade, target: 95 })).toThrow(/ABOVE entry/);
    expect(() => validateTradeInput({ ...validTrade, side: "Sell", stopLoss: 96 })).toThrow(/ABOVE entry/);
    expect(() => validateTradeInput({ ...validTrade, side: "Sell", stopLoss: 104, target: 110 })).toThrow(/BELOW entry/);
  });

  it("rejects non-positive qty and prices", () => {
    expect(() => validateTradeInput({ ...validTrade, qty: 0 })).toThrow();
    expect(() => validateTradeInput({ ...validTrade, entry: -1 })).toThrow();
    expect(() => validateTradeInput({ ...validTrade, stopLoss: 0 })).toThrow();
  });

  it("enforces the risk percentage limit and hard cap", () => {
    expect(() => validateTradeInput({ ...validTrade, stopLoss: 90 })).toThrow(/exceeds/);
    expect(validateTradeInput({ ...validTrade, stopLoss: 90, maxRiskPct: 10 }).stopLoss).toBe(90);
    expect(() => validateTradeInput({ ...validTrade, stopLoss: 60, maxRiskPct: 50 })).toThrow();
  });

  it("rejects secrets in trade payloads", () => {
    expect(() => validateTradeInput({ ...validTrade, apiKey: "x" })).toThrow(/must not contain API keys/);
  });

  it("accepts the full extended trade-log field set", () => {
    const trade = validateTradeInput({
      ...validTrade,
      target2: 120,
      target3: 130,
      tightSl: 97,
      trailingSl: 102,
      trigger: "Retest VWAP",
      warning: "Theta decay",
      planA: "Book 50% at T1",
      planB: "Exit on SL",
      ifPlan: "Flip below S1",
      takeaway: "Trail worked",
      logicalEntry: "Above max pain",
      dedupeKey: "NIFTY|15m|Buy|100|max pain bounce",
    });
    expect(trade.target2).toBe(120);
    expect(trade.target3).toBe(130);
    expect(trade.tightSl).toBe(97);
    expect(trade.trailingSl).toBe(102);
    expect(trade.trigger).toBe("Retest VWAP");
    expect(trade.warning).toBe("Theta decay");
    expect(trade.planA).toBe("Book 50% at T1");
    expect(trade.planB).toBe("Exit on SL");
    expect(trade.ifPlan).toBe("Flip below S1");
    expect(trade.takeaway).toBe("Trail worked");
    expect(trade.logicalEntry).toBe("Above max pain");
    expect(trade.rr).toBe(2.5);
    expect(trade.dedupeKey).toBe("NIFTY|15m|Buy|100|max pain bounce");
    expect(validateCloseInput({ exitPrice: 120, exitReason: "Target hit" }).exitReason).toBe("Target hit");
  });

  it("validates close price and computes P&L by side", () => {
    expect(validateCloseInput({ exitPrice: 120 }).exitPrice).toBe(120);
    expect(() => validateCloseInput({ exitPrice: 0 })).toThrow();
    expect(computePnl({ side: "Buy", entryPrice: 100, exitPrice: 120, qty: 75 })).toBe(1500);
    expect(computePnl({ side: "Sell", entryPrice: 100, exitPrice: 90, qty: 75 })).toBe(750);
    expect(computePnl({ side: "Buy", entryPrice: 100, exitPrice: 90, qty: 75 })).toBe(-750);
  });
});

describe("broker settings validation", () => {
  it("keeps read-only locked and orders fetch off", () => {
    expect(validateBrokerPatch({ primaryBroker: "upstox" })).toEqual({ primaryBroker: "upstox" });
    expect(() => validateBrokerPatch({ readOnly: false })).toThrow(/LOCKED/);
    expect(() => validateBrokerPatch({ fetchOrders: true })).toThrow(/locked off/);
    expect(() => validateBrokerPatch({ primaryBroker: "unknown" })).toThrow();
  });

  it("maps database row to API shape", () => {
    const mapped = mapBrokerRow({
      primary_broker: "upstox",
      backup_broker: "dhan",
      read_only: 1,
      connected_brokers: '["upstox"]',
      fetch_quotes: 1,
      fetch_option_chain: 1,
      fetch_holdings: 1,
      fetch_positions: 1,
      fetch_orders: 0,
    });
    expect(mapped.readOnly).toBe(true);
    expect(mapped.backupBroker).toBe("dhan");
    expect(mapped.connectedBrokers).toEqual(["upstox"]);
    expect(mapped.fetch.orders).toBe(false);
  });
});

describe("agent settings validation", () => {
  it("accepts connections without secrets", () => {
    const patch = sanitizeAgentPatch({
      provider: "gemini",
      model: "gemini-2.5-flash",
      fallbackChain: ["gemini-2.5-pro"],
      connections: [
        {
          id: "c1",
          providerId: "gemini",
          label: "Gemini primary",
          baseUrl: "https://generativelanguage.googleapis.com/v1beta",
          model: "gemini-2.5-flash",
          fallbackModels: ["gemini-2.5-pro"],
          status: "idle",
        },
      ],
    });
    expect(patch.connections[0].model).toBe("gemini-2.5-flash");
  });

  it("rejects API keys anywhere in agent settings", () => {
    expect(() => sanitizeAgentPatch({ apiKey: "abc" })).toThrow(/must not contain API keys/);
    expect(() =>
      sanitizeAgentPatch({
        connections: [
          {
            id: "c1",
            providerId: "gemini",
            label: "Gemini",
            baseUrl: "https://example.com/v1",
            model: "m1",
            apiKey: "secret",
          },
        ],
      }),
    ).toThrow(/must not contain API keys/);
  });
});

describe("test run validation", () => {
  it("validates a model-simulated run", () => {
    const run = validateTestRunInput({
      name: "Max Pain Pin · NIFTY",
      instrument: "NIFTY",
      strategy: "Max Pain Pin",
      dataSource: "Model-simulated (no bhavcopy loaded)",
      years: 5,
      trades: 360,
      winRate: 58.5,
      netReturn: 42.1,
      cagr: 7.3,
      maxDd: 12.4,
      profitFactor: 1.4,
      sharpe: 1.1,
      testReturn: 72,
      verdict: "Pass (simulated)",
      notes: "Model-simulated run — not real historical performance.",
    });
    expect(run.instrument).toBe("NIFTY");
    expect(run.years).toBe(5);
  });

  it("rejects bad instrument and out-of-range metrics", () => {
    expect(() =>
      validateTestRunInput({ name: "x", instrument: "DOGE", strategy: "s", dataSource: "d", years: 5 }),
    ).toThrow(/instrument/);
    expect(() =>
      validateTestRunInput({ name: "x", instrument: "NIFTY", strategy: "s", dataSource: "d", years: 50 }),
    ).toThrow();
  });
});
