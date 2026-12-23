/**
 * Real 5-year backtest replay on NSE bhavcopy Data Vault rows.
 *
 * Honesty rules:
 *  - Only runs on rows stored in the local Data Vault (eod_fno). If the vault has
 *    insufficient rows, returns realData=false with a clear message instead of
 *    fabricating results.
 *  - Every result reports data source, date range, costs/slippage and a
 *    walk-forward (in-sample / out-of-sample) split. A setup is only marked
 *    "proven" when the out-of-sample window passes explicit thresholds.
 *  - Not financial advice; past performance does not guarantee future returns.
 */

export const REAL_INSTRUMENTS = ["NIFTY", "BANKNIFTY", "Full F&O"];

export const REAL_STRATEGIES = [
  {
    id: "max-pain-pin",
    name: "Max Pain Pin",
    description:
      "Trades toward the nearest-expiry max-pain strike when spot is away from it; Full F&O uses aggregate stock option PCR extremes.",
    params: "Nearest weekly expiry · direction = sign(maxPain − spot) · hold 1 session",
  },
  {
    id: "straddle-pressure-short",
    name: "Straddle Pressure Short",
    description:
      "Fades the previous session move when ATM straddle premium (or daily range for Full F&O) is above its 20-day median.",
    params: "20-day median premium/range filter · direction = −sign(prev return) · hold 1 session",
  },
  {
    id: "orb-15m",
    name: "Opening Range Breakout",
    description:
      "Daily proxy for ORB: long when the session breaks the prior day high and closes strong; short on a prior-low breakdown.",
    params: "Prior day high/low breakout · close vs open confirmation · hold 1 session",
  },
  {
    id: "vwap-reversion",
    name: "VWAP Reversion",
    description: "Fades closes more than 0.8% away from the session VWAP proxy (H+L+C)/3.",
    params: "VWAP proxy = (H+L+C)/3 · threshold ±0.8% · hold 1 session",
  },
  {
    id: "pivot-bounce",
    name: "Pivot Bounce",
    description: "Classic floor pivots from the prior session: buys S1 rejection wicks, shorts R1 rejection wicks.",
    params: "P = (H+L+C)/3 · S1 = 2P−H · R1 = 2P−L · hold 1 session",
  },
];

function round(value, digits = 2, fallback = 0) {
  const factor = 10 ** digits;
  return Math.round((Number.isFinite(value) ? value : fallback) * factor) / factor;
}

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function shiftYears(isoDate, years) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return toIsoDate(date);
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function maxPainFromChain(chain) {
  if (!chain.length) return 0;
  const strikes = [...new Set(chain.map((row) => row.strike))].sort((a, b) => a - b);
  let bestStrike = strikes[0];
  let bestPain = Infinity;
  for (const target of strikes) {
    let pain = 0;
    for (const row of chain) {
      if (row.callOI) pain += Math.max(0, target - row.strike) * row.callOI;
      if (row.putOI) pain += Math.max(0, row.strike - target) * row.putOI;
    }
    if (pain < bestPain) {
      bestPain = pain;
      bestStrike = target;
    }
  }
  return bestStrike;
}

function pivotLevels(bar) {
  const p = (bar.high + bar.low + bar.close) / 3;
  return {
    p,
    r1: 2 * p - bar.low,
    s1: 2 * p - bar.high,
    r2: p + (bar.high - bar.low),
    s2: p - (bar.high - bar.low),
  };
}

/* ------------------------------------------------------------------ */
/* Data loading from the vault                                         */
/* ------------------------------------------------------------------ */

function loadIndexBars(db, symbol, fromDate, toDate) {
  const rows = db
    .prepare(
      `SELECT trade_date, expiry_date, open, high, low, close
       FROM eod_fno
       WHERE symbol = ? AND instrument = 'FUTIDX' AND trade_date BETWEEN ? AND ?
       ORDER BY trade_date ASC, expiry_date ASC`,
    )
    .all(symbol, fromDate, toDate);
  const byDate = new Map();
  for (const row of rows) {
    if (!byDate.has(row.trade_date)) byDate.set(row.trade_date, row);
  }
  return [...byDate.values()]
    .map((row) => ({
      date: row.trade_date,
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
    }))
    .filter((bar) => bar.close > 0 && bar.high > 0 && bar.low > 0);
}

function loadFullFnoBars(db, fromDate, toDate) {
  const rows = db
    .prepare(
      `SELECT trade_date, symbol, open, high, low, close
       FROM eod_fno
       WHERE instrument = 'FUTSTK' AND trade_date BETWEEN ? AND ?
       ORDER BY trade_date ASC, symbol ASC`,
    )
    .all(fromDate, toDate);
  const prevBySymbol = new Map();
  const aggByDate = new Map();
  for (const row of rows) {
    const close = Number(row.close);
    if (!(close > 0)) continue;
    const prev = prevBySymbol.get(row.symbol);
    prevBySymbol.set(row.symbol, close);
    if (!prev) continue;
    const entry = aggByDate.get(row.trade_date) ?? { o: 0, h: 0, l: 0, c: 0, n: 0 };
    entry.o += (Number(row.open) || prev) / prev;
    entry.h += (Number(row.high) || prev) / prev;
    entry.l += (Number(row.low) || prev) / prev;
    entry.c += close / prev;
    entry.n += 1;
    aggByDate.set(row.trade_date, entry);
  }
  const bars = [];
  let syntheticClose = 1000;
  for (const date of [...aggByDate.keys()].sort()) {
    const entry = aggByDate.get(date);
    if (entry.n < 20) continue;
    const open = syntheticClose * (entry.o / entry.n);
    const high = syntheticClose * (entry.h / entry.n);
    const low = syntheticClose * (entry.l / entry.n);
    const close = syntheticClose * (entry.c / entry.n);
    bars.push({ date, open, high, low, close });
    syntheticClose = close;
  }
  return bars;
}

function loadOptionStats(db, instrument, bars) {
  const stats = new Map();
  if (!bars.length) return stats;
  const fromDate = bars[0].date;
  const toDate = bars[bars.length - 1].date;
  const isIndex = instrument !== "Full F&O";
  const symbol = instrument;

  if (isIndex) {
    const expiryRows = db
      .prepare(
        `SELECT trade_date, MIN(expiry_date) AS expiry
         FROM eod_fno
         WHERE symbol = ? AND instrument = 'OPTIDX' AND trade_date BETWEEN ? AND ? AND expiry_date >= trade_date
         GROUP BY trade_date`,
      )
      .all(symbol, fromDate, toDate);
    const expiryByDate = new Map(expiryRows.map((row) => [row.trade_date, row.expiry]));
    const chainStmt = db.prepare(
      `SELECT strike, option_type, SUM(open_interest) AS oi, SUM(close) AS close
       FROM eod_fno
       WHERE symbol = ? AND instrument = 'OPTIDX' AND trade_date = ? AND expiry_date = ?
       GROUP BY strike, option_type`,
    );
    for (const bar of bars) {
      const expiry = expiryByDate.get(bar.date);
      if (!expiry) continue;
      const rows = chainStmt.all(symbol, bar.date, expiry);
      if (!rows.length) continue;
      const byStrike = new Map();
      let putOI = 0;
      let callOI = 0;
      for (const row of rows) {
        const strike = Number(row.strike);
        const entry = byStrike.get(strike) ?? { strike, callOI: 0, putOI: 0, callClose: 0, putClose: 0 };
        if (row.option_type === "CE") {
          entry.callOI += Number(row.oi) || 0;
          entry.callClose += Number(row.close) || 0;
          callOI += Number(row.oi) || 0;
        } else if (row.option_type === "PE") {
          entry.putOI += Number(row.oi) || 0;
          entry.putClose += Number(row.close) || 0;
          putOI += Number(row.oi) || 0;
        }
        byStrike.set(strike, entry);
      }
      const chain = [...byStrike.values()];
      const nearest = chain.reduce((best, row) =>
        Math.abs(row.strike - bar.close) < Math.abs(best.strike - bar.close) ? row : best,
      );
      stats.set(bar.date, {
        maxPain: maxPainFromChain(chain),
        pcr: callOI > 0 ? putOI / callOI : 0,
        atmStraddle: (nearest.callClose || 0) + (nearest.putClose || 0),
        spot: bar.close,
      });
    }
    return stats;
  }

  // Full F&O: aggregate nearest-expiry stock option OI across the basket.
  const rows = db
    .prepare(
      `SELECT o.trade_date AS trade_date,
              SUM(CASE WHEN o.option_type = 'PE' THEN o.open_interest ELSE 0 END) AS put_oi,
              SUM(CASE WHEN o.option_type = 'CE' THEN o.open_interest ELSE 0 END) AS call_oi
       FROM eod_fno o
       JOIN (
         SELECT trade_date, MIN(expiry_date) AS expiry
         FROM eod_fno
         WHERE instrument = 'OPTSTK' AND trade_date BETWEEN ? AND ? AND expiry_date >= trade_date
         GROUP BY trade_date
       ) e ON e.trade_date = o.trade_date AND e.expiry = o.expiry_date
       WHERE o.instrument = 'OPTSTK'
       GROUP BY o.trade_date`,
    )
    .all(fromDate, toDate);
  for (const row of rows) {
    const putOI = Number(row.put_oi) || 0;
    const callOI = Number(row.call_oi) || 0;
    stats.set(row.trade_date, {
      maxPain: null,
      pcr: callOI > 0 ? putOI / callOI : 0,
      atmStraddle: null,
      spot: 0,
    });
  }
  return stats;
}

/* ------------------------------------------------------------------ */
/* Strategies (signal at close of day i, executed next session)        */
/* ------------------------------------------------------------------ */

function signalFor(strategyId, i, bars, optionStats) {
  if (i < 20) return 0;
  const bar = bars[i];
  const prev = bars[i - 1];
  const stats = optionStats.get(bar.date);

  if (strategyId === "max-pain-pin") {
    if (stats?.maxPain) {
      if (bar.close < stats.maxPain * 0.999) return 1;
      if (bar.close > stats.maxPain * 1.001) return -1;
      return 0;
    }
    if (stats && stats.pcr > 0) {
      if (stats.pcr > 1.2) return 1;
      if (stats.pcr < 0.8) return -1;
    }
    return 0;
  }

  if (strategyId === "straddle-pressure-short") {
    const prevReturn = (prev.close - bars[i - 2].close) / bars[i - 2].close;
    if (stats?.atmStraddle) {
      const premiumPct = (stats.atmStraddle / bar.close) * 100;
      const history = [];
      for (let k = Math.max(0, i - 20); k < i; k += 1) {
        const s = optionStats.get(bars[k].date);
        if (s?.atmStraddle) history.push((s.atmStraddle / bars[k].close) * 100);
      }
      if (history.length < 10) return 0;
      if (premiumPct > median(history)) return prevReturn > 0 ? -1 : prevReturn < 0 ? 1 : 0;
      return 0;
    }
    const rangePct = ((prev.high - prev.low) / prev.close) * 100;
    const ranges = bars.slice(Math.max(0, i - 20), i).map((b) => ((b.high - b.low) / b.close) * 100);
    if (rangePct > median(ranges)) return prevReturn > 0 ? -1 : prevReturn < 0 ? 1 : 0;
    return 0;
  }

  if (strategyId === "orb-15m") {
    if (bar.high > prev.high && bar.close > bar.open) return 1;
    if (bar.low < prev.low && bar.close < bar.open) return -1;
    return 0;
  }

  if (strategyId === "vwap-reversion") {
    const vwap = (bar.high + bar.low + bar.close) / 3;
    if (bar.close > vwap * 1.008) return -1;
    if (bar.close < vwap * 0.992) return 1;
    return 0;
  }

  if (strategyId === "pivot-bounce") {
    const levels = pivotLevels(prev);
    if (bar.low <= levels.s1 && bar.close > levels.s1) return 1;
    if (bar.high >= levels.r1 && bar.close < levels.r1) return -1;
    return 0;
  }

  return 0;
}

/* ------------------------------------------------------------------ */
/* Metrics                                                             */
/* ------------------------------------------------------------------ */

export function normalizeRealBacktestOptions(options = {}) {
  const {
    instrument = "NIFTY",
    strategyId = "all",
    years = 5,
    startEquity = 1_000_000,
    brokeragePerTrade = 50,
    slippageBps = 5,
  } = options;
  if (!REAL_INSTRUMENTS.includes(instrument)) {
    throw new Error(`instrument must be one of: ${REAL_INSTRUMENTS.join(", ")}.`);
  }
  if (!Number.isFinite(years) || !Number.isInteger(years) || years < 1 || years > 10) {
    throw new Error("years must be between 1 and 10.");
  }
  if (!Number.isFinite(startEquity) || startEquity < 10_000) {
    throw new Error("startEquity must be at least 10000.");
  }
  if (!Number.isFinite(brokeragePerTrade) || brokeragePerTrade < 0 || brokeragePerTrade > 10_000) {
    throw new Error("brokeragePerTrade must be between 0 and 10000.");
  }
  if (!Number.isFinite(slippageBps) || slippageBps < 0 || slippageBps > 500) {
    throw new Error("slippageBps must be between 0 and 500.");
  }
  if (strategyId !== "all" && !REAL_STRATEGIES.some((item) => item.id === strategyId)) {
    throw new Error(`strategyId must be one of: all, ${REAL_STRATEGIES.map((item) => item.id).join(", ")}.`);
  }
  return { instrument, strategyId, years, startEquity, brokeragePerTrade, slippageBps };
}

function computeMetrics({ trades, equityCurve, startEquity, years }) {
  const finalEquity = equityCurve.length ? equityCurve[equityCurve.length - 1].equity : startEquity;
  const wins = trades.filter((trade) => trade.pnl > 0);
  const losses = trades.filter((trade) => trade.pnl <= 0);
  const grossWin = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  const netReturnPct = startEquity > 0 ? ((finalEquity - startEquity) / startEquity) * 100 : 0;
  const cagrPct =
    years > 0 && startEquity > 0 && finalEquity > 0
      ? (Math.pow(finalEquity / startEquity, 1 / years) - 1) * 100
      : 0;
  const returns = [];
  for (let i = 1; i < equityCurve.length; i += 1) {
    const prev = equityCurve[i - 1].equity;
    if (prev > 0) returns.push(equityCurve[i].equity / prev - 1);
  }
  const mean = returns.length ? returns.reduce((sum, r) => sum + r, 0) / returns.length : 0;
  const variance = returns.length
    ? returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / Math.max(1, returns.length - 1)
    : 0;
  const std = Math.sqrt(variance);
  const rawSharpe = std > 0 ? (mean / std) * Math.sqrt(252) : 0;
  const sharpe = Number.isFinite(rawSharpe) ? rawSharpe : 0;
  const maxDrawdownPct = equityCurve.reduce(
    (max, point) => (Number.isFinite(point.drawdownPct) ? Math.max(max, point.drawdownPct) : max),
    0,
  );
  const totalCosts = trades.reduce((sum, trade) => sum + trade.cost, 0);
  return {
    years: round(years, 2),
    startEquity,
    finalEquity: round(finalEquity, 2, startEquity),
    netReturnPct: round(netReturnPct),
    cagrPct: round(cagrPct),
    maxDrawdownPct: round(maxDrawdownPct),
    sharpe: round(sharpe),
    trades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length ? round((wins.length / trades.length) * 100) : 0,
    profitFactor: grossLoss > 0 ? round(grossWin / grossLoss) : grossWin > 0 ? 99 : 0,
    totalCosts: round(totalCosts),
  };
}

function runStrategy({ strategyId, bars, optionStats, startEquity, brokeragePerTrade, slippageBps }) {
  const splitIndex = Math.floor(bars.length * 0.7);
  const splitDate = bars[Math.min(splitIndex, bars.length - 1)].date;
  let equity = startEquity;
  let peak = startEquity;
  let maxDrawdown = 0;
  const trades = [];
  const dailyCurve = [{ label: bars[0].date, equity, drawdownPct: 0 }];

  for (let i = 20; i < bars.length - 1; i += 1) {
    const bar = bars[i];
    const next = bars[i + 1];
    const direction = signalFor(strategyId, i, bars, optionStats);
    if (!direction) {
      dailyCurve.push({ label: bar.date, equity, drawdownPct: peak > 0 ? ((peak - equity) / peak) * 100 : 0 });
      continue;
    }
    const entry = bar.close;
    const exit = next.close;
    const rawReturn = (exit - entry) / entry;
    const exposure = 0.5;
    const notional = equity * exposure;
    const slippageCost = notional * (slippageBps / 10000) * 2;
    const cost = brokeragePerTrade + slippageCost;
    const grossPnl = notional * rawReturn * direction;
    const pnl = grossPnl - cost;
    const nextEquity = equity + pnl;
    equity = Number.isFinite(nextEquity) ? Math.max(1, nextEquity) : equity;
    peak = Math.max(peak, equity);
    const drawdown = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
    trades.push({
      signalDate: bar.date,
      exitDate: next.date,
      direction: direction > 0 ? "Long" : "Short",
      entry: round(entry, 2),
      exit: round(exit, 2),
      pnl: round(pnl, 2),
      cost: round(cost, 2),
    });
    dailyCurve.push({ label: bar.date, equity, drawdownPct: drawdown });
  }

  // Downsample equity curve to at most ~400 points (monthly-ish) for the chart.
  const step = Math.max(1, Math.ceil(dailyCurve.length / 400));
  const equityCurve = dailyCurve.filter((_, idx) => idx % step === 0 || idx === dailyCurve.length - 1);

  const rawYearsSpan =
    (new Date(`${bars[bars.length - 1].date}T00:00:00Z`).getTime() - new Date(`${bars[0].date}T00:00:00Z`).getTime()) /
    (365.25 * 86_400_000);
  const yearsSpan = Number.isFinite(rawYearsSpan) ? Math.max(0.25, rawYearsSpan) : 0.25;

  const fullMetrics = computeMetrics({ trades, equityCurve, startEquity, years: yearsSpan });

  const inTrades = trades.filter((trade) => trade.signalDate < splitDate);
  const oosTrades = trades.filter((trade) => trade.signalDate >= splitDate);
  const subMetrics = (subset) => {
    let eq = startEquity;
    const curve = [{ label: "start", equity: eq, drawdownPct: 0 }];
    for (const trade of subset) {
      eq = Math.max(1, eq + trade.pnl);
      curve.push({ label: trade.exitDate, equity: eq, drawdownPct: 0 });
    }
    const m = computeMetrics({ trades: subset, equityCurve: curve, startEquity, years: Math.max(0.25, yearsSpan * 0.3) });
    return {
      from: subset[0]?.signalDate ?? (splitDate || bars[0].date),
      to: subset[subset.length - 1]?.exitDate ?? bars[bars.length - 1].date,
      trades: m.trades,
      netReturnPct: m.netReturnPct,
      sharpe: m.sharpe,
      winRatePct: m.winRatePct,
    };
  };

  const inSample = subMetrics(inTrades);
  const outOfSample = subMetrics(oosTrades);

  const proven =
    outOfSample.trades >= 10 &&
    outOfSample.netReturnPct > 0 &&
    outOfSample.sharpe >= 0.5 &&
    fullMetrics.profitFactor >= 1.2;
  let verdict = "Fail";
  if (proven) verdict = "Walk-forward pass (OOS positive)";
  else if (outOfSample.trades >= 10 && outOfSample.netReturnPct > 0) verdict = "Watch (OOS weak)";
  else if (fullMetrics.trades < 20) verdict = "Insufficient trades";

  const testScore = Math.max(
    0,
    Math.min(100, Math.round(50 + outOfSample.sharpe * 22 - Math.max(0, fullMetrics.maxDrawdownPct - 10) * 1.2)),
  );

  const meta = REAL_STRATEGIES.find((item) => item.id === strategyId) ?? REAL_STRATEGIES[0];

  return {
    strategyId: meta.id,
    strategyName: meta.name,
    description: meta.description,
    params: meta.params,
    metrics: fullMetrics,
    inSample,
    outOfSample,
    equityCurve,
    testReturn: testScore,
    verdict,
    proven,
    assumptions: [
      `Real NSE bhavcopy replay · ${bars.length} sessions · ${bars[0].date} → ${bars[bars.length - 1].date}`,
      `Walk-forward split: in-sample before ${splitDate}, out-of-sample from ${splitDate} (70/30 by sessions)`,
      `Position sizing: 50% of equity notional per signal · 1-session hold at close-to-close`,
      `Costs: ₹${brokeragePerTrade} brokerage per trade + ${slippageBps} bps slippage each side · total costs ₹${fullMetrics.totalCosts.toFixed(2)}`,
      "Past performance does not guarantee future returns. Not financial advice.",
    ],
  };
}

export function runRealBacktest(db, options = {}) {
  const { instrument, strategyId, years, startEquity, brokeragePerTrade, slippageBps } =
    normalizeRealBacktestOptions(options);
  const maxRow = db
    .prepare(
      instrument === "Full F&O"
        ? "SELECT MAX(trade_date) AS maxDate FROM eod_fno WHERE instrument = 'FUTSTK'"
        : "SELECT MAX(trade_date) AS maxDate FROM eod_fno WHERE symbol = ? AND instrument = 'FUTIDX'",
    )
    .get(...(instrument === "Full F&O" ? [] : [instrument]));
  const maxDate = maxRow?.maxDate;
  if (!maxDate) {
    return {
      realData: false,
      instrument,
      strategyId,
      dataSource: "Data Vault not loaded",
      years,
      costs: { brokeragePerTrade, slippageBps },
      bars: 0,
      from: "",
      to: "",
      splitDate: "",
      results: [],
      leaderboard: [],
      message:
        instrument === "Full F&O"
          ? "No FUTSTK rows in the Data Vault. Run `npm run vault:ingest -- --kind fno --from 2021-01-01 --to 2026-12-31` to load NSE bhavcopy files."
          : `No FUTIDX rows for ${instrument} in the Data Vault. Run the NSE bhavcopy loader first.`,
    };
  }

  const fromDate = shiftYears(maxDate, years);
  const bars = instrument === "Full F&O" ? loadFullFnoBars(db, fromDate, maxDate) : loadIndexBars(db, instrument, fromDate, maxDate);
  if (bars.length < 60) {
    return {
      realData: false,
      instrument,
      strategyId,
      dataSource: "Data Vault insufficient coverage",
      years,
      costs: { brokeragePerTrade, slippageBps },
      bars: bars.length,
      from: bars[0]?.date ?? "",
      to: bars[bars.length - 1]?.date ?? "",
      splitDate: "",
      results: [],
      leaderboard: [],
      message: `Only ${bars.length} sessions found for ${instrument} in ${fromDate} → ${maxDate}. At least 60 sessions are required for a real backtest.`,
    };
  }

  const optionStats = loadOptionStats(db, instrument, bars);
  const selected = strategyId === "all" ? REAL_STRATEGIES : REAL_STRATEGIES.filter((item) => item.id === strategyId);

  const results = selected.map((strategy) =>
    runStrategy({
      strategyId: strategy.id,
      bars,
      optionStats,
      startEquity,
      brokeragePerTrade,
      slippageBps,
    }),
  );

  const leaderboard = [...results]
    .sort((a, b) => b.outOfSample.sharpe - a.outOfSample.sharpe || b.metrics.sharpe - a.metrics.sharpe)
    .map((result, idx) => ({
      strategyId: result.strategyId,
      strategyName: result.strategyName,
      netReturnPct: result.metrics.netReturnPct,
      cagrPct: result.metrics.cagrPct,
      maxDrawdownPct: result.metrics.maxDrawdownPct,
      sharpe: result.metrics.sharpe,
      winRatePct: result.metrics.winRatePct,
      profitFactor: result.metrics.profitFactor,
      trades: result.metrics.trades,
      testReturn: result.testReturn,
      verdict: result.verdict,
      rank: idx + 1,
    }));

  const splitDate = bars[Math.floor(bars.length * 0.7)].date;
  return {
    realData: true,
    instrument,
    strategyId,
    dataSource: `NSE bhavcopy Data Vault · eod_fno · ${instrument} · ${bars.length} sessions`,
    years,
    costs: { brokeragePerTrade, slippageBps },
    bars: bars.length,
    from: bars[0].date,
    to: bars[bars.length - 1].date,
    splitDate,
    results,
    leaderboard,
  };
}
