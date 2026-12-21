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
