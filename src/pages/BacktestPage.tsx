import { useMemo, useState } from "react";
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
import {
  BACKTEST_INSTRUMENTS,
  BACKTEST_STRATEGIES,
  buildLeaderboard,
  runSimulatedBacktest,
  type BacktestInstrument,
  type BacktestResult,
  type LeaderboardRow,
} from "../lib/backtest";
import { formatCompact, formatINR } from "../lib/format";
import { useTradingStore } from "../store/useTradingStore";
import type { TestRun } from "../types/trade";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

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

  const [instrument, setInstrument] = useState<BacktestInstrument>("NIFTY");
  const [strategyId, setStrategyId] = useState(BACKTEST_STRATEGIES[0].id);
  const [years, setYears] = useState(5);
  const [result, setResult] = useState<BacktestResult | null>(() => runSimulatedBacktest(BACKTEST_STRATEGIES[0].id, "NIFTY", { years: 5 }));
  const [running, setRunning] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const leaderboard = useMemo(() => buildLeaderboard(instrument, years), [instrument, years]);
  const selectedStrategy = BACKTEST_STRATEGIES.find((item) => item.id === strategyId) ?? BACKTEST_STRATEGIES[0];

  const runBacktest = () => {
    setRunning(true);
    setSavedNote(null);
    window.setTimeout(() => {
      setResult(runSimulatedBacktest(strategyId, instrument, { years }));
      setRunning(false);
    }, 420);
  };

  const saveRun = () => {
    if (!result) return;
    const run: TestRun = {
      id: `run_${Date.now().toString(36)}`,
      name: `${result.strategy.name} · ${result.instrument}`,
      instrument: result.instrument,
      strategy: result.strategy.name,
      dataSource: "Model-simulated (no bhavcopy loaded)",
      years: result.metrics.years,
      trades: result.metrics.trades,
      winRate: result.metrics.winRatePct,
      netReturn: result.metrics.netReturnPct,
      cagr: result.metrics.cagrPct,
      maxDd: result.metrics.maxDrawdownPct,
      profitFactor: result.metrics.profitFactor,
      sharpe: result.metrics.sharpe,
      testReturn: testScore(result.metrics.sharpe, result.metrics.maxDrawdownPct),
      verdict: verdictFor(result.metrics.sharpe, result.metrics.maxDrawdownPct),
      notes: "Model-simulated run — not real historical performance.",
      createdAt: new Date().toISOString(),
    };
    addTestRun(run);
    setSavedNote(`Saved “${run.name}” to the run history.`);
  };

  const leaderboardColumns: Array<DataColumn<LeaderboardRow>> = [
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
          onClick={() => {
            setStrategyId(row.strategyId);
            setResult(runSimulatedBacktest(row.strategyId, instrument, { years }));
            setSavedNote(null);
          }}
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
          <span>{DATE_FORMAT.format(new Date(row.createdAt))} · {row.dataSource}</span>
        </span>
      ),
    },
    { key: "years", label: "Years", render: (row) => row.years },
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

  const metrics = result?.metrics;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Testing Build · Issue #6</div>
          <h1>5-Year Backtest Lab</h1>
          <p className="page-subtitle">
            NIFTY, BANKNIFTY and Full F&amp;O strategy tests with equity curve and leaderboard. Results are
            model-simulated until the NSE bhavcopy Data Vault (2021–2026) is loaded.
          </p>
        </div>
        <div className="page-header__right">
          <DataBadge label="Model-simulated · Data Vault not loaded" />
        </div>
      </header>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Run Configuration</h2>
            <p className="card__subtitle">{selectedStrategy.description}</p>
          </div>
          <DataBadge />
        </div>
        <div className="radar-controls">
          <label className="field field--inline">
            <span>Instrument</span>
            <select value={instrument} onChange={(event) => setInstrument(event.target.value as BacktestInstrument)}>
              {(Object.keys(BACKTEST_INSTRUMENTS) as BacktestInstrument[]).map((item) => (
                <option key={item} value={item}>
                  {item} — {BACKTEST_INSTRUMENTS[item].label}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Strategy</span>
            <select value={strategyId} onChange={(event) => setStrategyId(event.target.value)}>
              {BACKTEST_STRATEGIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Window</span>
            <select value={years} onChange={(event) => setYears(Number(event.target.value))}>
              {[1, 3, 5].map((item) => (
                <option key={item} value={item}>
                  {item} year{item === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-primary" onClick={runBacktest} disabled={running}>
            {running ? "Running simulation…" : "Run backtest (simulated)"}
          </button>
          <button type="button" className="btn-secondary" onClick={saveRun} disabled={!result || running}>
            Save run
          </button>
        </div>
        {savedNote ? <p className="form-success">{savedNote}</p> : null}
      </section>

      {running ? (
        <div className="skeleton-grid" aria-busy="true">
          <div className="skeleton-card skeleton-card--wide" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      ) : null}

      {!running && result && metrics ? (
        <>
          <section className="card">
            <div className="card__header">
              <div>
                <h2>
                  {result.strategy.name} · {result.instrument}
                </h2>
                <p className="card__subtitle">
                  {metrics.years}-year model simulation from {formatINR(metrics.startEquity)} starting capital.
                </p>
              </div>
              <DataBadge label="Model-simulated results" />
            </div>
            <div className="stat-grid stat-grid--six">
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Net return</div>
                <div className={`stat-value ${metrics.netReturnPct >= 0 ? "text-up" : "text-down"}`}>
                  {metrics.netReturnPct.toFixed(2)}%
                </div>
                <div className="stat-hint">Final {formatCompact(metrics.finalEquity)}</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">CAGR</div>
                <div className="stat-value">{metrics.cagrPct.toFixed(2)}%</div>
                <div className="stat-hint">Annualised</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Max drawdown</div>
                <div className="stat-value text-down">−{metrics.maxDrawdownPct.toFixed(2)}%</div>
                <div className="stat-hint">Peak-to-trough</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Sharpe</div>
                <div className="stat-value">{metrics.sharpe.toFixed(2)}</div>
                <div className="stat-hint">Monthly returns × √12</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Win rate</div>
                <div className="stat-value">{metrics.winRatePct.toFixed(1)}%</div>
                <div className="stat-hint">{metrics.wins}W / {metrics.losses}L · {metrics.trades} trades</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Profit factor</div>
                <div className="stat-value">{metrics.profitFactor.toFixed(2)}</div>
                <div className="stat-hint">Gross win ÷ gross loss</div>
              </div>
            </div>

            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={result.equityCurve} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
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
              inputs={result.assumptions.join(" · ")}
            />
            <p className="card__footnote">
              Model-simulated only. Not real historical performance and not financial advice. Replace with real bhavcopy
              replay once Issue #3 Data Vault is loaded.
            </p>
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Strategy Leaderboard · {instrument}</h2>
                <p className="card__subtitle">Ranked by simulated Sharpe ratio over {years} year{years === 1 ? "" : "s"}. Click Load to inspect a strategy.</p>
              </div>
              <DataBadge />
            </div>
            <DataTable
              columns={leaderboardColumns}
              rows={leaderboard}
              rowKey={(row) => row.strategyId}
              rowClassName={(row) => (row.strategyId === strategyId ? "row-atm" : "")}
              minWidth={900}
              ariaLabel="Strategy leaderboard"
            />
          </section>
        </>
      ) : null}

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Saved Runs</h2>
            <p className="card__subtitle">Runs saved from this browser (local storage). All labelled model-simulated.</p>
          </div>
          <DataBadge />
        </div>
        <DataTable
          columns={savedColumns}
          rows={testRuns}
          rowKey={(row) => row.id}
          minWidth={820}
          ariaLabel="Saved backtest runs"
          emptyMessage="No saved runs yet. Configure a backtest above and press Save run."
        />
      </section>
    </div>
  );
}
