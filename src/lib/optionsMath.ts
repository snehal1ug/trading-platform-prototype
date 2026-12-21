export interface OptionChainRow {
  symbol: string;
  expiry: string;
  strike: number;
  type: "CE" | "PE";
  lastPrice: number;
  oi: number;
  oiChange: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  ltpChange: number;
}

export interface IndexSnapshot {
  symbol: string;
  name: string;
  ltp: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * Max Pain: the strike with the maximum aggregate open interest pain
 * across calls and puts. Returns the strike price where writers have
 * the most to lose at expiry.
 */
export function maxPain(rows: OptionChainRow[]): number {
  const byStrike = new Map<number, { callPain: number; putPain: number }>();

  for (const row of rows) {
    let entry = byStrike.get(row.strike);
    if (!entry) {
      entry = { callPain: 0, putPain: 0 };
      byStrike.set(row.strike, entry);
    }
    if (row.type === "CE") {
      entry.callPain += Math.max(0, row.strike - row.lastPrice) * row.oi;
    } else {
      entry.putPain += Math.max(0, row.lastPrice - row.strike) * row.oi;
    }
  }

  let bestStrike = 0;
  let maxTotal = -1;
  for (const [strike, { callPain, putPain }] of byStrike) {
    const total = callPain + putPain;
    if (total > maxTotal) {
      maxTotal = total;
      bestStrike = strike;
    }
  }
  return bestStrike;
}

/**
 * Put-Call Ratio based on open interest.
 * PCR = total Put OI / total Call OI.
 */
export function pcr(rows: OptionChainRow[]): number {
  let putOI = 0;
  let callOI = 0;
  for (const row of rows) {
    if (row.type === "PE") putOI += row.oi;
    else callOI += row.oi;
  }
  if (callOI === 0) return 0;
  return putOI / callOI;
}

/**
 * Classic floor-trader pivot points.
 * P = (H + L + C) / 3
 * R1 = 2P - L, S1 = 2P - H
 * R2 = P + (H - L), S2 = P - (H - L)
 * R3 = H + 2(P - L), S3 = L - 2(H - P)
 */
export function pivots(high: number, low: number, close: number) {
  const p = (high + low + close) / 3;
  const r1 = 2 * p - low;
  const s1 = 2 * p - high;
  const r2 = p + (high - low);
  const s2 = p - (high - low);
  const r3 = high + 2 * (p - low);
  const s3 = low - 2 * (high - p);
  return { p, r1, r2, r3, s1, s2, s3 };
}

/**
 * Risk : Reward calculator for a buyer or seller setup.
 * Returns risk, reward, and R:R ratio.
 * side "BUY": risk = entry - sl, reward = tp - entry
 * side "SELL": risk = sl - entry, reward = entry - tp
 */
export function riskReward(side: "BUY" | "SELL", entry: number, sl: number, tp: number) {
  let risk: number;
  let reward: number;
  if (side === "BUY") {
    risk = entry - sl;
    reward = tp - entry;
  } else {
    risk = sl - entry;
    reward = entry - tp;
  }
  const rr = risk === 0 ? 0 : reward / risk;
  return { risk, reward, rr };
}
