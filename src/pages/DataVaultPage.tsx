import { useCallback, useEffect, useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { StatusDot } from "../components/system/StatusDot";
import {
  fetchVaultBhavcopy,
  fetchVaultStatus,
  type VaultFetchFileResult,
  type VaultFetchKind,
  type VaultFetchResponse,
  type VaultFileRow,
  type VaultStatus,
} from "../lib/api";
import {
  VAULT_FETCH_KIND_OPTIONS,
  isWeekendIsoDate,
  todayInIndia,
  validateVaultFetchInput,
} from "../lib/vaultFetch";
import { useMarketStore } from "../store/useMarketStore";

const KIND_LABELS: Record<string, string> = {
  fno: "F&O bhavcopy",
  cash: "Cash equity bhavcopy",
  corporate_actions: "Corporate actions",
  lot_sizes: "Lot sizes",
  expiry_calendar: "Expiry calendar",
};

const FETCH_KIND_SHORT: Record<VaultFetchKind, string> = {
  both: "F&O + Cash",
  fno: "F&O",
  cash: "Cash",
};

type StatusFilter = "all" | "stored" | "failed";

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusPill(status: string) {
  if (status === "stored") return <span className="pill pill--up">Stored</span>;
  if (status === "failed") return <span className="pill pill--down">Failed</span>;
  return <span className="pill pill--neutral">{status}</span>;
}

function resultSummary(row: VaultFetchFileResult) {
  if (row.status === "stored") return <span className="pill pill--up">Stored</span>;
  if (row.status === "failed") return <span className="pill pill--down">Failed</span>;
  return <span className="pill pill--neutral">Already stored — skipped</span>;
}

const LOG_COLUMNS: Array<DataColumn<VaultFileRow>> = [
  {
    key: "tradeDate",
    label: "Trade date",
    align: "left",
    render: (row) => (
      <span className="cell-stack">
        <strong>{row.tradeDate ?? "—"}</strong>
        <span className="stat-hint">{kindLabel(row.kind)}</span>
      </span>
    ),
  },
  {
    key: "status",
    label: "Status",
    align: "left",
    className: "vault-log__status",
    render: (row) => (
      <span className="cell-stack">
        {statusPill(row.status)}
        {row.status === "failed" && row.error ? <span className="vault-log__error">{row.error}</span> : null}
      </span>
    ),
  },
  {
    key: "rows",
    label: "Rows",
    render: (row) => row.rowsImported.toLocaleString("en-IN"),
  },
  {
    key: "file",
    label: "File / source",
    align: "left",
    className: "vault-log__file-cell",
    render: (row) => {
      const downloadUrl = /^https?:\/\//i.test(row.sourceUrl) ? row.sourceUrl : null;
      const size = formatBytes(row.bytes);
      return (
        <span className="cell-stack vault-log__file">
          {downloadUrl ? (
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer" title={row.filename}>
              {row.filename}
            </a>
          ) : (
            <span title={row.filename}>{row.filename}</span>
          )}
          <span className="stat-hint">
            {row.source}
            {size ? ` · ${size}` : ""}
          </span>
        </span>
      );
    },
  },
  {
    key: "downloadedAt",
    label: "Attempted",
    render: (row) => formatDateTime(row.downloadedAt),
  },
];

export function DataVaultPage() {
  const setPage = useMarketStore((state) => state.setPage);
  const [date, setDate] = useState(() => todayInIndia());
  const [kind, setKind] = useState<VaultFetchKind>("both");
  const [force, setForce] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchResult, setFetchResult] = useState<VaultFetchResponse | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultLoading, setVaultLoading] = useState(true);
  const [watch, setWatch] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const today = todayInIndia();
  const weekend = isWeekendIsoDate(date);
  const selectedDateLabel = kind === "both" ? "F&O + Cash bhavcopy" : kind === "fno" ? "F&O bhavcopy" : "Cash equity bhavcopy";

  const loadVault = useCallback(async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setVaultLoading(true);
    try {
      const next = await fetchVaultStatus();
      setVault(next);
      setVaultError(null);
      setLastUpdated(new Date());
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "Could not load Data Vault status.");
    } finally {
      if (!options.silent) setVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  // Monitor polling: "Watch" refreshes the vault log every 5s while the tab is visible.
  useEffect(() => {
    if (!watch) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !fetching) void loadVault({ silent: true });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [watch, fetching, loadVault]);

  const submitFetch = async () => {
    setFetchResult(null);
    setFetchError(null);
    const { values, errors } = validateVaultFetchInput({ date, kind });
    setDateError(errors.date ?? null);
    if (!values) {
      setFetchError("Fetch not started — fix the highlighted field.");
      return;
    }
    setFetching(true);
    try {
      const result = await fetchVaultBhavcopy({ date: values.date, kind: values.kind, force });
      setFetchResult(result);
      setVault(result.vault);
      setVaultError(null);
      setLastUpdated(new Date());
    } catch (error) {
      setFetchError(
        `NSE fetch failed: ${error instanceof Error ? error.message : "Could not reach the local backend."}`,
      );
      void loadVault({ silent: true });
    } finally {
      setFetching(false);
    }
  };

  const resetToToday = () => {
    setDate(todayInIndia());
    setKind("both");
    setForce(false);
    setDateError(null);
    setFetchError(null);
  };

  const filteredFiles = useMemo(() => {
    const files = vault?.files ?? [];
    if (statusFilter === "all") return files;
    return files.filter((file) => file.status === statusFilter);
  }, [vault, statusFilter]);

  const logEmptyMessage =
    vault && vault.files.length > 0
      ? "No files match this filter."
      : "No fetch attempts recorded yet. Choose a date and press Fetch NSE bhavcopy.";

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Data Vault</h1>
          <p className="page-subtitle">
            Manual NSE bhavcopy fetch and a watchable ingestion log for end-of-day backtest history. Live intraday data
            is a separate path: connect your chosen Indian broker API on Broker Connect.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
        </div>
      </header>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Two separate data paths</h2>
            <p className="card__subtitle">
              NSE bhavcopy feeds backtests only; live quotes never come from the Data Vault.
            </p>
          </div>
          <DataBadge label="EOD vault · not live feed" />
        </div>
        <div className="vault-paths">
          <div className="vault-path">
            <span className="pill pill--info">EOD history</span>
            <h3>NSE bhavcopy → Data Vault → backtests</h3>
            <p>
              Fetched manually here or via the CLI. NSE publishes bhavcopy after the 3:30 PM IST close, usually around
              6:00–6:30 PM IST (sometimes later), and never on weekends or holidays. No timer or auto-fetch runs.
            </p>
          </div>
          <div className="vault-path">
            <span className="pill pill--warn">Live intraday</span>
            <h3>Chosen Indian broker API → read-only live feed</h3>
            <p>
              Separate from the vault. Choose Upstox or Dhan on Broker Connect and paste a session-only token; other
              brokers stay OAuth-planned and simulated. Live orders remain locked.
            </p>
            <button type="button" className="btn-secondary" onClick={() => setPage("broker")}>
              Open Broker Connect
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Fetch NSE Bhavcopy</h2>
            <p className="card__subtitle">
              One trading date per manual request, stored with source URL, download time and SHA-256.
            </p>
          </div>
          <DataBadge label="Manual fetch · no schedule" />
        </div>

        <div className="provider-form">
          <label className={`field${dateError ? " field--invalid" : ""}`}>
            <span>Trade date (India, YYYY-MM-DD)</span>
            <input
              type="date"
              value={date}
              max={today}
              disabled={fetching}
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? "vault-date-error vault-date-hint" : "vault-date-hint"}
              onChange={(event) => {
                setDate(event.target.value);
                if (dateError) setDateError(null);
              }}
            />
            {dateError ? (
              <span id="vault-date-error" className="field__error" role="alert">
                {dateError}
              </span>
            ) : null}
            <span id="vault-date-hint" className={`stat-hint${weekend ? " vault-date-hint--warn" : ""}`}>
              {weekend
                ? "Weekend in India — NSE does not publish bhavcopy on Sat/Sun, so this will likely be recorded as failed."
                : `Today in India: ${today}. NSE bhavcopy is end-of-day only; not available at market open.`}
            </span>
          </label>

          <label className="field">
            <span>Dataset</span>
            <select
              value={kind}
              disabled={fetching}
              onChange={(event) => {
                setKind(event.target.value as VaultFetchKind);
                setFetchError(null);
              }}
            >
              {VAULT_FETCH_KIND_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="stat-hint">UDiFF files for dates from 1 Jul 2024; legacy archives before that.</span>
          </label>

          <div className="field provider-form__wide">
            <span>Request options</span>
            <label className="vault-check">
              <input
                type="checkbox"
                checked={force}
                disabled={fetching}
                onChange={(event) => setForce(event.target.checked)}
              />
              <span>
                <strong>Re-download stored file</strong>
                <span className="stat-hint">Overwrite an already-stored file for this date instead of skipping it.</span>
              </span>
            </label>
          </div>
        </div>

        <div className="vault-fetch-actions">
          <button type="button" className="btn-primary" onClick={() => void submitFetch()} disabled={fetching}>
            {fetching ? "Fetching from NSE…" : "Fetch NSE bhavcopy"}
          </button>
          <button type="button" className="btn-secondary" onClick={resetToToday} disabled={fetching}>
            Reset to today (IST)
          </button>
        </div>
        <p className="card__footnote">
          Manual only — nothing is fetched on a schedule. Each click requests the selected date from the official NSE
          archive; blocked, delayed or missing files are recorded as failed with the error instead of fabricating rows.
        </p>

        {fetchError ? (
          <p className="form-error" role="alert">
            {fetchError}
          </p>
        ) : null}

        {fetching ? (
          <div className="vault-progress" role="status" aria-live="polite">
            <span className="vault-progress__dot" aria-hidden="true" />
            Fetching {selectedDateLabel} for {date} from the NSE archive… This can take 10–40 seconds. The monitor
            below updates when the request finishes.
          </div>
        ) : null}

        {fetchResult ? (
          <div className="vault-fetch-result" role="status" aria-live="polite">
            <div className="agent-result__head">
              <DataBadge
                label={
                  fetchResult.failed === 0 && fetchResult.stored > 0
                    ? "NSE bhavcopy stored"
                    : fetchResult.failed > 0
                      ? "Fetch recorded failures"
                      : "No new files stored"
                }
              />
              <span className="stat-hint">
                {fetchResult.date} · {FETCH_KIND_SHORT[fetchResult.kind]} · stored {fetchResult.stored}, skipped{" "}
                {fetchResult.skipped}, failed {fetchResult.failed} · {fetchResult.rows.toLocaleString("en-IN")} row(s)
              </span>
            </div>
            <div className="vault-result-list">
              {fetchResult.results.map((row) => (
                <article key={row.kind} className={`vault-result-row vault-result-row--${row.status}`}>
                  <div className="vault-result-row__head">
                    <div>
                      <strong>{kindLabel(row.kind)}</strong>
                      <span className="stat-hint"> · {row.filename || "No file"}</span>
                    </div>
                    <div className="vault-result-row__meta">
                      {resultSummary(row)}
                      <span className="stat-hint">{row.rows.toLocaleString("en-IN")} row(s)</span>
                      {row.url ? (
                        <a href={row.url} target="_blank" rel="noopener noreferrer">
                          NSE source ↗
                        </a>
                      ) : null}
                    </div>
                  </div>
                  {row.status === "failed" && row.error ? (
                    <p className="form-error">NSE archive request failed: {row.error}</p>
                  ) : null}
                  {row.status === "skipped" ? (
                    <p className="stat-hint">Already stored in the Data Vault for this date. Tick re-download to refresh it.</p>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Ingestion Monitor</h2>
            <p className="card__subtitle">
              Watch stored and failed bhavcopy attempts (latest 100) with provenance and errors.
            </p>
          </div>
          <div className="vault-monitor__controls">
            <button
              type="button"
              className={`btn-secondary watch-toggle${watch ? " watch-toggle--active" : ""}`}
              aria-pressed={watch}
              onClick={() => setWatch((value) => !value)}
            >
              {watch ? "● Watching · 5s" : "○ Watch · 5s"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => void loadVault()} disabled={vaultLoading}>
              {vaultLoading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="vault-monitor__toolbar">
          <label className="field vault-monitor__filter">
            <span>Filter log</span>
            <select
              value={statusFilter}
              aria-label="Filter Data Vault log by status"
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            >
              <option value="all">All attempts</option>
              <option value="stored">Stored only</option>
              <option value="failed">Failed only</option>
            </select>
          </label>
          <span className="stat-hint" role="status" aria-live="polite">
            {lastUpdated
              ? `Last checked ${lastUpdated.toLocaleTimeString("en-IN")}${watch ? " · auto-refresh every 5s" : " · manual refresh"}`
              : watch
                ? "Waiting for first refresh…"
                : "Manual refresh"}
          </span>
        </div>

        {vaultError && !vault ? (
          <div className="empty-state" role="alert">
            <p>Could not load Data Vault status. {vaultError}</p>
            <button type="button" className="btn-secondary" onClick={() => void loadVault()} disabled={vaultLoading}>
              Retry
            </button>
          </div>
        ) : vaultLoading && !vault ? (
          <div className="skeleton-grid" aria-busy="true">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        ) : vault ? (
          <>
            {vaultError ? (
              <p className="form-error" role="alert">
                Refresh failed: {vaultError} Showing the last loaded vault data.
              </p>
            ) : null}
            <div className="stat-grid stat-grid--four">
              <div className="stat-card stat-card--bare">
                <div className="stat-label">F&amp;O rows</div>
                <div className="stat-value stat-value--sm">{vault.counts.fno.toLocaleString("en-IN")}</div>
                <div className="stat-hint">eod_fno · used by real backtests</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Cash equity rows</div>
                <div className="stat-value stat-value--sm">{vault.counts.cash.toLocaleString("en-IN")}</div>
                <div className="stat-hint">eod_cash · reference history</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Date coverage</div>
                <div className="stat-value stat-value--sm">
                  {vault.dateRange.fromDate ?? "—"} → {vault.dateRange.toDate ?? "—"}
                </div>
                <div className="stat-hint">{vault.filesStored} stored file(s)</div>
              </div>
              <div className="stat-card stat-card--bare">
                <div className="stat-label">Fetch failures</div>
                <div className={`stat-value stat-value--sm ${vault.filesFailed > 0 ? "text-down" : "text-up"}`}>
                  {vault.filesFailed.toLocaleString("en-IN")}
                </div>
                <div className="stat-hint">{vault.filesTotal} total attempt(s) recorded</div>
              </div>
            </div>
            <DataTable
              columns={LOG_COLUMNS}
              rows={filteredFiles}
              rowKey={(row) => `${row.kind}-${row.filename}`}
              rowClassName={(row) => (row.status === "failed" ? "vault-log__row--failed" : "")}
              emptyMessage={logEmptyMessage}
              minWidth={820}
              ariaLabel="Data Vault fetch and file log"
            />
            <p className="card__footnote">
              Reference tables: corporate actions {vault.counts.corporateActions.toLocaleString("en-IN")} · lot sizes{" "}
              {vault.counts.lotSizes.toLocaleString("en-IN")} · expiries{" "}
              {vault.counts.expiryCalendar.toLocaleString("en-IN")}.
              {vault.filesTotal > vault.files.length
                ? ` Showing the latest ${vault.files.length} of ${vault.filesTotal} log entries.`
                : ""}
            </p>
          </>
        ) : (
          <div className="empty-state">No vault status yet. Choose a date and press Fetch NSE bhavcopy.</div>
        )}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Backfill &amp; Manual Import</h2>
            <p className="card__subtitle">
              For multi-year history or a bhavcopy you downloaded from NSE manually, use the CLI — same provenance and
              honest failed records.
            </p>
          </div>
          <DataBadge label="CLI · local SQLite" />
        </div>
        <pre className="pine-code vault-code">
          <code>{`# Backfill weekdays in a date range
npm run vault:ingest -- --kind all --from 2021-01-01 --to 2026-12-31 --limit 50

# Import a bhavcopy you downloaded manually
npm run vault:ingest -- --kind cash --file ./cm02JAN2025bhav.csv.zip --trade-date 2025-01-02

# Print raw vault status JSON
npm run vault:ingest -- --status`}</code>
        </pre>
        <p className="card__footnote">
          The Fetch button above only requests one selected date. The vault never feeds prices to live screens, and the
          broker live path never writes into the vault.
        </p>
      </section>
    </div>
  );
}
