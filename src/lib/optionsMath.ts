import { formatINR } from "./format";

export function maxPain(chain: { strike: number; callOI: number; putOI: number }[]) {
  let best = chain[0]?.strike ?? 0;
  let bestPain = Infinity;
  for (const s of chain) {
    let pain = 0;
    for (const r of chain) {
      pain += Math.max(0, s.strike - r.strike) * r.callOI + Math.max(0, r.strike - s.strike) * r.putOI;
    }
    if (pain < bestPain) {
      bestPain = pain;
      best = s.strike;
    }
  }
  return best;
}

export function painAt(chain: { strike: number; callOI: number; putOI: number }[], targetStrike: number) {
  let pain = 0;
  for (const r of chain) {
    pain += Math.max(0, targetStrike - r.strike) * r.callOI + Math.max(0, r.strike - targetStrike) * r.putOI;
  }
  return pain;
}

export function pcr(putOI: number, callOI: number) {
  return callOI ? putOI / callOI : 0;
}

export function pivots(h: number, l: number, c: number) {
  const p = (h + l + c) / 3;
  return {
    p,
    r1: 2 * p - l,
    s1: 2 * p - h,
    r2: p + (h - l),
    s2: p - (h - l),
    r3: h + 2 * (p - l),
    s3: l - 2 * (h - p),
  };
}

export function riskReward(entry: number, sl: number, target: number) {
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(target - entry);
  return {
    risk,
    reward,
    rr: risk ? reward / risk : 0,
    winRateNeeded: risk + reward ? (risk / (risk + reward)) * 100 : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Option chain helpers                                                */
/* ------------------------------------------------------------------ */

export interface ChainRow {
  strike: number;
  callOI: number;
  putOI: number;
  callLTP: number;
  putLTP: number;
  callIV?: number;
  putIV?: number;
}

export function atmStrike(chain: ChainRow[], spot: number): number {
  if (!chain.length) return 0;
  return chain.reduce((best, row) => (Math.abs(row.strike - spot) < Math.abs(best.strike - spot) ? row : best)).strike;
}

export function oiWalls(chain: ChainRow[], count = 3) {
  const callWalls = [...chain]
    .sort((a, b) => b.callOI - a.callOI)
    .slice(0, count)
    .map((row) => ({ strike: row.strike, oi: row.callOI }));
  const putWalls = [...chain]
    .sort((a, b) => b.putOI - a.putOI)
    .slice(0, count)
    .map((row) => ({ strike: row.strike, oi: row.putOI }));
  return { callWalls, putWalls };
}

export interface StraddleStrangleResult {
  atmStrike: number;
  atmCallLTP: number;
  atmPutLTP: number;
  straddlePremium: number;
  straddleBreakevenLow: number;
  straddleBreakevenHigh: number;
  straddlePctOfSpot: number;
  putStrike: number;
  callStrike: number;
  stranglePremium: number;
  strangleBreakevenLow: number;
  strangleBreakevenHigh: number;
  stranglePctOfSpot: number;
  pressure: "Put pressure (support)" | "Call pressure (resistance)" | "Balanced";
}

export function straddleStrangle(chain: ChainRow[], spot: number): StraddleStrangleResult | null {
  if (!chain.length) return null;
  const sorted = [...chain].sort((a, b) => a.strike - b.strike);
  const atmIdx = sorted.reduce(
    (bestIdx, row, idx) => (Math.abs(row.strike - spot) < Math.abs(sorted[bestIdx].strike - spot) ? idx : bestIdx),
    0,
  );
  const atm = sorted[atmIdx];
  const putRow = sorted[Math.max(0, atmIdx - 1)];
  const callRow = sorted[Math.min(sorted.length - 1, atmIdx + 1)];

  const straddlePremium = atm.callLTP + atm.putLTP;
  const stranglePremium = putRow.putLTP + callRow.callLTP;
  const ratio = atm.callOI ? atm.putOI / atm.callOI : 0;

  let pressure: StraddleStrangleResult["pressure"] = "Balanced";
  if (ratio >= 1.15) pressure = "Put pressure (support)";
  else if (ratio <= 0.85) pressure = "Call pressure (resistance)";

  return {
    atmStrike: atm.strike,
    atmCallLTP: atm.callLTP,
    atmPutLTP: atm.putLTP,
    straddlePremium,
    straddleBreakevenLow: atm.strike - straddlePremium,
    straddleBreakevenHigh: atm.strike + straddlePremium,
    straddlePctOfSpot: spot ? (straddlePremium / spot) * 100 : 0,
    putStrike: putRow.strike,
    callStrike: callRow.strike,
    stranglePremium,
    strangleBreakevenLow: putRow.strike - stranglePremium,
    strangleBreakevenHigh: callRow.strike + stranglePremium,
    stranglePctOfSpot: spot ? (stranglePremium / spot) * 100 : 0,
    pressure,
  };
}

/* ------------------------------------------------------------------ */
/* Black-Scholes Greeks                                                */
/* ------------------------------------------------------------------ */

export type OptionType = "CE" | "PE";

export interface GreeksInput {
  spot: number;
  strike: number;
  /** Calendar days to expiry (0 = expiry day; clamped to 1 minute) */
  daysToExpiry: number;
  /** Implied volatility in percent, e.g. 14.5 */
  iv: number;
  rate?: number;
  type: OptionType;
}

export interface Greeks {
  price: number;
  delta: number;
  gamma: number;
  /** Per calendar day (negative for long options) */
  theta: number;
  /** Per 1% change in IV */
  vega: number;
  iv: number;
}

function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Abramowitz & Stegun 26.2.17 approximation of the standard normal CDF. */
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

/**
 * Black-Scholes-Merton European option pricing with continuous dividend yield 0.
 * Formula inputs: S spot, K strike, T = days/365, r risk-free (default 6.5% India), sigma = IV/100.
 */
export function blackScholes({ spot, strike, daysToExpiry, iv, rate = 0.065, type }: GreeksInput): Greeks {
  const T = Math.max(daysToExpiry, 1 / 1440) / 365;
  const sigma = Math.max(iv / 100, 0.0001);
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(spot / strike) + (rate + (sigma * sigma) / 2) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const disc = Math.exp(-rate * T);
  const pdfD1 = normPdf(d1);
  const gamma = pdfD1 / (spot * sigma * sqrtT);
  const vega = (spot * pdfD1 * sqrtT) / 100;

  if (type === "CE") {
    const price = spot * normCdf(d1) - strike * disc * normCdf(d2);
    const delta = normCdf(d1);
    const theta = (-(spot * pdfD1 * sigma) / (2 * sqrtT) - rate * strike * disc * normCdf(d2)) / 365;
    return { price, delta, gamma, theta, vega, iv };
  }

  const price = strike * disc * normCdf(-d2) - spot * normCdf(-d1);
  const delta = normCdf(d1) - 1;
  const theta = (-(spot * pdfD1 * sigma) / (2 * sqrtT) + rate * strike * disc * normCdf(-d2)) / 365;
  return { price, delta, gamma, theta, vega, iv };
}

/** Bisection implied volatility solver; returns percent IV or null when no solution in 1%-300%. */
export function impliedVolatility(
  targetPrice: number,
  input: Omit<GreeksInput, "iv">,
  bounds: [number, number] = [1, 300],
): number | null {
  if (!(targetPrice > 0)) return null;
  let lo = bounds[0];
  let hi = bounds[1];
  const priceAt = (vol: number) => blackScholes({ ...input, iv: vol }).price;
  if (priceAt(lo) > targetPrice || priceAt(hi) < targetPrice) return null;
  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2;
    if (priceAt(mid) < targetPrice) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Expiry prediction, expected move and time decay                     */
/* ------------------------------------------------------------------ */

export interface ExpiryPredictionInput {
  spot: number;
  maxPainStrike: number;
  pcrValue: number;
  straddlePremium: number;
  support: number;
  resistance: number;
  /** Intraday price momentum in percent */
  momentumPct: number;
}

export interface ExpiryPrediction {
  bias: "Bullish" | "Bearish" | "Sideways";
  confidence: number;
  expectedMoveLow: number;
  expectedMoveHigh: number;
  expectedMovePct: number;
  reasons: string[];
}

export function predictExpiryBias(input: ExpiryPredictionInput): ExpiryPrediction {
  const { spot, maxPainStrike, pcrValue, straddlePremium, support, resistance, momentumPct } = input;
  const reasons: string[] = [];
  let score = 0;

  if (maxPainStrike) {
    const gapPct = ((spot - maxPainStrike) / maxPainStrike) * 100;
    if (gapPct > 0.1) {
      score -= 1;
      reasons.push(`Spot ${gapPct.toFixed(2)}% above max pain ${formatINR(maxPainStrike)} → downward gravity`);
    } else if (gapPct < -0.1) {
      score += 1;
      reasons.push(`Spot ${Math.abs(gapPct).toFixed(2)}% below max pain ${formatINR(maxPainStrike)} → upward gravity`);
    } else {
      reasons.push("Spot is pinned near max pain → pinning risk");
    }
  }

  if (pcrValue >= 1.15) {
    score += 0.5;
    reasons.push(`PCR ${pcrValue.toFixed(2)} (put OI heavy) → support bias`);
  } else if (pcrValue > 0 && pcrValue <= 0.85) {
    score -= 0.5;
    reasons.push(`PCR ${pcrValue.toFixed(2)} (call OI heavy) → resistance bias`);
  } else {
    reasons.push(`PCR ${pcrValue.toFixed(2)} balanced`);
  }

  if (momentumPct > 0.25) {
    score += 1;
    reasons.push(`Momentum +${momentumPct.toFixed(2)}% → buyers in control`);
  } else if (momentumPct < -0.25) {
    score -= 1;
    reasons.push(`Momentum ${momentumPct.toFixed(2)}% → sellers in control`);
  } else {
    reasons.push(`Momentum ${momentumPct.toFixed(2)}% → range-bound`);
  }

  if (support && resistance && spot > 0) {
    const rangePct = ((resistance - support) / spot) * 100;
    if (rangePct < 1) {
      score *= 0.6;
      reasons.push(`Support ${formatINR(support)} / resistance ${formatINR(resistance)} tight (${rangePct.toFixed(2)}%) → sideways`);
    }
  }

  let bias: ExpiryPrediction["bias"] = "Sideways";
  if (score >= 1) bias = "Bullish";
  else if (score <= -1) bias = "Bearish";

  const expectedMovePct = spot ? (straddlePremium / spot) * 100 : 0;
  const confidence = Math.min(90, Math.round(50 + Math.abs(score) * 12));

  return {
    bias,
    confidence,
    expectedMoveLow: spot - straddlePremium,
    expectedMoveHigh: spot + straddlePremium,
    expectedMovePct,
    reasons,
  };
}

export interface DecayPoint {
  label: string;
  hoursElapsed: number;
  estPremium: number;
  decayFromStartPct: number;
}

/**
 * Square-root-of-time decay curve for a short-premium seller view.
 * estPremium = startPremium × √(remaining time / total time).
 */
export function decayCurve(startPremium: number, daysToExpiry: number, steps = 6): DecayPoint[] {
  const totalHours = Math.max(daysToExpiry, 0.25) * 24;
  const points: DecayPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const hoursElapsed = (totalHours * i) / steps;
    const remaining = Math.max(0, totalHours - hoursElapsed);
    const ratio = Math.sqrt(remaining / totalHours);
    const estPremium = startPremium * ratio;
    points.push({
      label: i === 0 ? "Now" : `+${Math.round(hoursElapsed)}h`,
      hoursElapsed: Math.round(hoursElapsed),
      estPremium,
      decayFromStartPct: startPremium ? ((startPremium - estPremium) / startPremium) * 100 : 0,
    });
  }
  return points;
}

/** Expiry-day entry / stop-loss alerts derived from max pain, pivots and expected move. */
export interface ExpiryAlert {
  kind: "entry" | "stop" | "warning";
  title: string;
  detail: string;
}

export function expiryAlerts(params: {
  spot: number;
  maxPainStrike: number;
  straddlePremium: number;
  support: number;
  resistance: number;
}): ExpiryAlert[] {
  const { spot, maxPainStrike, straddlePremium, support, resistance } = params;
  const alerts: ExpiryAlert[] = [];
  if (!spot) return alerts;
  const expectedLow = spot - straddlePremium;
  const expectedHigh = spot + straddlePremium;

  alerts.push({
    kind: "entry",
    title: `Range entry zone ${formatINR(expectedLow)} – ${formatINR(expectedHigh)}`,
    detail: `Spot ± ATM straddle premium (${formatINR(straddlePremium)}) defines the expiry expected-move band.`,
  });
  alerts.push({
    kind: "stop",
    title: `Seller stop above ${formatINR(resistance)} / below ${formatINR(support)}`,
    detail: "A close outside S1/R1 invalidates the pinning thesis; cut short-premium legs on the breach.",
  });
  const gap = spot - maxPainStrike;
  if (Math.abs(gap) / maxPainStrike > 0.004) {
    alerts.push({
      kind: "warning",
      title: `Spot ${gap > 0 ? "above" : "below"} max pain by ${formatINR(Math.abs(gap))}`,
      detail: gap > 0 ? "Watch for pullback toward max pain." : "Watch for bounce toward max pain.",
    });
  } else {
    alerts.push({
      kind: "warning",
      title: "Spot pinned near max pain",
      detail: "High pinning probability; directional buyers need a break of the expected-move band.",
    });
  }
  return alerts;
}
