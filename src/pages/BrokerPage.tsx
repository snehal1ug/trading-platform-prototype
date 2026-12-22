import { useEffect, useMemo, useState } from "react";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataBadge } from "../components/system/DataBadge";
import { StatusDot } from "../components/system/StatusDot";
import { BROKERS, type BrokerDefinition } from "../data/market";
import { ALL_INSTRUMENTS, INDICES, getExpiries } from "../data/indices";
import { formatINR } from "../lib/format";
import {
  ApiError,
  fetchConnectorStatus,
  fetchLiveOptionChain,
  fetchLiveQuotes,
  fetchOAuthUrl,
  patchBrokerSettings,
  type ConnectorStatus,
  type LiveOptionChainResponse,
  type LiveQuotesResponse,
} from "../lib/api";
import { useLiveFeedStore } from "../store/useLiveFeedStore";
import { useMarketStore } from "../store/useMarketStore";
import { useTradingStore } from "../store/useTradingStore";
import type { BrokerFetchToggles } from "../types/trade";

const FETCH_LABELS: Record<keyof BrokerFetchToggles, { label: string; hint: string }> = {
  quotes: { label: "Quotes", hint: "Index and stock LTP / OHLC snapshots" },
  optionChain: { label: "Option chain", hint: "Strike-wise OI, premium and IV" },
  holdings: { label: "Holdings", hint: "Long-term delivery portfolio (read-only)" },
  positions: { label: "Positions", hint: "Open intraday and F&O positions (read-only)" },
  orders: { label: "Orders", hint: "Order book read — locked while live orders are disabled" },
};

export function BrokerPage() {
  const broker = useTradingStore((state) => state.broker);
  const updateBroker = useTradingStore((state) => state.updateBroker);
  const toggleFetch = useTradingStore((state) => state.toggleFetch);
  const setBrokerConnected = useTradingStore((state) => state.setBrokerConnected);
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const setIndex = useMarketStore((state) => state.setIndex);
  const setLiveFeed = useLiveFeedStore((state) => state.setLive);

  const [pendingBroker, setPendingBroker] = useState<BrokerDefinition | null>(null);
  const [sessionKey, setSessionKey] = useState("");
  const [serverNote, setServerNote] = useState<string | null>(null);

  // Connector status + live read-only feed (session-only tokens kept in component memory).
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [upstoxToken, setUpstoxToken] = useState("");
  const [dhanToken, setDhanToken] = useState("");
  const [dhanClientId, setDhanClientId] = useState("");
  const [liveSymbols, setLiveSymbols] = useState<string[]>(["NIFTY", "BANKNIFTY", "RELIANCE"]);
  const [liveQuotes, setLiveQuotes] = useState<LiveQuotesResponse | null>(null);
  const [liveChain, setLiveChain] = useState<LiveOptionChainResponse | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [oauthNote, setOauthNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchConnectorStatus()
      .then((result) => {
        if (!cancelled) {
          setStatus(result);
          setStatusError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setStatusError(error instanceof Error ? error.message : "Backend unavailable.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the global header status dot in sync with live read-only data; tokens are
  // memory-only, so leaving this screen or clearing them returns to simulated.
  useEffect(() => {
    if (liveQuotes || liveChain) {
      const source = (liveQuotes?.source ?? liveChain?.source ?? null) as "upstox" | "dhan" | null;
      setLiveFeed(true, source);
    } else {
      setLiveFeed(false);
    }
  }, [liveQuotes, liveChain, setLiveFeed]);

  useEffect(() => {
    return () => setLiveFeed(false);
  }, [setLiveFeed]);

  useEffect(() => {
    if (!pendingBroker) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingBroker(null);
        setSessionKey("");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pendingBroker]);

  const primaryName = BROKERS.find((item) => item.id === broker.primaryBroker)?.name ?? broker.primaryBroker;
  const backupName = BROKERS.find((item) => item.id === broker.backupBroker)?.name ?? broker.backupBroker;
  const selectedIndex = INDICES.find((item) => item.id === selectedIndexId) ?? INDICES[0];
  const nextExpiry = useMemo(() => getExpiries(selectedIndex, 1)[0]?.date ?? "", [selectedIndex]);

  const syncBrokerPatch = async (patch: Record<string, unknown>) => {
    try {
      await patchBrokerSettings(patch);
      setServerNote("Saved to server broker settings.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        setServerNote("Local only — backend offline. Start `npm run server` to enforce broker settings server-side.");
      } else {
        setServerNote(error instanceof Error ? error.message : "Server rejected broker update.");
      }
    }
  };

  const openConnect = (definition: BrokerDefinition) => {
    setPendingBroker(definition);
    setSessionKey("");
    setOauthNote(null);
  };

  const confirmOAuth = () => {
    if (!pendingBroker) return;
    setBrokerConnected(pendingBroker.id, true);
    void syncBrokerPatch({ connectedBrokers: Array.from(new Set([...broker.connectedBrokers, pendingBroker.id])) });
    setPendingBroker(null);
    // Session key is intentionally dropped immediately: never persisted or logged.
    setSessionKey("");
  };

  const startOfficialOAuth = async () => {
    setOauthNote(null);
    try {
      const result = await fetchOAuthUrl("upstox");
      window.open(result.url, "_blank", "noopener,noreferrer");
      setOauthNote("Opened official Upstox OAuth dialog in a new tab. Complete login only on upstox.com; this app never sees your password, PIN or TOTP.");
    } catch (error) {
      setOauthNote(error instanceof Error ? error.message : "OAuth is not configured.");
    }
  };

  const tokens = () => ({ upstoxToken: upstoxToken.trim(), dhanToken: dhanToken.trim(), dhanClientId: dhanClientId.trim() });

  const runLiveQuotes = async () => {
    setLiveLoading(true);
    setLiveError(null);
    setLiveChain(null);
    try {
      const result = await fetchLiveQuotes(liveSymbols, tokens());
      setLiveQuotes(result);
    } catch (error) {
      setLiveQuotes(null);
      setLiveError(error instanceof Error ? error.message : "Live feed request failed.");
    } finally {
      setLiveLoading(false);
    }
  };

  const runLiveChain = async () => {
    if (!nextExpiry) {
      setLiveError("No expiry date available for the selected index.");
      return;
    }
    setLiveLoading(true);
    setLiveError(null);
    setLiveQuotes(null);
    try {
      const result = await fetchLiveOptionChain(selectedIndex.id, nextExpiry, tokens());
      setLiveChain(result);
    } catch (error) {
      setLiveChain(null);
      setLiveError(error instanceof Error ? error.message : "Live option chain request failed.");
    } finally {
      setLiveLoading(false);
    }
  };

  const clearSessionTokens = () => {
    setUpstoxToken("");
    setDhanToken("");
    setDhanClientId("");
    setLiveQuotes(null);
    setLiveChain(null);
    setLiveError(null);
  };

  const chainPreview = useMemo(() => {
    if (!liveChain) return [];
    const spot = liveChain.data.spot || 0;
    const sorted = [...liveChain.data.chain].sort((a, b) => Math.abs(a.strike - spot) - Math.abs(b.strike - spot));
    return sorted.slice(0, 7).sort((a, b) => a.strike - b.strike);
  }, [liveChain]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Broker Connect · Issues #4 / #5 / #8</div>
          <h1>Broker Connect</h1>
          <p className="page-subtitle">
            Connect Indian brokers through official OAuth/redirect only. Upstox is the primary read-only live feed and
            Dhan the backup with automatic fallback on timeout / 429 / 5xx. Read-only analytics is ON by default and live
            orders stay locked until the owner approves after paper trading and backtest validation.
          </p>
        </div>
        <div className="page-header__right">
          <IndexDropdown indices={ALL_INSTRUMENTS} selectedId={selectedIndexId} onSelect={setIndex} compact />
          <StatusDot />
        </div>
      </header>

      <section className="card security-banner">
        <div>
          <h2>Security rules enforced on this screen</h2>
          <ul className="check-list">
            <li>No password, PIN or TOTP is ever requested or accepted here — official OAuth/redirect only.</li>
            <li>Broker access tokens below stay in component memory, are masked, never saved in the database, never logged and never put in URLs.</li>
            <li>Read-only mode is locked ON. Live order placement stays disabled in this prototype; order-fetch toggle is locked off.</li>
            <li>Primary: {primaryName} · Backup: {backupName} · {broker.connectedBrokers.length} connected.</li>
          </ul>
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Live Read-Only Feed · Upstox primary → Dhan backup</h2>
            <p className="card__subtitle">
              Tokens are sent once in request headers to the local backend, which calls only official read-only market-data
              endpoints. If Upstox fails, rate-limits or times out, Dhan is tried automatically.
            </p>
          </div>
          <DataBadge mode={liveQuotes || liveChain ? "live" : "simulated"} label={liveQuotes || liveChain ? "Live read-only data" : "No live feed fetched"} />
        </div>

        {statusError ? (
          <p className="form-error">
            Backend status unavailable: {statusError} Start the API with <code>npm run server</code> to enable live
            read-only connectors.
          </p>
        ) : status ? (
          <div className="connector-status-grid">
            {status.connectors.map((item) => (
              <div key={item.id} className="connector-status">
                <div>
                  <strong>{item.name}</strong> <span className="pill pill--neutral">{item.role}</span>
                </div>
                <div className="stat-hint">
                  Read-only {item.readOnly ? "ON" : "OFF"} · {item.implemented ? "implemented" : "planned"} ·{" "}
                  {item.auth === "oauth" ? "OAuth redirect" : "session access token"} · env{" "}
                  {item.configured ? "configured" : "not configured"}
                </div>
                <div className="stat-hint">Docs: {item.docs}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="stat-hint">Checking connector status…</p>
        )}

        <div className="provider-form">
          <label className="field">
            <span>Upstox access token (session only, masked)</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Never stored · never logged"
              value={upstoxToken}
              onChange={(event) => setUpstoxToken(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Dhan access token (backup, session only)</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Never stored · never logged"
              value={dhanToken}
              onChange={(event) => setDhanToken(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Dhan client id (backup, session only)</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="Dhan client id"
              value={dhanClientId}
              onChange={(event) => setDhanClientId(event.target.value)}
            />
          </label>
          <div className="field">
            <span>Instruments</span>
            <div className="fallback-picker">
              {(status?.instruments ?? [
                { symbol: "NIFTY", name: "NIFTY 50", kind: "index" },
                { symbol: "BANKNIFTY", name: "BANK NIFTY", kind: "index" },
                { symbol: "RELIANCE", name: "Reliance Industries", kind: "stock" },
              ]).map((item) => {
                const active = liveSymbols.includes(item.symbol);
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    className={`fallback-pick${active ? " fallback-pick--active" : ""}`}
                    aria-pressed={active}
                    onClick={() =>
                      setLiveSymbols((prev) =>
                        prev.includes(item.symbol) ? prev.filter((s) => s !== item.symbol) : [...prev, item.symbol],
                      )
                    }
                  >
                    {active ? "✓ " : "+ "}
                    {item.symbol}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal__actions">
          <button
            type="button"
            className="btn-primary"
            onClick={runLiveQuotes}
            disabled={liveLoading || !liveSymbols.length || !(upstoxToken.trim() || (dhanToken.trim() && dhanClientId.trim()))}
          >
            {liveLoading ? "Fetching…" : "Fetch live read-only quotes"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={runLiveChain}
            disabled={liveLoading || !(upstoxToken.trim() || (dhanToken.trim() && dhanClientId.trim()))}
          >
            Fetch {selectedIndex.shortName} option chain ({nextExpiry || "no expiry"})
          </button>
          <button type="button" className="btn-secondary" onClick={clearSessionTokens}>
            Clear session tokens
          </button>
        </div>
        <p className="card__footnote">
          Buttons are disabled until a session token is entered. Token fields live only in this component&apos;s memory
          and are cleared on page reload or with “Clear session tokens”.
        </p>

        {liveError ? <p className="form-error">{liveError}</p> : null}

        {liveQuotes ? (
          <div className="live-result">
            <div className="agent-result__head">
              <DataBadge mode="live" label={`Live read-only · ${liveQuotes.source === "upstox" ? "Upstox" : "Dhan"}`} />
              <span className="stat-hint">
                Fetched {new Date(liveQuotes.fetchedAt).toLocaleTimeString("en-IN")} ·{" "}
                {liveQuotes.fallbackUsed ? "Backup fallback used after primary failure" : "Primary connector succeeded"}
              </span>
            </div>
            <div className="stat-grid">
              {liveQuotes.data.map((quote) => (
                <div key={quote.symbol} className="card stat-card">
                  <div className="stat-label">{quote.symbol}</div>
                  <div className="stat-value stat-value--sm">{formatINR(quote.lastPrice)}</div>
                  <div className="stat-hint">
                    {quote.name} · {quote.source}
                  </div>
                </div>
              ))}
            </div>
            <ul className="reason-list">
              {liveQuotes.attempts.map((attempt, idx) => (
                <li key={`${attempt.broker}-${idx}`}>
                  {attempt.broker}: {attempt.ok ? `OK${attempt.ms !== undefined ? ` (${attempt.ms}ms)` : ""}` : `failed — ${attempt.error ?? "unknown error"}`}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {liveChain ? (
          <div className="live-result">
            <div className="agent-result__head">
              <DataBadge mode="live" label={`Live option chain · ${liveChain.source === "upstox" ? "Upstox" : "Dhan"}`} />
              <span className="stat-hint">
                {selectedIndex.name} · spot {formatINR(liveChain.data.spot)} · expiry {liveChain.data.expiry || nextExpiry} ·{" "}
                {liveChain.fallbackUsed ? "backup fallback used" : "primary connector succeeded"}
              </span>
            </div>
            <div className="table-scroll">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Strike</th>
                    <th>CE LTP</th>
                    <th>CE OI</th>
                    <th>CE ΔOI</th>
                    <th>CE IV</th>
                    <th>PE LTP</th>
                    <th>PE OI</th>
                    <th>PE ΔOI</th>
                    <th>PE IV</th>
                  </tr>
                </thead>
                <tbody>
                  {chainPreview.map((row) => (
                    <tr key={row.strike}>
                      <td>{row.strike}</td>
                      <td>{row.callLTP}</td>
                      <td>{row.callOI}</td>
                      <td>{row.callChangeOI}</td>
                      <td>{row.callIV}</td>
                      <td>{row.putLTP}</td>
                      <td>{row.putOI}</td>
                      <td>{row.putChangeOI}</td>
                      <td>{row.putIV}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="card__footnote">
              Showing 7 strikes nearest to spot. Values are returned directly from the broker&apos;s read-only API; this
              screen does not alter or simulate them.
            </p>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Supported Brokers</h2>
            <p className="card__subtitle">
              Choose a primary feed and a backup feed. Upstox and Dhan have live read-only connectors; other brokers are
              OAuth-planned and simulated in this prototype.
            </p>
          </div>
          <DataBadge />
        </div>
        <div className="broker-grid">
          {BROKERS.map((definition) => {
            const connected = broker.connectedBrokers.includes(definition.id);
            const isPrimary = broker.primaryBroker === definition.id;
            const isBackup = broker.backupBroker === definition.id;
            const liveReady = definition.id === "upstox" || definition.id === "dhan";
            return (
              <article key={definition.id} className={`broker-card${connected ? " broker-card--connected" : ""}`}>
                <header className="broker-card__head">
                  <span className="broker-card__logo" style={{ background: definition.color }} aria-hidden="true">
                    {definition.name.slice(0, 1)}
                  </span>
                  <div>
                    <h3>{definition.name}</h3>
                    <p>{definition.tagline}</p>
                  </div>
                </header>
                <div className="broker-card__tags">
                  {isPrimary ? <span className="pill pill--info">Primary</span> : null}
                  {isBackup ? <span className="pill pill--neutral">Backup</span> : null}
                  <span className={`pill ${connected ? "pill--up" : "pill--neutral"}`}>
                    {connected ? "Connected · read-only" : "Not connected"}
                  </span>
                  {liveReady ? <span className="pill pill--info">Live read-only connector</span> : null}
                </div>
                <div className="broker-card__actions">
                  {connected ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setBrokerConnected(definition.id, false);
                        void syncBrokerPatch({
                          connectedBrokers: broker.connectedBrokers.filter((id) => id !== definition.id),
                        });
                      }}
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button type="button" className="btn-primary" onClick={() => openConnect(definition)}>
                      Connect via OAuth
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {serverNote ? <p className="stat-hint">{serverNote}</p> : null}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Primary &amp; Backup Selection</h2>
              <p className="card__subtitle">If the primary feed fails or rate-limits, the backup connector is used next.</p>
            </div>
            <DataBadge />
          </div>
          <div className="rr-inputs">
            <label className="field">
              <span>Primary broker</span>
              <select
                value={broker.primaryBroker}
                onChange={(event) => {
                  const next = event.target.value;
                  const nextBackup = broker.backupBroker === next ? broker.primaryBroker : broker.backupBroker;
                  updateBroker(
                    { primaryBroker: next, backupBroker: nextBackup },
                    `Primary broker set to ${next}; backup ${nextBackup}.`,
                  );
                  void syncBrokerPatch({ primaryBroker: next, backupBroker: nextBackup });
                }}
              >
                {BROKERS.map((definition) => (
                  <option key={definition.id} value={definition.id}>
                    {definition.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Backup broker</span>
              <select
                value={broker.backupBroker}
                onChange={(event) => {
                  const next = event.target.value;
                  const nextPrimary = broker.primaryBroker === next ? broker.backupBroker : broker.primaryBroker;
                  updateBroker(
                    { backupBroker: next, primaryBroker: nextPrimary },
                    `Backup broker set to ${next}; primary ${nextPrimary}.`,
                  );
                  void syncBrokerPatch({ backupBroker: next, primaryBroker: nextPrimary });
                }}
              >
                {BROKERS.map((definition) => (
                  <option key={definition.id} value={definition.id}>
                    {definition.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Read-only mode</span>
              <div className="locked-toggle" title="Live orders stay locked in the prototype">
                <span className="locked-toggle__pill">🔒 Locked ON</span>
              </div>
            </div>
          </div>
          <p className="card__footnote">
            Live orders are LOCKED. Turning read-only off requires an explicit owner approval after paper trading and
            backtest validation — not available in this build, and the server rejects `readOnly: false` while locked.
          </p>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2>Fetch Toggles</h2>
              <p className="card__subtitle">Choose which datasets the connector is allowed to pull.</p>
            </div>
            <DataBadge />
          </div>
          <div className="toggle-list">
            {(Object.keys(FETCH_LABELS) as Array<keyof BrokerFetchToggles>).map((key) => {
              const locked = key === "orders";
              const enabled = broker.fetch[key];
              return (
                <label key={key} className={`toggle-row${locked ? " toggle-row--locked" : ""}`}>
                  <span className="toggle-row__text">
                    <strong>{FETCH_LABELS[key].label}</strong>
                    <span>{FETCH_LABELS[key].hint}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={locked ? false : enabled}
                    disabled={locked}
                    onChange={() => {
                      toggleFetch(key);
                      void syncBrokerPatch({ [key]: !enabled });
                    }}
                    aria-label={`Fetch ${FETCH_LABELS[key].label}`}
                  />
                </label>
              );
            })}
          </div>
        </section>
      </div>

      {pendingBroker ? (
        <div className="modal-backdrop" onClick={() => setPendingBroker(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="oauth-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="card__header">
              <div>
                <h2 id="oauth-dialog-title">Connect {pendingBroker.name} (OAuth)</h2>
                <p className="card__subtitle">{pendingBroker.tagline}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close dialog"
                onClick={() => {
                  setPendingBroker(null);
                  setSessionKey("");
                }}
              >
                ✕
              </button>
            </div>
            <ol className="check-list">
              <li>You will be redirected to the broker&apos;s official login page in a new tab.</li>
              <li>Approve read-only data access there. Never share your password, PIN or TOTP with this app.</li>
              <li>The callback returns a short-lived token handled server-side in the real backend.</li>
            </ol>
            {pendingBroker.id === "upstox" ? (
              <div className="modal__actions">
                <button type="button" className="btn-secondary" onClick={startOfficialOAuth}>
                  Open official Upstox OAuth page
                </button>
              </div>
            ) : null}
            {pendingBroker.id === "dhan" ? (
              <p className="card__footnote">
                Dhan issues access tokens from its official web portal. Generate one there (never share password, PIN or
                TOTP here) and paste it into the session-only token field above; Dhan is used as the backup read-only feed.
              </p>
            ) : null}
            {oauthNote ? <p className="stat-hint">{oauthNote}</p> : null}
            <label className="field">
              <span>Session-only API key (optional, masked, memory only)</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="Never stored, never logged"
                value={sessionKey}
                onChange={(event) => setSessionKey(event.target.value)}
              />
            </label>
            <p className="card__footnote">
              Prototype: the button below only marks the broker as connected in local state and syncs the connected list
              to server broker settings. The key field is discarded on close.
            </p>
            <div className="modal__actions">
              <button type="button" className="btn-secondary" onClick={() => setPendingBroker(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={confirmOAuth}>
                Mark connected (read-only)
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
