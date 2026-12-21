/**
 * Deterministic model-simulated backtest engine for the prototype.
 *
 * IMPORTANT: These numbers are NOT real historical results. They are seeded
 * model simulations until the NSE bhavcopy Data Vault (2021-2026) is loaded
 * and replayed through the real backtester (Issue #3 / #6).
 */

export type BacktestInstrument = "NIFTY" | "BANKNIFTY" | "Full F&O";

export interface StrategySpec {
  id: string;
  name: string;
  /** Monthly edge assumption in percent, before noise. */
  edgePct: number;
  /** Monthly volatility assumption in percent. */
  volPct: number;
  /** Average round-trip trades per month. */
  tradesPerMonth: number;
  /** Assumed average reward:risk per trade for win-rate modelling. */
  rr: number;
  description: string;
}

export const BACKTEST_INSTRUMENTS: Record<BacktestInstrument, { volMultiplier: number; edgeMultiplier: number; label: string }> = {
  NIFTY: { volMultiplier: 1, edgeMultiplier: 1, label: "NIFTY 50 index options" },
  BANKNIFTY: { volMultiplier: 1.2, edgeMultiplier: 0.9, label: "BANK NIFTY index options" },
  "Full F&O": { volMultiplier: 1.45, edgeMultiplier: 1.25, label: "Full F&O stock + index basket" },
};

export const BACKTEST_STRATEGIES: StrategySpec[] = [
  {
    id: "max-pain-pin",
    name: "Max Pain Pin",
    edgePct: 0.85,
    volPct: 2.1,
    tradesPerMonth: 6,
    rr: 1.4,
    description: "Sell strangles around the max-pain strike when spot is pinned within 0.4%.",
  },
  {
    id: "straddle-pressure-short",
    name: "Straddle Pressure Short",
    edgePct: 1.05,
    volPct: 2.6,
    tradesPerMonth: 8,
    rr: 1.2,
    description: "Short the ATM straddle when call/put OI pressure is balanced and IV is elevated.",
  },
  {
    id: "orb-15m",
    name: "Opening Range Breakout",
    edgePct: 0.7,
    volPct: 2.4,
    tradesPerMonth: 14,
    rr: 1.8,
    description: "Trade the 15-minute opening range breakout with a range-low/high stop.",
  },
  {
    id: "vwap-reversion",
    name: "VWAP Reversion",
    edgePct: 0.45,
    volPct: 1.9,
    tradesPerMonth: 12,
    rr: 1.3,
    description: "Fade moves beyond 1.5 ATR from VWAP back toward the mean.",
  },
  {
    id: "pivot-bounce",
    name: "Pivot Bounce",
    edgePct: 0.6,
    volPct: 2.2,
    tradesPerMonth: 9,
    rr: 1.5,
    description: "Buy rejection wicks at S1/R1 with classic floor pivots from the prior session.",
  },
];

export interface EquityPoint {
  label: string;
  equity: number;
  drawdownPct: number;
}

export interface BacktestMetrics {
  years: number;
  startEquity: number;
  finalEquity: number;
  netReturnPct: number;
  cagrPct: number;
  maxDrawdownPct: number;
  sharpe: number;
  trades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
}

export interface BacktestResult {
  strategy: StrategySpec;
  instrument: BacktestInstrument;
  metrics: BacktestMetrics;
  equityCurve: EquityPoint[];
  assumptions: string[];
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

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

/** Approximate standard normal via sum of uniforms (Irwin–Hall, n=6). */
function gaussian(rand: () => number): number {
  let sum = 0;
  for (let i = 0; i < 6; i += 1) sum += rand();
  return (sum - 3) / Math.sqrt(0.5);
}

function monthLabel(monthIndex: number, startYear = 2021, startMonth = 0): string {
  const date = new Date(startYear, startMonth + monthIndex, 1);
  return date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

export function runSimulatedBacktest(
  strategyId: string,
  instrument: BacktestInstrument,
  options: { years?: number; startEquity?: number; seedSuffix?: string } = {},
): BacktestResult {
  const strategy = BACKTEST_STRATEGIES.find((item) => item.id === strategyId) ?? BACKTEST_STRATEGIES[0];
  const config = BACKTEST_INSTRUMENTS[instrument];
  const years = options.years ?? 5;
  const startEquity = options.startEquity ?? 1_000_000;
  const months = years * 12;
  const rand = mulberry32(hashString(`${strategy.id}:${instrument}:${options.seedSuffix ?? "base"}:${years}`));

  const monthlyEdge = (strategy.edgePct * config.edgeMultiplier) / 100;
  const monthlyVol = (strategy.volPct * config.volMultiplier) / 100;

  let equity = startEquity;
  let peak = startEquity;
  let maxDrawdown = 0;
  const returns: number[] = [];
  const equityCurve: EquityPoint[] = [{ label: "Start", equity, drawdownPct: 0 }];

  for (let m = 0; m < months; m += 1) {
    const shock = gaussian(rand) * monthlyVol;
    const r = monthlyEdge + shock;
    equity = Math.max(1000, equity * (1 + r));
    peak = Math.max(peak, equity);
    const drawdown = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
    returns.push(r);
    equityCurve.push({ label: monthLabel(m), equity: Number(equity.toFixed(0)), drawdownPct: drawdown });
  }

  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / Math.max(1, returns.length - 1);
  const std = Math.sqrt(variance);
  const sharpe = std > 0 ? (mean / std) * Math.sqrt(12) : 0;

  const trades = Math.max(1, Math.round(strategy.tradesPerMonth * months * (0.9 + rand() * 0.2)));
  // Win rate implied by edge and R:R: expectancy = p·RR − (1−p) = edge per trade.
  const avgTradeEdge = (monthlyEdge * months) / trades;
  const rawWinRate = (1 + avgTradeEdge) / (1 + strategy.rr);
  const winRate = Math.max(0.2, Math.min(0.8, rawWinRate * (0.94 + rand() * 0.12)));
  const wins = Math.round(trades * winRate);
  const losses = trades - wins;
  const avgWin = (startEquity * 0.012) / strategy.rr;
  const avgLoss = avgWin / strategy.rr;
  const profitFactor = losses > 0 ? (wins * avgWin) / (losses * avgLoss) : wins > 0 ? 99 : 0;

  const netReturnPct = ((equity - startEquity) / startEquity) * 100;
  const cagrPct = (Math.pow(equity / startEquity, 1 / years) - 1) * 100;

  return {
    strategy,
    instrument,
    metrics: {
      years,
      startEquity,
      finalEquity: equity,
      netReturnPct,
      cagrPct,
      maxDrawdownPct: maxDrawdown,
      sharpe,
      trades,
      wins,
      losses,
      winRatePct: winRate * 100,
      profitFactor,
    },
    equityCurve,
    assumptions: [
      `Starting capital ₹${startEquity.toLocaleString("en-IN")} · ${months} monthly bars`,
      `Monthly edge assumption ${(strategy.edgePct * config.edgeMultiplier).toFixed(2)}% · volatility ${(strategy.volPct * config.volMultiplier).toFixed(2)}%`,
      `Trades/month ${strategy.tradesPerMonth} · modelled R:R ${strategy.rr.toFixed(2)} · implied win rate ${(winRate * 100).toFixed(1)}%`,
      "No real bhavcopy data used — model simulation only.",
    ],
  };
}

export interface LeaderboardRow {
  strategyId: string;
  strategyName: string;
  netReturnPct: number;
  cagrPct: number;
  maxDrawdownPct: number;
  sharpe: number;
  winRatePct: number;
  profitFactor: number;
  trades: number;
  rank: number;
}

export function buildLeaderboard(instrument: BacktestInstrument, years = 5): LeaderboardRow[] {
  const rows = BACKTEST_STRATEGIES.map((strategy) => {
    const result = runSimulatedBacktest(strategy.id, instrument, { years });
    return {
      strategyId: strategy.id,
      strategyName: strategy.name,
      netReturnPct: result.metrics.netReturnPct,
      cagrPct: result.metrics.cagrPct,
      maxDrawdownPct: result.metrics.maxDrawdownPct,
      sharpe: result.metrics.sharpe,
      winRatePct: result.metrics.winRatePct,
      profitFactor: result.metrics.profitFactor,
      trades: result.metrics.trades,
      rank: 0,
    };
  });
  rows.sort((a, b) => b.sharpe - a.sharpe);
  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}
