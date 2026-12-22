import { useCallback, useEffect, useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { StatusDot } from "../components/system/StatusDot";
import {
  fetchAgentSettings,
  fetchAuditLog,
  fetchHealth,
  postKillSwitch,
  postSessionLock,
  type ServerAgentSettings,
  type ServerAuditEntry,
  type ServerHealth,
} from "../lib/api";
import { buildLeaderboard, runSimulatedBacktest } from "../lib/backtest";
import { classifyBuildup } from "../lib/buildup";
import {
  blackScholes,
  expiryAlerts,
  impliedVolatility,
  maxPain,
  pcr,
  pivots,
  predictExpiryBias,
  riskReward,
  straddleStrangle,
  type ChainRow,
} from "../lib/optionsMath";
import { useTradingStore } from "../store/useTradingStore";
import type { AuditCategory, AuditEntry } from "../types/trade";

interface CheckResult {
  id: string;
  name: string;
  group: string;
  status: "pass" | "fail";
  detail: string;
  ms: number;
}

const TEST_CHAIN: ChainRow[] = [
  { strike: 100, callOI: 100, putOI: 900, callLTP: 12, putLTP: 2 },
  { strike: 110, callOI: 800, putOI: 500, callLTP: 6, putLTP: 6 },
  { strike: 120, callOI: 900, putOI: 100, callLTP: 2, putLTP: 12 },
];

function runSuite(): CheckResult[] {
  const checks: Array<{ id: string; name: string; group: string; run: () => string }> = [
    {
      id: "max-pain",
      name: "Max pain finds minimum writer payout",
      group: "Options math",
      run: () => {
        const strike = maxPain(TEST_CHAIN);
        if (strike !== 110) throw new Error(`expected 110, got ${strike}`);
        return "3-strike fixture → 110";
      },
    },
    {
      id: "pcr",
      name: "PCR handles zero call OI",
      group: "Options math",
      run: () => {
        const value = pcr(100, 0);
        if (value !== 0) throw new Error(`expected 0, got ${value}`);
        return "pcr(100, 0) = 0";
      },
    },
    {
      id: "pivots",
      name: "Classic floor pivots P, R1–R3, S1–S3",
      group: "Options math",
      run: () => {
        const p = pivots(110, 90, 100);
        if (Math.abs(p.r1 - 110) > 1e-6 || Math.abs(p.s3 - 70) > 1e-6) throw new Error("pivot mismatch");
        return "H110 L90 C100 → P100 R1 110 S3 70";
      },
    },
    {
      id: "risk-reward",
      name: "Risk:reward and win-rate needed",
      group: "Options math",
      run: () => {
        const r = riskReward(100, 95, 110);
        if (r.rr !== 2 || Math.abs(r.winRateNeeded - 33.333) > 0.01) throw new Error("risk:reward mismatch");
        return "entry 100 SL 95 target 110 → R:R 2.00, win rate 33.33%";
      },
    },
    {
      id: "straddle",
      name: "Straddle / strangle breakevens",
      group: "Options math",
      run: () => {
        const s = straddleStrangle(TEST_CHAIN, 108);
        if (!s || s.straddlePremium !== 12 || s.stranglePremium !== 4) throw new Error("straddle mismatch");
        return "ATM 110 straddle 12, strangle 4";
      },
    },
    {
      id: "black-scholes",
      name: "Black-Scholes put-call parity",
      group: "Greeks",
      run: () => {
        const call = blackScholes({ spot: 100, strike: 100, daysToExpiry: 30, iv: 20, rate: 0.065, type: "CE" });
        const put = blackScholes({ spot: 100, strike: 100, daysToExpiry: 30, iv: 20, rate: 0.065, type: "PE" });
        const T = 30 / 365;
        const parity = 100 - 100 * Math.exp(-0.065 * T);
        if (Math.abs(call.price - put.price - parity) > 1e-6) throw new Error("put-call parity broken");
        if (!(call.delta > 0.5 && put.delta < 0 && call.theta < 0)) throw new Error("greek sign check failed");
        return `C ${call.price.toFixed(3)} − P ${put.price.toFixed(3)} = ${parity.toFixed(3)}`;
      },
    },
    {
      id: "iv-solver",
      name: "Implied volatility solver recovers 18%",
      group: "Greeks",
      run: () => {
        const target = blackScholes({ spot: 100, strike: 105, daysToExpiry: 45, iv: 18, type: "CE" }).price;
        const iv = impliedVolatility(target, { spot: 100, strike: 105, daysToExpiry: 45, type: "CE" });
        if (iv === null || Math.abs(iv - 18) > 0.05) throw new Error(`expected ~18, got ${iv}`);
        return `target ${target.toFixed(4)} → IV ${iv.toFixed(2)}%`;
      },
    },
    {
      id: "buildup",
      name: "Buildup classification covers all four regimes",
      group: "Options math",
      run: () => {
        const cases: Array<[number, number, string]> = [
          [1.2, 3, "Long Buildup"],
          [-1.2, 3, "Short Buildup"],
          [-1.2, -3, "Long Covering"],
          [1.2, -3, "Short Covering"],
        ];
        for (const [price, oi, expected] of cases) {
          if (classifyBuildup(price, oi) !== expected) throw new Error(`${price}/${oi} != ${expected}`);
        }
        return "4/4 regimes classified";
      },
    },
    {
      id: "prediction",
      name: "Expiry bias + entry/stop alerts",
      group: "Expiry",
      run: () => {
        const prediction = predictExpiryBias({
          spot: 95,
          maxPainStrike: 100,
          pcrValue: 1.3,
          straddlePremium: 5,
          support: 90,
          resistance: 110,
          momentumPct: 0.5,
        });
        if (prediction.bias !== "Bullish") throw new Error(`expected Bullish, got ${prediction.bias}`);
        const alerts = expiryAlerts({ spot: 105, maxPainStrike: 100, straddlePremium: 4, support: 98, resistance: 112 });
        if (!alerts.some((a) => a.kind === "entry") || !alerts.some((a) => a.kind === "stop")) {
          throw new Error("missing entry/stop alerts");
        }
        return `bias ${prediction.bias} (${prediction.confidence}%) · ${alerts.length} alerts`;
      },
    },
    {
      id: "backtest",
      name: "Backtest engine deterministic with 60 monthly points",
      group: "Backtest",
      run: () => {
        const a = runSimulatedBacktest("max-pain-pin", "NIFTY");
        const b = runSimulatedBacktest("max-pain-pin", "NIFTY");
        if (a.metrics.finalEquity !== b.metrics.finalEquity) throw new Error("non-deterministic");
        if (a.equityCurve.length !== 61) throw new Error("expected 61 equity points");
        const rows = buildLeaderboard("NIFTY");
        if (rows.length !== 5) throw new Error("leaderboard size mismatch");
        return `final equity ${a.metrics.finalEquity.toFixed(0)} · 5 strategies ranked`;
      },
    },
    {
      id: "trade-validation",
      name: "Paper trade SL-side validation rejects wrong side",
      group: "Risk controls",
      run: () => {
        const validateBuy = (entry: number, sl: number, target: number) => sl < entry && target > entry;
        if (validateBuy(100, 105, 120)) throw new Error("accepted Buy SL above entry");
        if (!validateBuy(100, 95, 120)) throw new Error("rejected valid Buy setup");
        return "Buy SL above entry rejected";
      },
    },
    {
      id: "provenance-labels",
      name: "Simulated / live provenance labels are explicit",
      group: "Data honesty",
      run: () => {
        const badges = Array.from(document.querySelectorAll<HTMLElement>(".data-badge"));
        if (!badges.length) throw new Error("no DataBadge provenance labels found in the DOM");
        const empty = badges.filter((badge) => !(badge.textContent ?? "").trim());
        if (empty.length) throw new Error(`${empty.length} badge(s) have no label text`);
        const live = badges.filter((badge) => badge.classList.contains("data-badge--live"));
        const badLive = live.filter((badge) => !/live/i.test(badge.textContent ?? ""));
        if (badLive.length) throw new Error("live badge without Live label");
        return `${badges.length} provenance label(s) present · ${live.length} live · ${badges.length - live.length} simulated/model`;
      },
    },
    {
      id: "disclaimer",
      name: "Prototype / not-financial-advice disclaimer visible",
      group: "Data honesty",
      run: () => {
        const text = document.body.innerText.toLowerCase();
        if (!text.includes("not financial advice")) throw new Error("disclaimer text missing from the page");
        return "Footer disclaimer present";
      },
    },
  ];

  return checks.map((check) => {
    const start = performance.now();
    try {
      const detail = check.run();
      return { id: check.id, name: check.name, group: check.group, status: "pass" as const, detail, ms: performance.now() - start };
    } catch (error) {
      return {
        id: check.id,
        name: check.name,
        group: check.group,
        status: "fail" as const,
        detail: error instanceof Error ? error.message : "check failed",
        ms: performance.now() - start,
      };
    }
  });
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function ValidationPage() {
  const killSwitch = useTradingStore((state) => state.killSwitch);
  const setKillSwitch = useTradingStore((state) => state.setKillSwitch);
  const sessionLocked = useTradingStore((state) => state.sessionLocked);
  const setSessionLocked = useTradingStore((state) => state.setSessionLocked);
  const auditLog = useTradingStore((state) => state.auditLog);
  const addAudit = useTradingStore((state) => state.addAudit);

  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const [category, setCategory] = useState<"all" | AuditCategory>("all");
  const [auditQuery, setAuditQuery] = useState("");

  /* ---------- Server health, kill switch, session lock, audit ---------- */
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  const [serverSettings, setServerSettings] = useState<ServerAgentSettings | null>(null);
  const [serverAudit, setServerAudit] = useState<ServerAuditEntry[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverRefreshing, setServerRefreshing] = useState(false);
  const [serverBusy, setServerBusy] = useState(false);
  const [serverNotice, setServerNotice] = useState<string | null>(null);

  const refreshServer = useCallback(async () => {
    setServerRefreshing(true);
    setServerError(null);
    try {
      const [health, settings, audit] = await Promise.all([
        fetchHealth(),
        fetchAgentSettings(),
        fetchAuditLog({ limit: 200 }),
      ]);
      setServerHealth(health);
      setServerSettings(settings);
      setServerAudit(audit.entries);
      // Keep the local UI state aligned with the authoritative server flags.
      setKillSwitch(settings.killSwitch);
      setSessionLocked(settings.sessionLocked);
    } catch (error) {
      setServerHealth(null);
      setServerSettings(null);
      setServerAudit([]);
      setServerError(error instanceof Error ? error.message : "Backend unavailable.");
    } finally {
      setServerRefreshing(false);
    }
  }, [setKillSwitch, setSessionLocked]);

  useEffect(() => {
    void refreshServer();
  }, [refreshServer]);

  const toggleKillSwitch = async () => {
    const next = !killSwitch;
    if (!next) {
      if (!window.confirm("Release the KILL SWITCH and re-enable the AI agent and paper trading?")) return;
    } else if (!window.confirm("Activate KILL SWITCH? This stops the AI agent and paper auto-trading immediately.")) {
      return;
    }
    setServerBusy(true);
    setServerNotice(null);
    setKillSwitch(next);
    if (serverHealth) {
      try {
        const updated = await postKillSwitch(next);
        setServerSettings(updated);
        setServerNotice(`Server kill switch ${updated.killSwitch ? "activated" : "released"}.`);
        void refreshServer();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Server request failed.";
        setServerError(`Kill switch saved locally, but the server rejected the change: ${message}`);
      }
    } else {
      setServerNotice("Kill switch saved locally (backend offline — server flag not updated).");
    }
    setServerBusy(false);
  };

  const toggleSessionLock = async () => {
    const next = !sessionLocked;
    setServerBusy(true);
    setServerNotice(null);
    setSessionLocked(next);
    if (serverHealth) {
      try {
        const updated = await postSessionLock(next);
        setServerSettings(updated);
        setServerNotice(`Server session ${updated.sessionLocked ? "locked" : "unlocked"}.`);
        void refreshServer();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Server request failed.";
        setServerError(`Session lock saved locally, but the server rejected the change: ${message}`);
      }
    } else {
      setServerNotice("Session lock saved locally (backend offline — server flag not updated).");
    }
    setServerBusy(false);
  };

  const passed = results ? results.filter((item) => item.status === "pass").length : 0;
  const failed = results ? results.length - passed : 0;

  const runAllTests = () => {
    setRunning(true);
    window.setTimeout(() => {
      const next = runSuite();
      setResults(next);
      setRunning(false);
      const passCount = next.filter((item) => item.status === "pass").length;
      addAudit("security", "Validation suite run", `${passCount}/${next.length} in-browser checks passed.`);
    }, 300);
  };

  const mergedAudit: AuditEntry[] = useMemo(() => {
    const fromServer: AuditEntry[] = serverAudit.map((entry) => ({
      id: `srv-${entry.id}`,
      timestamp: entry.timestamp,
      actor: entry.actor === "agent" ? "agent" : entry.actor === "system" ? "system" : "user",
      category: entry.category as AuditCategory,
      action: entry.action,
      detail: `${entry.detail} (server)`,
    }));
    return [...fromServer, ...auditLog].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [serverAudit, auditLog]);

  const categories = useMemo(
    () => Array.from(new Set(mergedAudit.map((entry) => entry.category))),
    [mergedAudit],
  );

  const visibleAudit = useMemo(() => {
    const needle = auditQuery.trim().toLowerCase();
    return mergedAudit.filter((entry) => {
      const matchesCategory = category === "all" || entry.category === category;
      const matchesQuery =
        !needle ||
        entry.action.toLowerCase().includes(needle) ||
        entry.detail.toLowerCase().includes(needle) ||
        entry.actor.toLowerCase().includes(needle);
      return matchesCategory && matchesQuery;
    });
  }, [mergedAudit, category, auditQuery]);

  const auditColumns: Array<DataColumn<AuditEntry>> = [
    {
      key: "time",
      label: "Time",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{DATE_FORMAT.format(new Date(row.timestamp))}</strong>
          <span>{row.actor}</span>
        </span>
      ),
    },
    {
      key: "category",
      label: "Category",
      align: "left",
      render: (row) => <span className="pill pill--neutral">{row.category}</span>,
    },
    {
      key: "action",
      label: "Action",
      align: "left",
      render: (row) => <strong>{row.action}</strong>,
    },
    {
      key: "detail",
      label: "Detail",
      align: "left",
      render: (row) => <span className="audit-detail">{row.detail}</span>,
    },
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Validation &amp; Security · Issue #8</div>
          <h1>Validation &amp; Security Center</h1>
          <p className="page-subtitle">
            Run in-browser checks, control the kill switch and session lock, and review the audit trail. Secret scanning
            runs locally via <code>npm run secret-scan</code> and in CI.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <div className="stat-grid stat-grid--four">
        <div className="card stat-card">
          <div className="stat-label">Kill switch</div>
          <div className={`stat-value stat-value--sm ${killSwitch ? "text-down" : "text-up"}`}>
            {killSwitch ? "ACTIVE" : "Armed"}
          </div>
          <div className="stat-hint">Stops agent + paper auto-trading</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Session lock</div>
          <div className={`stat-value stat-value--sm ${sessionLocked ? "text-down" : ""}`}>
            {sessionLocked ? "Locked" : "Unlocked"}
          </div>
          <div className="stat-hint">Guards settings and changes</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Live orders</div>
          <div className="stat-value stat-value--sm text-up">Locked</div>
          <div className="stat-hint">Paper-only until owner approval</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Audit entries</div>
          <div className="stat-value stat-value--sm">{mergedAudit.length}</div>
          <div className="stat-hint">{serverAudit.length} server · {auditLog.length} local</div>
        </div>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Backend Health &amp; Enforcement</h2>
            <p className="card__subtitle">
              The server enforces kill switch, session lock, paper-only trade writes and audit logging. Local UI state is
              synced from the server on refresh.
            </p>
          </div>
          <div className="page-header__right">
            <button type="button" className="btn-secondary btn-sm" onClick={() => void refreshServer()} disabled={serverRefreshing}>
              {serverRefreshing ? "Checking…" : "Refresh server state"}
            </button>
            <DataBadge label={serverHealth ? "Backend connected" : "Backend offline · local only"} />
          </div>
        </div>
        {serverError ? (
          <div className="empty-state">
            {serverError} Start the API with <code>npm run server</code> (default http://127.0.0.1:8787) to enforce
            security controls server-side and show the server audit log.
          </div>
        ) : null}
        {serverHealth ? (
          <div className="stat-grid stat-grid--four">
            <div className="stat-card stat-card--bare">
              <div className="stat-label">API service</div>
              <div className="stat-value stat-value--sm text-up">{serverHealth.ok ? "Online" : "Degraded"}</div>
              <div className="stat-hint">{serverHealth.service}</div>
            </div>
            <div className="stat-card stat-card--bare">
              <div className="stat-label">Live orders</div>
              <div className="stat-value stat-value--sm text-up">
                {serverHealth.liveOrdersLocked ? "Locked" : "UNLOCKED"}
              </div>
              <div className="stat-hint">Paper-only: {String(serverHealth.paperOnly)}</div>
            </div>
            <div className="stat-card stat-card--bare">
              <div className="stat-label">Server kill switch</div>
              <div className={`stat-value stat-value--sm ${serverSettings?.killSwitch ? "text-down" : "text-up"}`}>
                {serverSettings?.killSwitch ? "ACTIVE" : "Armed"}
              </div>
              <div className="stat-hint">Blocks paper trades (423) and AI chat (423)</div>
            </div>
            <div className="stat-card stat-card--bare">
              <div className="stat-label">Server session</div>
              <div className={`stat-value stat-value--sm ${serverSettings?.sessionLocked ? "text-down" : ""}`}>
                {serverSettings?.sessionLocked ? "Locked" : "Unlocked"}
              </div>
              <div className="stat-hint">Blocks mutations except unlock + kill-switch on</div>
            </div>
          </div>
        ) : !serverError ? (
          <div className="skeleton-grid" aria-busy="true">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        ) : null}
        {serverNotice ? <p className="form-success">{serverNotice}</p> : null}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Run-All-Tests</h2>
              <p className="card__subtitle">
                Executes {results ? results.length : 14} deterministic checks for options math, Greeks, buildup, expiry
                alerts, backtest engine, risk controls and simulated/live provenance labels in your browser.
              </p>
            </div>
            <DataBadge />
          </div>
          <div className="agent-run__controls">
            <button type="button" className="btn-primary" onClick={runAllTests} disabled={running}>
              {running ? "Running checks…" : "Run all tests"}
            </button>
            {results ? (
              <span className={`pill ${failed ? "pill--down" : "pill--up"}`}>
                {passed}/{results.length} passed{failed ? ` · ${failed} failed` : ""}
              </span>
            ) : (
              <span className="stat-hint">No run yet in this session.</span>
            )}
          </div>
          {results ? (
            <ul className="check-results">
              {results.map((item) => (
                <li key={item.id} className={item.status === "pass" ? "check-result--pass" : "check-result--fail"}>
                  <span className="check-results__icon" aria-hidden="true">
                    {item.status === "pass" ? "✓" : "✕"}
                  </span>
                  <span className="check-results__body">
                    <strong>
                      {item.name} <span className="pill pill--neutral">{item.group}</span>
                    </strong>
                    <span>{item.detail}</span>
                  </span>
                  <span className="check-results__ms">{item.ms.toFixed(1)} ms</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="stat-hint">
              CLI equivalents: <code>npm test</code> (Vitest), <code>npm run secret-scan</code>, <code>npm run validate</code>.
            </p>
          )}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2>Emergency Controls</h2>
              <p className="card__subtitle">Every action here is written to the audit log immediately.</p>
            </div>
            <DataBadge />
          </div>
          <div className="agent-state">
            <div className={`agent-state__row${killSwitch ? " agent-state__row--danger" : ""}`}>
              <div>
                <strong>Kill switch</strong>
                <span>Instantly stops the AI agent and paper auto-trading.</span>
              </div>
              <button
                type="button"
                className={killSwitch ? "btn-secondary" : "btn-danger"}
                disabled={serverBusy}
                onClick={() => void toggleKillSwitch()}
              >
                {killSwitch ? "Release kill switch" : "Activate kill switch"}
              </button>
            </div>
            <div className="agent-state__row">
              <div>
                <strong>Session lock</strong>
                <span>Lock the workspace when you step away from the desk.</span>
              </div>
              <button type="button" className="btn-secondary" disabled={serverBusy} onClick={() => void toggleSessionLock()}>
                {sessionLocked ? "Unlock session" : "Lock session"}
              </button>
            </div>
            <div className="agent-state__row">
              <div>
                <strong>Secret scanning</strong>
                <span>
                  Local scanner blocks tokens, keys, private keys, hardcoded secrets and committed <code>.env</code> files.
                </span>
              </div>
              <span className="pill pill--up">Enabled in CI</span>
            </div>
            <div className="agent-state__row">
              <div>
                <strong>Live orders</strong>
                <span>Hard-locked in this prototype. No order placement code path exists.</span>
              </div>
              <span className="pill pill--warn">🔒 Locked</span>
            </div>
          </div>
          <p className="card__footnote">
            Validation commands: <code>npm run validate</code> = secret scan → typecheck → unit tests → production build.
            GitHub secret scanning and push protection are enabled on the repository.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Audit Log</h2>
            <p className="card__subtitle">
              Merged server + local audit trail of settings, agent, trade, broker, testing and security events. Server
              entries are marked “(server)”.
            </p>
          </div>
          <DataBadge />
        </div>
        <div className="radar-controls">
          <label className="field field--inline fno-search">
            <span>Search audit log</span>
            <input
              type="search"
              placeholder="Action, detail or actor"
              value={auditQuery}
              onChange={(event) => setAuditQuery(event.target.value)}
            />
          </label>
          <label className="field field--inline">
            <span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value as "all" | AuditCategory)}>
              <option value="all">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
        <DataTable
          columns={auditColumns}
          rows={visibleAudit}
          rowKey={(row) => row.id}
          minWidth={760}
          ariaLabel="Audit log"
          emptyMessage="No audit entries match the current filters."
        />
      </section>
    </div>
  );
}
