import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import {
  ApiError,
  createServerTestRun,
  fetchVaultStatus,
  runServerBacktest,
  type RealBacktestResponse,
  type RealBacktestStrategyResult,
  type VaultStatus,
} from "../lib/api";
import {
  BACKTEST_INSTRUMENTS,
  BACKTEST_STRATEGIES,
  buildLeaderboard,
  runSimulatedBacktest,
  type BacktestInstrument,
  type BacktestResult,
  type LeaderboardRow,
} from "../lib/backtest";
import { validateRealBacktestInput, type RealBacktestField, type RealBacktestFieldErrors } from "../lib/backtestInput";
import { formatCompact, formatINR } from "../lib/format";
import { useMarketStore } from "../store/useMarketStore";
import { useTradingStore } from "../store/useTradingStore";
import type { TestRun } from "../types/trade";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const VALIDATION_SUMMARY = "Backtest not started — fix the highlighted fields below.";

const REAL_INSTRUMENTS: Array<{ id: string; label: string }> = [
  { id: "NIFTY", label: "NIFTY — index futures (FUTIDX) + OPTIDX chain stats" },
  { id: "BANKNIFTY", label: "BANKNIFTY — index futures (FUTIDX) + OPTIDX chain stats" },
  { id: "Full F&O", label: "Full F&O — aggregate stock futures (FUTSTK) + OPTSTK chain stats" },
];

const REAL_STRATEGIES: Array<{ id: string; name: string }> = [
  { id: "all", name: "All strategies (leaderboard)" },
  { id: "max-pain-pin", name: "Max Pain Pin" },
  { id: "straddle-pressure-short", name: "Straddle Pressure Short" },
  { id: "orb-15m", name: "Opening Range Breakout" },
  { id: "vwap-reversion", name: "VWAP Reversion" },
  { id: "pivot-bounce", name: "Pivot Bounce" },
];

function verdictFor(sharpe: number, maxDd: number): string {
  if (sharpe >= 1 && maxDd <= 15) return "Pass (simulated)";
  if (sharpe >= 0.5) return "Watch";
  return "Fail";
}

function testScore(sharpe: number, maxDd: number): number {
  const raw = 50 + sharpe * 25 - Math.max(0, maxDd - 8) * 1.5;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function BacktestPage() {
  const testRuns = useTradingStore((state) => state.testRuns);
  const addTestRun = useTradingStore((state) => state.addTestRun);
  const setPage = useMarketStore((state) => state.setPage);

  /* ---------- Real Data Vault backtest state ---------- */
  const [instrument, setInstrument] = useState("NIFTY");
  const [realStrategy, setRealStrategy] = useState("all");
  const [years, setYears] = useState("5");
  const [startEquity, setStartEquity] = useState("1000000");
  const [brokerage, setBrokerage] = useState("50");
  const [slippageBps, setSlippageBps] = useState("5");
  const [realResult, setRealResult] = useState<RealBacktestResponse | null>(null);
  const [realError, setRealError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<RealBacktestFieldErrors>({});
  const [realRunning, setRealRunning] = useState(false);
  const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultLoading, setVaultLoading] = useState(true);

  /* ---------- Model-simulated fallback state ---------- */
  const [simInstrument, setSimInstrument] = useState<BacktestInstrument>("NIFTY");
  const [simStrategyId, setSimStrategyId] = useState(BACKTEST_STRATEGIES[0].id);
  const [simYears, setSimYears] = useState(5);
  const [simResult, setSimResult] = useState<BacktestResult | null>(() =>
    runSimulatedBacktest(BACKTEST_STRATEGIES[0].id, "NIFTY", { years: 5 }),
  );
  const [simRunning, setSimRunning] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const loadVault = useCallback(async () => {
    setVaultLoading(true);
    setVaultError(null);
    try {
      setVault(await fetchVaultStatus());
    } catch (error) {
      setVault(null);
      setVaultError(error instanceof Error ? error.message : "Could not load Data Vault status.");
    } finally {
      setVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  const clearFieldError = useCallback((field: RealBacktestField) => {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setRealError((current) => (current === VALIDATION_SUMMARY ? null : current));
  }, []);

  const runRealBacktest = async () => {
    setSavedNote(null);
    setSaveError(null);
    const { values, errors } = validateRealBacktestInput({
      instrument,
      strategyId: realStrategy,
      years,
      startEquity,
      brokeragePerTrade: brokerage,
      slippageBps,
    });
    setFieldErrors(errors);
    if (!values) {
      setRealResult(null);
      setRealError(VALIDATION_SUMMARY);
      return;
    }
    setRealError(null);
    setRealRunning(true);
    try {
      const result = await runServerBacktest({
        instrument: values.instrument,
        strategyId: values.strategyId,
        years: values.years,
        startEquity: values.startEquity,
        brokeragePerTrade: values.brokeragePerTrade,
        slippageBps: values.slippageBps,
      });
      setRealResult(result);
      setSelectedStrategyId(result.results[0]?.strategyId ?? null);
      void loadVault();
    } catch (error) {
      setRealResult(null);
      setRealError(
        `Backtest failed: ${error instanceof Error ? error.message : "Could not complete the backtest. Check the inputs and try again."}`,
      );
    } finally {
      setRealRunning(false);
    }
  };

  const runSimBacktest = () => {
    setSimRunning(true);
    setSavedNote(null);
    setSimError(null);
    window.setTimeout(() => {
      try {
        setSimResult(runSimulatedBacktest(simStrategyId, simInstrument, { years: simYears }));
      } catch (error) {
        setSimResult(null);
        setSimError(error instanceof Error ? error.message : "Could not run the simulation.");
      } finally {
        setSimRunning(false);
      }
    }, 420);
  };

  const saveRealRun = async (strategy: RealBacktestStrategyResult) => {
    if (!realResult) return;
    setSaveError(null);
    const run: TestRun = {
      id: `run_${Date.now().toString(36)}`,
      name: `${strategy.strategyName} · ${realResult.instrument}`,
      instrument: realResult.instrument,
      strategy: strategy.strategyName,
      dataSource: realResult.dataSource,
      years: Number(strategy.metrics.years.toFixed(2)),
      trades: strategy.metrics.trades,
      winRate: strategy.metrics.winRatePct,
      netReturn: strategy.metrics.netReturnPct,
      cagr: strategy.metrics.cagrPct,
      maxDd: strategy.metrics.maxDrawdownPct,
      profitFactor: strategy.metrics.profitFactor,
      sharpe: Math.min(100, Math.max(-100, Number.isFinite(strategy.metrics.sharpe) ? strategy.metrics.sharpe : 0)),
      testReturn: testScore(strategy.metrics.sharpe, strategy.metrics.maxDrawdownPct),
      verdict: strategy.verdict,
      notes: `${strategy.proven ? "Walk-forward proven (OOS thresholds met)" : "Not proven"} · ${realResult.from} → ${realResult.to} · split ${realResult.splitDate} · costs brokerage ₹${realResult.costs.brokeragePerTrade}/trade + slippage ${realResult.costs.slippageBps} bps.`,
      createdAt: new Date().toISOString(),
    };
    addTestRun(run);
    try {
      await createServerTestRun({
        name: run.name,
        instrument: run.instrument,
        strategy: run.strategy,
        dataSource: run.dataSource,
        years: Math.min(10, Math.max(1, Math.round(run.years))),
        trades: run.trades,
        winRate: run.winRate,
        netReturn: run.netReturn,
        cagr: run.cagr,
        maxDd: run.maxDd,
        profitFactor: run.profitFactor,
        sharpe: run.sharpe,
        testReturn: run.testReturn,
        verdict: run.verdict,
        notes: run.notes,
      });
      setSavedNote(`Saved “${run.name}” locally and to the server test-run log.`);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Server save failed.";
      setSavedNote(`Saved “${run.name}” locally.`);
      setSaveError(`Server test-run log unavailable: ${message}`);
    }
  };

  const saveSimRun = () => {
    if (!simResult) return;
    const run: TestRun = {
      id: `run_${Date.now().toString(36)}`,
      name: `${simResult.strategy.name} · ${simResult.instrument}`,
      instrument: simResult.instrument,
      strategy: simResult.strategy.name,
      dataSource: "Model-simulated (not real historical data)",
      years: simResult.metrics.years,
      trades: simResult.metrics.trades,
      winRate: simResult.metrics.winRatePct,
      netReturn: simResult.metrics.netReturnPct,
      cagr: simResult.metrics.cagrPct,
      maxDd: simResult.metrics.maxDrawdownPct,
      profitFactor: simResult.metrics.profitFactor,
      sharpe: simResult.metrics.sharpe,
      testReturn: testScore(simResult.metrics.sharpe, simResult.metrics.maxDrawdownPct),
      verdict: verdictFor(simResult.metrics.sharpe, simResult.metrics.maxDrawdownPct),
      notes: "Model-simulated run — not real historical performance.",
      createdAt: new Date().toISOString(),
    };
    addTestRun(run);
    setSavedNote(`Saved “${run.name}” to the local run history (model-simulated).`);
  };

  const activeStrategy: RealBacktestStrategyResult | null = useMemo(() => {
    if (!realResult?.results.length) return null;
    return realResult.results.find((item) => item.strategyId === selectedStrategyId) ?? realResult.results[0];
  }, [realResult, selectedStrategyId]);

  const leaderboardColumns: Array<DataColumn<RealBacktestResponse["leaderboard"][number]>> = [
    { key: "rank", label: "#", align: "left", render: (row) => <strong>#{row.rank}</strong> },
    { key: "strategy", label: "Strategy", align: "left", render: (row) => row.strategyName },
    {
      key: "net",
      label: "Net return",
      render: (row) => <span className={row.netReturnPct >= 0 ? "text-up" : "text-down"}>{row.netReturnPct.toFixed(2)}%</span>,
    },
    { key: "cagr", label: "CAGR", render: (row) => `${row.cagrPct.toFixed(2)}%` },
    { key: "dd", label: "Max DD", render: (row) => <span className="text-down">−{row.maxDrawdownPct.toFixed(2)}%</span> },
    { key: "sharpe", label: "Sharpe", render: (row) => row.sharpe.toFixed(2) },
    { key: "win", label: "Win rate", render: (row) => `${row.winRatePct.toFixed(1)}%` },
    { key: "pf", label: "Profit factor", render: (row) => row.profitFactor.toFixed(2) },
    { key: "trades", label: "Trades", render: (row) => row.trades },
    { key: "verdict", label: "Verdict", render: (row) => <span className={`pill ${row.verdict.includes("pass") ? "pill--up" : "pill--warn"}`}>{row.verdict}</span> },
    {
      key: "action",
      label: "",
      align: "right",
      render: (row) => (
        <button type="button" className="btn-secondary btn-sm" onClick={() => setSelectedStrategyId(row.strategyId)}>
          Inspect
        </button>
      ),
    },
  ];

  const simLeaderboard = useMemo(() => buildLeaderboard(simInstrument, simYears), [simInstrument, simYears]);
  const simSelectedStrategy = BACKTEST_STRATEGIES.find((item) => item.id === simStrategyId) ?? BACKTEST_STRATEGIES[0];

  const loadSimStrategy = (strategyId: string) => {
    setSimStrategyId(strategyId);
    setSavedNote(null);
    setSimError(null);
    try {
      setSimResult(runSimulatedBacktest(strategyId, simInstrument, { years: simYears }));
    } catch (error) {
      setSimResult(null);
      setSimError(error instanceof Error ? error.message : "Could not load the simulated strategy.");
    }
  };

  const simLeaderboardColumns: Array<DataColumn<LeaderboardRow>> = [
    { key: "rank", label: "#", align: "left", render: (row) => <strong>#{row.rank}</strong> },
    { key: "strategy", label: "Strategy", align: "left", render: (row) => row.strategyName },
    {
      key: "net",
      label: "Net return",
      render: (row) => <span className={row.netReturnPct >= 0 ? "text-up" : "text-down"}>{row.netReturnPct.toFixed(2)}%</span>,
    },
    { key: "cagr", label: "CAGR", render: (row) => `${row.cagrPct.toFixed(2)}%` },
    { key: "dd", label: "Max DD", render: (row) => <span className="text-down">−{row.maxDrawdownPct.toFixed(2)}%</span> },
    { key: "sharpe", label: "Sharpe", render: (row) => row.sharpe.toFixed(2) },
    { key: "win", label: "Win rate", render: (row) => `${row.winRatePct.toFixed(1)}%` },
    { key: "pf", label: "Profit factor", render: (row) => row.profitFactor.toFixed(2) },
    { key: "trades", label: "Trades", render: (row) => row.trades },
    {
      key: "action",
      label: "",
      align: "right",
      render: (row) => (
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => loadSimStrategy(row.strategyId)}
        >
          Load
        </button>
      ),
    },
  ];

  const savedColumns: Array<DataColumn<TestRun>> = [
    {
      key: "name",
      label: "Run",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{row.name}</strong>
          <span>
            {DATE_FORMAT.format(new Date(row.createdAt))} · {row.dataSource}
          </span>
        </span>
      ),
    },
    { key: "years", label: "Years", render: (row) => row.years.toFixed(1) },
    {
      key: "net",
      label: "Net",
      render: (row) => <span className={row.netReturn >= 0 ? "text-up" : "text-down"}>{row.netReturn.toFixed(2)}%</span>,
    },
    { key: "dd", label: "Max DD", render: (row) => `−${row.maxDd.toFixed(2)}%` },
    { key: "sharpe", label: "Sharpe", render: (row) => row.sharpe.toFixed(2) },
    { key: "score", label: "Score", render: (row) => `${row.testReturn}/100` },
    { key: "verdict", label: "Verdict", render: (row) => <span className="pill pill--warn">{row.verdict}</span> },
  ];

  const simMetrics = simResult?.metrics;
  const fnoRows = vault?.counts.fno ?? 0;
  const vaultReady = fnoRows > 0;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>5-Year Backtest Lab</h1>
          <p className="page-subtitle">
            Real Data Vault replay for NIFTY, BANKNIFTY and Full F&amp;O across all strategies with costs, slippage,
            70/30 walk-forward split, equity curve and leaderboard. A strategy is only marked proven when the
            out-of-sample window passes explicit thresholds. When the vault is empty, results are never fabricated.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      {/* ---------------- Data Vault status ---------------- */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2>Data Vault Status</h2>
            <p className="card__subtitle">
              NSE bhavcopy archives imported into SQLite. Real backtests replay these rows only.
            </p>
          </div>
          <div className="page-header__right">
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => setPage("vault")}
            >
              Fetch NSE data
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => void loadVault()} disabled={vaultLoading}>
              {vaultLoading ? "Refreshing…" : "Refresh status"}
            </button>
            <DataBadge label={vaultError ? "Vault unavailable" : vaultReady ? "F&O data loaded" : "No F&O data"} />
          </div>
        </div>
        {vaultError ? (
          <div className="empty-state" role="alert">
            Could not load Data Vault status. {vaultError}
          </div>
        ) : vault ? (
          <>
            <div className="stat-grid stat-grid--four">
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Cash equity rows</div>
                <div className="stat-value stat-value--sm">{vault.counts.cash.toLocaleString("en-IN")}</div>
                <div className="stat-hint">eod_cash</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">F&amp;O rows</div>
                <div className="stat-value stat-value--sm">{vault.counts.fno.toLocaleString("en-IN")}</div>
                <div className="stat-hint">FUTIDX · FUTSTK · OPTIDX · OPTSTK</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Date range</div>
                <div className="stat-value stat-value--sm">
                  {vault.dateRange.fromDate ?? "—"} → {vault.dateRange.toDate ?? "—"}
                </div>
                <div className="stat-hint">{vault.filesStored} file(s) stored</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Backtest data ready</div>
                <div className={`stat-value stat-value--sm ${vaultReady ? "text-up" : "text-down"}`}>
                  {vaultReady ? "Yes" : "No"}
                </div>
                <div className="stat-hint">
                  F&amp;O rows · cash {vault.counts.cash.toLocaleString("en-IN")} · corporate actions{" "}
                  {vault.counts.corporateActions} · lot sizes {vault.counts.lotSizes}
                </div>
              </div>
            </div>
            {!vaultReady ? (
              <div className="empty-state">
                No F&amp;O bhavcopy rows imported yet, so real backtests cannot run. Use the Data Vault screen&apos;s
                manual toggle Fetch NSE bhavcopy button or load data from the repo root:
                <pre className="pine-code">
                  <code>{`npm run db:migrate\nnpm run vault:ingest -- --kind fno --from 2021-01-01 --to 2026-12-31 --limit 50\nnpm run vault:ingest -- --status`}</code>
                </pre>
                Backtests below refuse to fabricate results until F&amp;O sessions are present. Use the model-simulated lab
                at the bottom of this page for clearly-labelled practice only.
                <button type="button" className="btn-secondary" onClick={() => setPage("vault")}>
                  Open Data Vault fetch &amp; monitor
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="skeleton-grid" aria-busy="true">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        )}
      </section>

      {/* ---------------- Real backtest runner ---------------- */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2>Real Data Vault Backtest</h2>
            <p className="card__subtitle">
              Replays stored sessions with brokerage + slippage, 70% in-sample / 30% out-of-sample walk-forward split.
            </p>
          </div>
          <DataBadge label="Real data only" />
        </div>
        <div className="provider-form">
          <label className={`field${fieldErrors.instrument ? " field--invalid" : ""}`}>
            <span>Instrument</span>
            <select
              value={instrument}
              aria-invalid={fieldErrors.instrument ? true : undefined}
              aria-describedby={fieldErrors.instrument ? "backtest-instrument-error" : undefined}
              onChange={(event) => {
                setInstrument(event.target.value);
                clearFieldError("instrument");
              }}
            >
              {REAL_INSTRUMENTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            {fieldErrors.instrument ? (
              <span id="backtest-instrument-error" className="field__error" role="alert">
                {fieldErrors.instrument}
              </span>
            ) : null}
          </label>
          <label className={`field${fieldErrors.strategyId ? " field--invalid" : ""}`}>
            <span>Strategy</span>
            <select
              value={realStrategy}
              aria-invalid={fieldErrors.strategyId ? true : undefined}
              aria-describedby={fieldErrors.strategyId ? "backtest-strategy-error" : undefined}
              onChange={(event) => {
                setRealStrategy(event.target.value);
                clearFieldError("strategyId");
              }}
            >
              {REAL_STRATEGIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {fieldErrors.strategyId ? (
              <span id="backtest-strategy-error" className="field__error" role="alert">
                {fieldErrors.strategyId}
              </span>
            ) : null}
          </label>
          <label className={`field${fieldErrors.years ? " field--invalid" : ""}`}>
            <span>Window (years)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={10}
              step={1}
              value={years}
              aria-invalid={fieldErrors.years ? true : undefined}
              aria-describedby={fieldErrors.years ? "backtest-years-error" : undefined}
              onChange={(event) => {
                setYears(event.target.value);
                clearFieldError("years");
              }}
            />
            {fieldErrors.years ? (
              <span id="backtest-years-error" className="field__error" role="alert">
                {fieldErrors.years}
              </span>
            ) : null}
          </label>
          <label className={`field${fieldErrors.startEquity ? " field--invalid" : ""}`}>
            <span>Starting capital (₹)</span>
            <input
              type="number"
              inputMode="numeric"
              min={10000}
              step={10000}
              value={startEquity}
              aria-invalid={fieldErrors.startEquity ? true : undefined}
              aria-describedby={fieldErrors.startEquity ? "backtest-start-equity-error" : undefined}
              onChange={(event) => {
                setStartEquity(event.target.value);
                clearFieldError("startEquity");
              }}
            />
            {fieldErrors.startEquity ? (
              <span id="backtest-start-equity-error" className="field__error" role="alert">
                {fieldErrors.startEquity}
              </span>
            ) : null}
          </label>
          <label className={`field${fieldErrors.brokeragePerTrade ? " field--invalid" : ""}`}>
            <span>Brokerage per trade (₹)</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={10000}
              step={5}
              value={brokerage}
              aria-invalid={fieldErrors.brokeragePerTrade ? true : undefined}
              aria-describedby={fieldErrors.brokeragePerTrade ? "backtest-brokerage-error" : undefined}
              onChange={(event) => {
                setBrokerage(event.target.value);
                clearFieldError("brokeragePerTrade");
              }}
            />
            {fieldErrors.brokeragePerTrade ? (
              <span id="backtest-brokerage-error" className="field__error" role="alert">
                {fieldErrors.brokeragePerTrade}
              </span>
            ) : null}
          </label>
          <label className={`field${fieldErrors.slippageBps ? " field--invalid" : ""}`}>
            <span>Slippage (bps)</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={500}
              step={1}
              value={slippageBps}
              aria-invalid={fieldErrors.slippageBps ? true : undefined}
              aria-describedby={fieldErrors.slippageBps ? "backtest-slippage-error" : undefined}
              onChange={(event) => {
                setSlippageBps(event.target.value);
                clearFieldError("slippageBps");
              }}
            />
            {fieldErrors.slippageBps ? (
              <span id="backtest-slippage-error" className="field__error" role="alert">
                {fieldErrors.slippageBps}
              </span>
            ) : null}
          </label>
        </div>
        <div className="modal__actions">
          <button type="button" className="btn-primary" onClick={() => void runRealBacktest()} disabled={realRunning}>
            {realRunning ? "Replaying Data Vault…" : "Run real backtest"}
          </button>
          <span className="stat-hint">
            Costs modelled: ₹{brokerage.trim() || "0"}/trade + {slippageBps.trim() || "0"} bps slippage per side. Proven
            requires OOS trades ≥ 10, OOS net &gt; 0, OOS Sharpe ≥ 0.5 and profit factor ≥ 1.2.
          </span>
        </div>
        {realError ? (
          <p className="form-error" role="alert">
            {realError}
          </p>
        ) : null}
        {realRunning ? (
          <div className="skeleton-grid" aria-busy="true">
            <div className="skeleton-card skeleton-card--wide" />
            <div className="skeleton-card" />
          </div>
        ) : null}
      </section>

      {realResult && !realRunning ? (
        realResult.realData && activeStrategy ? (
          <>
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>
                    {activeStrategy.strategyName} · {realResult.instrument}
                  </h2>
                  <p className="card__subtitle">
                    {realResult.dataSource} · {realResult.from} → {realResult.to} · {realResult.bars} sessions ·{" "}
                    {realResult.costs.brokeragePerTrade}₹/trade + {realResult.costs.slippageBps} bps slippage
                  </p>
                </div>
                <div className="page-header__right">
                  <span className={`pill ${activeStrategy.proven ? "pill--up" : "pill--warn"}`}>
                    {activeStrategy.proven ? "Proven on OOS" : "Not proven"}
                  </span>
                  <DataBadge label="Real Data Vault results" />
                </div>
              </div>
              <div className="stat-grid stat-grid--six">
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Net return (after costs)</div>
                  <div className={`stat-value ${activeStrategy.metrics.netReturnPct >= 0 ? "text-up" : "text-down"}`}>
                    {activeStrategy.metrics.netReturnPct.toFixed(2)}%
                  </div>
                  <div className="stat-hint">Final {formatCompact(activeStrategy.metrics.finalEquity)}</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">CAGR</div>
                  <div className="stat-value">{activeStrategy.metrics.cagrPct.toFixed(2)}%</div>
                  <div className="stat-hint">{activeStrategy.metrics.years.toFixed(2)} years</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Max drawdown</div>
                  <div className="stat-value text-down">−{activeStrategy.metrics.maxDrawdownPct.toFixed(2)}%</div>
                  <div className="stat-hint">Peak-to-trough equity</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Sharpe</div>
                  <div className="stat-value">{activeStrategy.metrics.sharpe.toFixed(2)}</div>
                  <div className="stat-hint">Daily returns × √252</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Win rate</div>
                  <div className="stat-value">{activeStrategy.metrics.winRatePct.toFixed(1)}%</div>
                  <div className="stat-hint">
                    {activeStrategy.metrics.wins}W / {activeStrategy.metrics.losses}L · {activeStrategy.metrics.trades} trades
                  </div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Profit factor</div>
                  <div className="stat-value">{activeStrategy.metrics.profitFactor.toFixed(2)}</div>
                  <div className="stat-hint">Total costs {formatINR(activeStrategy.metrics.totalCosts)}</div>
                </div>
              </div>

              <div className="grid-2">
                <div className="card">
                  <h3>In-sample (70%)</h3>
                  <p className="stat-hint">
                    {activeStrategy.inSample.from} → {activeStrategy.inSample.to}
                  </p>
                  <div className="rr-stats">
                    <div>
                      <div className="stat-label">Trades</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.inSample.trades}</div>
                    </div>
                    <div>
                      <div className="stat-label">Net return</div>
                      <div className={`stat-value stat-value--sm ${activeStrategy.inSample.netReturnPct >= 0 ? "text-up" : "text-down"}`}>
                        {activeStrategy.inSample.netReturnPct.toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="stat-label">Sharpe</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.inSample.sharpe.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="stat-label">Win rate</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.inSample.winRatePct.toFixed(1)}%</div>
                    </div>
                  </div>
                </div>
                <div className="card">
                  <h3>Out-of-sample (30%) · walk-forward</h3>
                  <p className="stat-hint">
                    {activeStrategy.outOfSample.from} → {activeStrategy.outOfSample.to} · split {realResult.splitDate}
                  </p>
                  <div className="rr-stats">
                    <div>
                      <div className="stat-label">Trades</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.outOfSample.trades}</div>
                    </div>
                    <div>
                      <div className="stat-label">Net return</div>
                      <div className={`stat-value stat-value--sm ${activeStrategy.outOfSample.netReturnPct >= 0 ? "text-up" : "text-down"}`}>
                        {activeStrategy.outOfSample.netReturnPct.toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="stat-label">Sharpe</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.outOfSample.sharpe.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="stat-label">Win rate</div>
                      <div className="stat-value stat-value--sm">{activeStrategy.outOfSample.winRatePct.toFixed(1)}%</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={activeStrategy.equityCurve} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="realEquityFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34d399" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                    <XAxis dataKey="label" stroke="#8b9bb6" fontSize={11} minTickGap={28} tickLine={false} />
                    <YAxis
                      stroke="#8b9bb6"
                      fontSize={11}
                      tickLine={false}
                      width={72}
                      tickFormatter={(value: number) => formatCompact(value)}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{ background: "#0d1628", border: "1px solid #24314d", borderRadius: 10, fontSize: 12 }}
                      labelStyle={{ color: "#8b9bb6" }}
                      formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Equity"]}
                    />
                    <Area type="monotone" dataKey="equity" stroke="#34d399" strokeWidth={2} fill="url(#realEquityFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <ul className="check-list">
                {activeStrategy.assumptions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <FormulaNote
                label="Metrics formulas"
                formula="Net return = (final ÷ start − 1) × 100 · CAGR = (final ÷ start)^(1/years) − 1 · Sharpe = mean(daily return) ÷ std(daily return) × √252 · Max DD = max peak-to-trough decline · Profit factor = gross wins ÷ gross losses"
                inputs={`Start ${formatINR(realResult.results[0]?.metrics.startEquity ?? 0)} · costs ${realResult.costs.brokeragePerTrade}₹/trade + ${realResult.costs.slippageBps} bps · sessions ${realResult.bars} · split ${realResult.splitDate}`}
              />
              <div className="modal__actions">
                <button type="button" className="btn-secondary" onClick={() => void saveRealRun(activeStrategy)}>
                  Save this run
                </button>
                <span className="stat-hint">
                  Verdict: <strong>{activeStrategy.verdict}</strong>. Past simulated/real replay performance does not
                  guarantee future results. Not financial advice.
                </span>
              </div>
              {savedNote ? <p className="form-success">{savedNote}</p> : null}
              {saveError ? <p className="form-error">{saveError}</p> : null}
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Strategy Leaderboard · {realResult.instrument}</h2>
                  <p className="card__subtitle">
                    Ranked by Sharpe over {realResult.from} → {realResult.to} with costs. Click Inspect to switch the
                    equity curve and metrics above.
                  </p>
                </div>
                <DataBadge label="Real data" />
              </div>
              <DataTable
                columns={leaderboardColumns}
                rows={realResult.leaderboard}
                rowKey={(row) => row.strategyId}
                rowClassName={(row) => (row.strategyId === activeStrategy.strategyId ? "row-atm" : "")}
                minWidth={1040}
                ariaLabel="Real strategy leaderboard"
              />
            </section>
          </>
        ) : (
          <section className="card">
            <div className="card__header">
              <div>
                <h2>No real results generated</h2>
                <p className="card__subtitle">The Data Vault has no usable rows for this request.</p>
              </div>
              <DataBadge label="Not fabricated" />
            </div>
            <div className="empty-state">{realResult.message ?? "Not enough data in the Data Vault for this backtest."}</div>
            <p className="card__footnote">
              Nothing was simulated or substituted for real history. Load bhavcopy data with <code>npm run vault:ingest</code>{" "}
              and run again.
            </p>
          </section>
        )
      ) : null}

      {/* ---------------- Saved runs ---------------- */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2>Saved Runs</h2>
            <p className="card__subtitle">
              Saved from this browser (local storage). Real vault runs also post to the server test-run log when the
              backend is running.
            </p>
          </div>
          <DataBadge />
        </div>
        <DataTable
          columns={savedColumns}
          rows={testRuns}
          rowKey={(row) => row.id}
          minWidth={820}
          ariaLabel="Saved backtest runs"
          emptyMessage="No saved runs yet. Run a backtest above and press Save run."
        />
      </section>

      {/* ---------------- Model-simulated fallback ---------------- */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2>Model-Simulated Lab (clearly labelled fallback)</h2>
            <p className="card__subtitle">
              Synthetic Monte-Carlo-style practice engine. Not real historical performance. Use only when the Data Vault
              is empty.
            </p>
          </div>
          <DataBadge label="Model-simulated · not real data" />
        </div>
        <div className="radar-controls">
          <label className="field field--inline">
            <span>Instrument</span>
            <select value={simInstrument} onChange={(event) => setSimInstrument(event.target.value as BacktestInstrument)}>
              {(Object.keys(BACKTEST_INSTRUMENTS) as BacktestInstrument[]).map((item) => (
                <option key={item} value={item}>
                  {item} — {BACKTEST_INSTRUMENTS[item].label}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Strategy</span>
            <select value={simStrategyId} onChange={(event) => setSimStrategyId(event.target.value)}>
              {BACKTEST_STRATEGIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Window</span>
            <select value={simYears} onChange={(event) => setSimYears(Number(event.target.value))}>
              {[1, 3, 5].map((item) => (
                <option key={item} value={item}>
                  {item} year{item === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-secondary" onClick={runSimBacktest} disabled={simRunning}>
            {simRunning ? "Running simulation…" : "Run simulation"}
          </button>
          <button type="button" className="btn-secondary" onClick={saveSimRun} disabled={!simResult || simRunning}>
            Save simulated run
          </button>
        </div>
        <p className="stat-hint">{simSelectedStrategy.description}</p>
        {simError ? (
          <p className="form-error" role="alert">
            Simulation failed: {simError}
          </p>
        ) : null}

        {simRunning ? (
          <div className="skeleton-grid" aria-busy="true">
            <div className="skeleton-card skeleton-card--wide" />
            <div className="skeleton-card" />
          </div>
        ) : null}

        {!simRunning && simResult && simMetrics ? (
          <>
            <div className="stat-grid stat-grid--six">
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Net return</div>
                <div className={`stat-value ${simMetrics.netReturnPct >= 0 ? "text-up" : "text-down"}`}>
                  {simMetrics.netReturnPct.toFixed(2)}%
                </div>
                <div className="stat-hint">Final {formatCompact(simMetrics.finalEquity)}</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">CAGR</div>
                <div className="stat-value">{simMetrics.cagrPct.toFixed(2)}%</div>
                <div className="stat-hint">Annualised</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Max drawdown</div>
                <div className="stat-value text-down">−{simMetrics.maxDrawdownPct.toFixed(2)}%</div>
                <div className="stat-hint">Peak-to-trough</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Sharpe</div>
                <div className="stat-value">{simMetrics.sharpe.toFixed(2)}</div>
                <div className="stat-hint">Monthly returns × √12</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Win rate</div>
                <div className="stat-value">{simMetrics.winRatePct.toFixed(1)}%</div>
                <div className="stat-hint">
                  {simMetrics.wins}W / {simMetrics.losses}L · {simMetrics.trades} trades
                </div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Profit factor</div>
                <div className="stat-value">{simMetrics.profitFactor.toFixed(2)}</div>
                <div className="stat-hint">Gross win ÷ gross loss</div>
              </div>
            </div>

            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={simResult.equityCurve} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="label" stroke="#8b9bb6" fontSize={11} minTickGap={28} tickLine={false} />
                  <YAxis
                    stroke="#8b9bb6"
                    fontSize={11}
                    tickLine={false}
                    width={72}
                    tickFormatter={(value: number) => formatCompact(value)}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip
                    contentStyle={{ background: "#0d1628", border: "1px solid #24314d", borderRadius: 10, fontSize: 12 }}
                    labelStyle={{ color: "#8b9bb6" }}
                    formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Equity"]}
                  />
                  <Area type="monotone" dataKey="equity" stroke="#60a5fa" strokeWidth={2} fill="url(#equityFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <FormulaNote
              label="Model assumptions"
              formula="Equity(t) = Equity(t−1) × (1 + edge + σ·z) · Sharpe = mean(monthly return) ÷ std(monthly return) × √12 · CAGR = (final ÷ start)^(1/years) − 1"
              inputs={simResult.assumptions.join(" · ")}
            />
            <p className="card__footnote">
              Model-simulated only. Not real historical performance and not financial advice.
            </p>

            <h3>Simulated Strategy Leaderboard · {simInstrument}</h3>
            <DataTable
              columns={simLeaderboardColumns}
              rows={simLeaderboard}
              rowKey={(row) => row.strategyId}
              rowClassName={(row) => (row.strategyId === simStrategyId ? "row-atm" : "")}
              minWidth={900}
              ariaLabel="Simulated strategy leaderboard"
            />
          </>
        ) : null}
      </section>
    </div>
  );
}
