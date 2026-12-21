import { describe, expect, it } from "vitest";
import {
  atmStrike,
  blackScholes,
  decayCurve,
  expiryAlerts,
  impliedVolatility,
  maxPain,
  oiWalls,
  painAt,
  pcr,
  pivots,
  predictExpiryBias,
  riskReward,
  straddleStrangle,
  type ChainRow,
} from "./optionsMath";
import { classifyBuildup } from "./buildup";

const CHAIN: ChainRow[] = [
  { strike: 100, callOI: 100, putOI: 900, callLTP: 12, putLTP: 2 },
  { strike: 110, callOI: 800, putOI: 500, callLTP: 6, putLTP: 6 },
  { strike: 120, callOI: 900, putOI: 100, callLTP: 2, putLTP: 12 },
];

describe("maxPain / PCR / pivots / riskReward", () => {
  it("finds the strike with minimum writer pain", () => {
    expect(maxPain(CHAIN)).toBe(110);
    expect(painAt(CHAIN, 110)).toBeLessThan(painAt(CHAIN, 100));
  });

  it("computes PCR and handles zero call OI", () => {
    expect(pcr(1400, 1800)).toBeCloseTo(1400 / 1800, 5);
    expect(pcr(100, 0)).toBe(0);
  });

  it("computes classic floor pivots", () => {
    const p = pivots(110, 90, 100);
    expect(p.p).toBeCloseTo(100, 5);
    expect(p.r1).toBeCloseTo(110, 5);
    expect(p.s1).toBeCloseTo(90, 5);
    expect(p.r2).toBeCloseTo(120, 5);
    expect(p.s2).toBeCloseTo(80, 5);
    expect(p.r3).toBeCloseTo(130, 5);
    expect(p.s3).toBeCloseTo(70, 5);
  });

  it("computes risk:reward and win-rate needed", () => {
    const r = riskReward(100, 95, 110);
    expect(r.risk).toBe(5);
    expect(r.reward).toBe(10);
    expect(r.rr).toBe(2);
    expect(r.winRateNeeded).toBeCloseTo(33.333, 2);
    expect(riskReward(100, 100, 110).rr).toBe(0);
  });
});

describe("chain helpers", () => {
  it("finds ATM strike", () => {
    expect(atmStrike(CHAIN, 108)).toBe(110);
    expect(atmStrike([], 100)).toBe(0);
  });

  it("prices straddle and strangle with breakevens", () => {
    const s = straddleStrangle(CHAIN, 108);
    expect(s).not.toBeNull();
    expect(s!.atmStrike).toBe(110);
    expect(s!.straddlePremium).toBe(12);
    expect(s!.straddleBreakevenLow).toBe(98);
    expect(s!.straddleBreakevenHigh).toBe(122);
    expect(s!.putStrike).toBe(100);
    expect(s!.callStrike).toBe(120);
    expect(s!.stranglePremium).toBe(4);
    expect(s!.strangleBreakevenLow).toBe(96);
    expect(s!.strangleBreakevenHigh).toBe(124);
    expect(straddleStrangle([], 100)).toBeNull();
  });

  it("returns top OI walls", () => {
    const walls = oiWalls(CHAIN, 1);
    expect(walls.callWalls[0]).toEqual({ strike: 120, oi: 900 });
    expect(walls.putWalls[0]).toEqual({ strike: 100, oi: 900 });
  });
});

describe("Black-Scholes Greeks", () => {
  it("prices ATM call/put near parity and matches put-call parity", () => {
    const call = blackScholes({ spot: 100, strike: 100, daysToExpiry: 30, iv: 20, rate: 0.065, type: "CE" });
    const put = blackScholes({ spot: 100, strike: 100, daysToExpiry: 30, iv: 20, rate: 0.065, type: "PE" });
    expect(call.price).toBeGreaterThan(0);
    expect(put.price).toBeGreaterThan(0);
    // C - P = S - K e^(-rT)
    const T = 30 / 365;
    expect(call.price - put.price).toBeCloseTo(100 - 100 * Math.exp(-0.065 * T), 6);
    expect(call.delta).toBeGreaterThan(0.5);
    expect(put.delta).toBeLessThan(0);
    expect(call.gamma).toBeCloseTo(put.gamma, 8);
    expect(call.theta).toBeLessThan(0);
    expect(call.vega).toBeGreaterThan(0);
  });

  it("recovers implied volatility via bisection", () => {
    const target = blackScholes({ spot: 100, strike: 105, daysToExpiry: 45, iv: 18, type: "CE" }).price;
    const iv = impliedVolatility(target, { spot: 100, strike: 105, daysToExpiry: 45, type: "CE" });
    expect(iv).not.toBeNull();
    expect(iv!).toBeCloseTo(18, 2);
    expect(impliedVolatility(0, { spot: 100, strike: 105, daysToExpiry: 45, type: "CE" })).toBeNull();
  });
});

describe("expiry prediction, decay and alerts", () => {
  it("predicts upward bias when spot is below max pain with momentum", () => {
    const p = predictExpiryBias({
      spot: 95,
      maxPainStrike: 100,
      pcrValue: 1.3,
      straddlePremium: 5,
      support: 90,
      resistance: 110,
      momentumPct: 0.5,
    });
    expect(p.bias).toBe("Bullish");
    expect(p.expectedMoveLow).toBe(90);
    expect(p.expectedMoveHigh).toBe(100);
    expect(p.reasons.length).toBeGreaterThan(0);
  });

  it("predicts sideways when signals cancel out", () => {
    const p = predictExpiryBias({
      spot: 100,
      maxPainStrike: 100,
      pcrValue: 1,
      straddlePremium: 3,
      support: 98,
      resistance: 102,
      momentumPct: 0,
    });
    expect(p.bias).toBe("Sideways");
  });

  it("produces a monotonic decay curve ending at zero", () => {
    const curve = decayCurve(100, 2, 4);
    expect(curve[0].estPremium).toBeCloseTo(100, 6);
    expect(curve[curve.length - 1].estPremium).toBeCloseTo(0, 6);
    for (let i = 1; i < curve.length; i += 1) {
      expect(curve[i].estPremium).toBeLessThanOrEqual(curve[i - 1].estPremium);
    }
  });

  it("produces entry/stop alerts", () => {
    const alerts = expiryAlerts({ spot: 105, maxPainStrike: 100, straddlePremium: 4, support: 98, resistance: 112 });
    expect(alerts.some((a) => a.kind === "entry")).toBe(true);
    expect(alerts.some((a) => a.kind === "stop")).toBe(true);
    expect(expiryAlerts({ spot: 0, maxPainStrike: 100, straddlePremium: 4, support: 98, resistance: 112 })).toEqual([]);
  });
});

describe("buildup classification", () => {
  it("classifies the four price/OI combinations", () => {
    expect(classifyBuildup(1.2, 3)).toBe("Long Buildup");
    expect(classifyBuildup(-1.2, 3)).toBe("Short Buildup");
    expect(classifyBuildup(-1.2, -3)).toBe("Long Covering");
    expect(classifyBuildup(1.2, -3)).toBe("Short Covering");
    expect(classifyBuildup(0, 0)).toBe("Neutral");
  });
});
