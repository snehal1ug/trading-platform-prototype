import type { MarketIndex } from "../types/market";
import type { OptionChain } from "../types/options";

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small deterministic PRNG so simulated chains stay stable per index/expiry. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a simulated option chain around the index spot.
 * OI is deliberately skewed so max-pain, PCR and straddle cards have
 * meaningful shapes to render. Replace with the live feed later.
 */
export function generateOptionChain(index: MarketIndex, expiryDate: string): OptionChain {
  const seed = hashString(`${index.id}:${expiryDate}`);
  const rand = mulberry32(seed);
  const step = index.strikeStep;
  const spot = index.spot;
  const atm = Math.round(spot / step) * step;
  const halfWidth = 10;

  const chain: OptionChain = [];
  for (let offset = -halfWidth; offset <= halfWidth; offset += 1) {
    const strike = atm + offset * step;
    const moneyness = (strike - spot) / spot;
    const distance = Math.abs(offset);

    const baseCallOI = 1_150_000 * Math.exp(-((moneyness + 0.004) ** 2) / 0.00045);
    const basePutOI = 1_050_000 * Math.exp(-((moneyness - 0.006) ** 2) / 0.0005);

    const callOI = Math.max(1_500, Math.round(baseCallOI * (0.85 + rand() * 0.3)));
    const putOI = Math.max(1_500, Math.round(basePutOI * (0.85 + rand() * 0.3)));
    const callChangeOI = Math.round((rand() - 0.42) * callOI * 0.18);
    const putChangeOI = Math.round((rand() - 0.46) * putOI * 0.18);

    const intrinsicCall = Math.max(0, spot - strike);
    const intrinsicPut = Math.max(0, strike - spot);
    const timeValue = spot * 0.011 * Math.exp(-distance * 0.38);

    const callLTP = Math.max(0.05, intrinsicCall + timeValue * (0.62 + rand() * 0.12));
    const putLTP = Math.max(0.05, intrinsicPut + timeValue * (0.58 + rand() * 0.12));

    const callIV = 11.5 + distance * 0.55 + rand() * 1.4;
    const putIV = 12.5 + distance * 0.65 + rand() * 1.6;

    // Simulated premium change vs previous close: loosely tied to OI build-up
    // so the radar shows a realistic mix of all four buildup regimes.
    const callOIChangePct = callOI ? (callChangeOI / callOI) * 100 : 0;
    const putOIChangePct = putOI ? (putChangeOI / putOI) * 100 : 0;
    const callChangePct = Number((callOIChangePct * (0.9 + rand() * 0.5) + (rand() - 0.5) * 2.4).toFixed(2));
    const putChangePct = Number((putOIChangePct * (0.9 + rand() * 0.5) + (rand() - 0.5) * 2.4).toFixed(2));

    chain.push({
      strike,
      callOI,
      putOI,
      callChangeOI,
      putChangeOI,
      callLTP: Number(callLTP.toFixed(2)),
      putLTP: Number(putLTP.toFixed(2)),
      callChangePct,
      putChangePct,
      callIV: Number(callIV.toFixed(2)),
      putIV: Number(putIV.toFixed(2)),
    });
  }

  return chain;
}
