import { useEffect, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { BROKERS, type BrokerDefinition } from "../data/market";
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

  const [pendingBroker, setPendingBroker] = useState<BrokerDefinition | null>(null);
  const [sessionKey, setSessionKey] = useState("");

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

  const openConnect = (definition: BrokerDefinition) => {
    setPendingBroker(definition);
    setSessionKey("");
  };

  const confirmOAuth = () => {
    if (!pendingBroker) return;
    setBrokerConnected(pendingBroker.id, true);
    setPendingBroker(null);
    // Session key is intentionally dropped immediately: never persisted or logged.
    setSessionKey("");
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Broker Connect · Issues #4 / #5 / #8</div>
          <h1>Broker Connect</h1>
          <p className="page-subtitle">
            Connect Indian brokers through official OAuth redirect only. Read-only analytics is ON by default and live
            orders stay locked until the owner approves after paper trading and backtest validation.
          </p>
        </div>
        <div className="page-header__right">
          <DataBadge label="Simulated connections" />
        </div>
      </header>

      <section className="card security-banner">
        <div>
          <h2>Security rules enforced on this screen</h2>
          <ul className="check-list">
            <li>No password, PIN or TOTP is ever requested or accepted here — OAuth/redirect only.</li>
            <li>Any API key typed below stays in component memory, is masked, never saved, never logged.</li>
            <li>Read-only mode is locked ON. Live order placement stays disabled in this prototype.</li>
            <li>Primary: {primaryName} · Backup: {backupName} · {broker.connectedBrokers.length} connected.</li>
          </ul>
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Supported Brokers</h2>
            <p className="card__subtitle">Choose a primary feed and a backup feed. Connections are simulated in this prototype.</p>
          </div>
          <DataBadge />
        </div>
        <div className="broker-grid">
          {BROKERS.map((definition) => {
            const connected = broker.connectedBrokers.includes(definition.id);
            const isPrimary = broker.primaryBroker === definition.id;
            const isBackup = broker.backupBroker === definition.id;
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
                </div>
                <div className="broker-card__actions">
                  {connected ? (
                    <button type="button" className="btn-secondary" onClick={() => setBrokerConnected(definition.id, false)}>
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
            backtest validation — not available in this build.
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
                    onChange={() => toggleFetch(key)}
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
              Prototype: this button only marks the broker as connected in local state. No network call is made and the
              key field is discarded on close.
            </p>
            <div className="modal__actions">
              <button type="button" className="btn-secondary" onClick={() => setPendingBroker(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={confirmOAuth}>
                Start simulated OAuth (read-only)
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
