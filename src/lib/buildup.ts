export type BuildupType = "Long Buildup" | "Short Buildup" | "Long Covering" | "Short Covering" | "Neutral";

export interface BuildupMeta {
  label: BuildupType;
  tone: "bullish" | "bearish" | "neutral" | "warn";
  priceDir: "up" | "down" | "flat";
  oiDir: "up" | "down" | "flat";
  description: string;
  color: string;
}

export const BUILDUP_META: Record<BuildupType, BuildupMeta> = {
  "Long Buildup": {
    label: "Long Buildup",
    tone: "bullish",
    priceDir: "up",
    oiDir: "up",
    description: "Price up + OI up: fresh long positions being added.",
    color: "#34d399",
  },
  "Short Buildup": {
    label: "Short Buildup",
    tone: "bearish",
    priceDir: "down",
    oiDir: "up",
    description: "Price down + OI up: fresh short positions being added.",
    color: "#f87171",
  },
  "Long Covering": {
    label: "Long Covering",
    tone: "warn",
    priceDir: "down",
    oiDir: "down",
    description: "Price down + OI down: long positions being squared off.",
    color: "#fbbf24",
  },
  "Short Covering": {
    label: "Short Covering",
    tone: "neutral",
    priceDir: "up",
    oiDir: "down",
    description: "Price up + OI down: shorts being squeezed / covered.",
    color: "#60a5fa",
  },
  Neutral: {
    label: "Neutral",
    tone: "neutral",
    priceDir: "flat",
    oiDir: "flat",
    description: "Price and OI are flat or mixed; no clear buildup.",
    color: "#94a3b8",
  },
};

/**
 * Classic price + OI buildup matrix:
 *   price up   + OI up   -> Long Buildup
 *   price down + OI up   -> Short Buildup
 *   price down + OI down -> Long Covering
 *   price up   + OI down -> Short Covering
 */
export function classifyBuildup(priceChangePct: number, oiChangePct: number): BuildupType {
  const priceUp = priceChangePct > 0.05;
  const priceDown = priceChangePct < -0.05;
  const oiUp = oiChangePct > 0.5;
  const oiDown = oiChangePct < -0.5;

  if (priceUp && oiUp) return "Long Buildup";
  if (priceDown && oiUp) return "Short Buildup";
  if (priceDown && oiDown) return "Long Covering";
  if (priceUp && oiDown) return "Short Covering";
  return "Neutral";
}

/** Options-style OI buildup using option premium change and OI change. */
export function classifyOptionBuildup(premiumChangePct: number, oiChangePct: number): BuildupType {
  return classifyBuildup(premiumChangePct, oiChangePct);
}
