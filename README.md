# Trading Platform Prototype

Indian markets trading platform prototype by [@snehal1ug](https://github.com/snehal1ug): F&O 218 stocks, Options OI Radar (Buyer/Seller), Expiry Day Max Pain auto-correct, Straddle/Strangle Pressure Mapping, Greeks watcher, Pivot chart, Risk:Reward buyer/seller, Heatmap, Bulls vs Bears, Indian/Global indices, Order Blocks, Global/India impact news, AI Agent Control Room, Pine Script library, Paper Trading & Trade Logs, 5-year Testing Build, Broker Connect, Data Vault, Validation & Security.

## Status
Prototype / paper trading only. Market data is simulated/seeded on screen until a live broker feed is connected with a session-only token. Backtest results are model-simulated until NSE bhavcopy data is loaded into the local Data Vault; when loaded, results are labelled **Real Data Vault** and only called proven after out-of-sample validation. Not financial advice.

**Live orders are LOCKED** until the owner explicitly approves live trading after paper trading and backtest validation. The server rejects `readOnly: false` and order-fetch toggles while locked, and no live order endpoint exists.

## Quick start
```bash
npm install
npm run dev          # frontend at http://localhost:5173 (proxies /api → 127.0.0.1:8787)
npm run db:migrate   # apply migrations to data/trading-platform.db
npm run server       # API + built frontend at http://127.0.0.1:8787
npm run validate     # secret scan → typecheck → Vitest + node:test → build
```

Requires Node 24+ (uses built-in `node:sqlite` and `node:test`; no native build dependencies).

## Laptop test steps (step-by-step)
1. `git clone https://github.com/snehal1ug/trading-platform-prototype.git && cd trading-platform-prototype`
2. `npm install` then `npm run validate` — expect secret scan 0 findings, 0 TypeScript errors, 93 Vitest tests (12 files) + 11 node:test checks passing, and a production build.
3. `npm run db:migrate` — applies migrations `0001`–`0010` into `data/trading-platform.db` (gitignored).
4. Terminal A: `npm run server` (API at `http://127.0.0.1:8787`). Check `curl http://127.0.0.1:8787/api/health` → `liveOrdersLocked: true`, `paperOnly: true`.
5. Terminal B: `npm run dev`, open `http://localhost:5173`.
6. Walk every sidebar screen: **Expiry Day** (search the index dropdown for `RELIANCE` — all 6 indices + 218 F&O stocks are selectable; check Max Pain, prediction/alerts, straddle/strangle, Greeks, time-decay seller, pivots, R:R and the formula notes), **Dashboard** (heatmaps, Bulls vs Bears, Money Flow, Order Blocks), **Options Radar** (Buyer/Seller, Smart Strike, full option chain, PCR, OI walls, buildup colours), **F&O Stocks**, **News & Impact**, **Broker Connect**, **AI Agent**, **Paper Trading**, **Data Vault**, **Testing Build**, **Validation**.
7. **Paper Trading:** open a paper trade with the full field set (targets 1/2/3, tight/trailing SL, trigger, warning, plans, logical entry, etc.); try a wrong-side SL or a risk % above your limit to see validation; close it with an exit reason; export CSV; delete with confirmation. AI-sourced duplicate logs are skipped by dedupe key.
8. **AI Agent:** Control Room → ask a question, approve or reject the explain-before-act card, verify a trade logic, generate a hedging plan, toggle monitoring. Providers → fetch `/models` with a session-only key (leave blank for offline providers), pick a model and fallback chain. Pine Library → add/edit a script, see syntax validation errors, restore a version. The five required scripts (EMA 9/21+RSI+VWAP, Supertrend+ATR, ORB, RSI Divergence, Position Size Calculator) ship built-in.
9. **Data Vault (manual NSE fetch):** open Data Vault, choose a trade date (defaults to today IST, future dates rejected), dataset (`F&O`, `Cash` or `Both`) and optional `Re-download stored file`, then press **Fetch NSE bhavcopy**. Nothing runs on a schedule. The result appears immediately and in the **Ingestion Monitor** (latest 100 attempts with source URL, filename, rows, status and full error for failures). The **Watch · 5s** toggle polls while the tab is visible; filter by Stored/Failed; already-stored files are skipped unless re-download is ticked.
10. **Testing Build:** view Data Vault status and use **Fetch NSE data** / **Open Data Vault fetch & monitor** to populate real history; with an empty vault, running a backtest must show the honest "No FUTIDX rows…" message and never fabricate numbers. CLI backfill is still available:
   ```bash
   npm run vault:ingest -- --kind all --from 2021-01-01 --to 2026-12-31 --limit 50
   npm run vault:ingest -- --status
   ```
   Then run NIFTY / BANKNIFTY / Full F&O backtests and check in-sample vs out-of-sample metrics, costs/slippage, leaderboard and equity curve.
11. **Validation & Security:** click **Run all tests** (13 in-browser checks including options math, Greeks, buildup, risk validation and simulated/live provenance labels); toggle kill switch (paper trades and `/api/ai/chat` return 423); lock session; review the merged server + local audit log.
12. **Broker Connect (separate live-data path):** 7 brokers, read-only locked ON, OAuth redirect URL only. Only **Upstox** and **Dhan** have implemented live read-only connectors — choose either one as the **Live data broker** in the Live Read-Only Feed panel. Paste the matching session-only token (Dhan also needs client id; kept in memory only, masked, never stored/logged) and fetch live quotes/option chain; fallback attempts are listed. Other brokers are OAuth-planned: their modal explains they cannot fetch live data and stay simulated. Without a token, simulated data stays labelled "Simulated data".
13. **Mobile:** open DevTools device toolbar at 390×844 and rotate to landscape — bottom mobile nav (includes Vault), table→card layouts, 44px touch targets, no horizontal scroll, footer disclaimer visible.

## Backend (Issue #2)
Dependency-free Node HTTP API using built-in `node:sqlite` (`server/index.mjs`, `server/db.mjs`, `server/migrate.mjs`, `server/validation.mjs`). Database path defaults to `data/trading-platform.db` (override with `DATABASE_PATH`); migrations in `migrations/` are applied once and tracked in `schema_migrations`. Migration `0010_extend_trade_logs.sql` adds the extended trade-log fields without breaking existing tables.

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Health, paper-only and live-order lock status |
| `GET/PATCH /api/agent/settings` | Kill switch, session lock, provider/model fallback and connections (API keys rejected) |
| `POST /api/security/kill-switch` | Activate/release kill switch (blocks new paper trades and AI chat immediately) |
| `POST /api/security/session-lock` | Lock/unlock mutations |
| `GET/POST /api/trades`, `PATCH /api/trades/:id/close`, `DELETE /api/trades/:id` | Paper trade log with SL-side, qty, risk-% and extended field validation |
| `GET/PATCH /api/broker/settings` | Primary/backup brokers, fetch toggles, read-only lock |
| `GET /api/connectors/status`, `GET /api/connectors/oauth-url` | Read-only connector status and official Upstox OAuth URL |
| `POST /api/connectors/quotes`, `POST /api/connectors/option-chain` | Read-only live quotes / option chain (optional `broker: "upstox" \| "dhan"` user choice; the other implemented connector is labelled backup fallback) |
| `GET /api/vault/status` | Data Vault provenance, stored/failed counts and latest 100 attempts with error messages |
| `POST /api/vault/fetch` | Manual on-demand NSE bhavcopy fetch (`date` YYYY-MM-DD defaults to today IST, `kind` `fno`/`cash`/`both`, optional `force`); skips stored files unless forced, records failures with errors, writes audit log |
| `POST /api/backtest/run` | Real Data Vault replay backtest with walk-forward split and costs |
| `POST /api/ai/models`, `POST /api/ai/chat` | OpenAI-compatible provider proxy (session key header, model fallback) |
| `GET/POST /api/test-runs`, `DELETE /api/test-runs/:id` | Saved backtest runs |
| `GET /api/audit-log` | Searchable audit trail for settings/agent/trade/broker/testing/security events |

Security: API keys, tokens, passwords, PINs and TOTP secrets are rejected by the server and never stored or logged. While session lock is on, mutations return 423. `readOnly: false` and `fetchOrders: true` are rejected while live orders are locked. Provider keys are sent per request via `X-Provider-Key`; broker tokens via `X-Upstox-Token`, `X-Dhan-Token` and `X-Dhan-Client-Id` (fallbacks `X-Broker-Access-Token`, `X-Broker-Client-Id`) and are never persisted.

## Data Vault (Issue #3)
NSE bhavcopy EOD data vault with per-file provenance (`source`, `source_url`, `downloaded_at`, `sha256`, `bytes`, `rows_imported`, `status`, `error`) in `vault_files`, plus `eod_cash`, `eod_fno`, `corporate_actions`, `lot_sizes` and `expiry_calendar` tables.

**Manual Fetch button + monitor (Data Vault page):** choose one trading date (default today IST, future dates rejected), dataset (`F&O`, `Cash` or `Both`) and optional re-download, then press **Fetch NSE bhavcopy**. NSE bhavcopy is published after the 3:30 PM IST close (typically ~6:00–6:30 PM IST, sometimes later) and not on weekends/holidays; this prototype is strictly on-demand with no timer or auto-scheduled ingestion. The watchable **Ingestion Monitor** shows the latest 100 attempts with stored/failed filters, refresh, and a **Watch · 5s** polling toggle; failed records keep their error text and are retried on the next fetch. The same logic backs `POST /api/vault/fetch` and the CLI via shared `server/vaultFetch.mjs`. The vault feeds backtests only — live intraday data comes from Broker Connect, never from the vault.

```bash
# Fetch real NSE bhavcopy archives (old pre-Jul-2024 format and UDiFF format are auto-detected)
npm run vault:ingest -- --kind all --from 2021-01-01 --to 2026-12-31 --limit 50
npm run vault:ingest -- --kind cash --date 2025-01-02
npm run vault:ingest -- --kind fno --date 2025-01-02

# Import manually downloaded files (csv or csv.zip)
npm run vault:ingest -- --kind cash --file ./cm02JAN2025bhav.csv.zip --trade-date 2025-01-02
npm run vault:ingest -- --kind corporate_actions --file ./corporate_actions.csv
npm run vault:ingest -- --kind lot_sizes --file ./lot_sizes.csv
npm run vault:ingest -- --kind expiry_calendar --file ./expiry_calendar.csv

# Check vault status
npm run vault:ingest -- --status

# One manual on-demand fetch through the API (server on 127.0.0.1:8787)
curl -X POST http://127.0.0.1:8787/api/vault/fetch \\
  -H 'Content-Type: application/json' \\
  -d '{"date":"2025-01-02","kind":"both"}'
```

Reference CSV headers: `symbol,ex_date,action_type,ratio,dividend_amount` · `symbol,effective_from,lot_size` · `exchange,symbol,expiry_date,expiry_type`. Failed NSE fetches are recorded with `status = 'failed'` and an error message; no rows are fabricated. Vault data stays local under `data/` and is gitignored.

## Real 5-year backtest (Issue #6)
`POST /api/backtest/run` replays `eod_fno` rows from the Data Vault for NIFTY and BANKNIFTY futures (`FUTIDX`) and aggregated Full F&O stock futures (`FUTSTK`), plus option-chain stats where present. It runs five strategies with configurable brokerage and slippage, a 70/30 in-sample/out-of-sample walk-forward split, and reports trades, win rate, net return, CAGR, max drawdown, profit factor, Sharpe, test (out-of-sample) return, verdict, parameters and data source. A strategy is only marked **proven** when out-of-sample trades ≥ 10, out-of-sample net return > 0, out-of-sample Sharpe ≥ 0.5 and profit factor ≥ 1.2. Empty or insufficient vault data returns `realData: false` with an explanatory message and zero fabricated numbers. The Testing Build screen keeps a separate, clearly labelled model-simulated section for practice when no vault data exists.

## Live connectors (Issues #4, #5)
Read-only Upstox and Dhan clients live in `server/connectors.mjs` with injectable `fetch` for tests. Both use official documented endpoints only (no invented endpoints or auth flows). Live data is a separate path from the Data Vault: the user chooses Upstox or Dhan in Broker Connect's **Live data broker** select, and the request sends that explicit `broker` choice with session-only tokens in headers. The chosen broker is tried first; if it fails/times out/rate-limits, the other implemented connector is used as a labelled backup and reported in `source`/`attempts`. Other Indian brokers remain OAuth-planned and simulated — requesting them returns a clear 400 instead of silently picking another connector. Broker Connect only requests an OAuth redirect URL (Upstox) and never asks for password, PIN or TOTP. Live orders remain locked.

## AI Agent, Providers & Pine Library
- **Control Room:** chat with explain-before-act approval cards (never silent trades), market-structure view, hedging plan, trade-logic verification, continuous 20s simulated monitoring, paper auto-trading only, kill switch and session lock.
- **Providers:** Gemini, OpenRouter, DeepSeek and OpenAI-compatible presets plus custom base URL; multiple connections; real `GET {baseUrl}/models` discovery; selectable fallback chain with automatic fallback on timeout/network/401/403/404/408/425/429/5xx. Keys are session-memory only and never stored, logged or echoed.
- **Pine Library:** built-in required scripts (EMA 9/21+RSI+VWAP, Supertrend+ATR, Opening Range Breakout, RSI Divergence, Position Size Calculator), add/edit scripts, structural v5 syntax validation (`src/lib/pine.ts`), and per-script version history with restore/delete.

## Paper Trading & Trade Logs
One format for AI and manual logs with every required field: Instrument, View/Setup, Long/Short, Timeframe, Entry, SL, Tight SL, Trailing SL, Target 1/2/3, R:R, Trigger, Warning, Plan A, Plan B, If-Plan, Takeaway, Logical Entry, Setup View, Logic, Status, PnL, Exit Reason. Includes risk-% and SL-side validation, R:R preview, CSV export of all columns, AI dedupe keys (duplicate AI logs skipped) and confirm-before-delete.

## Brokers
Zerodha, Kotak, Fyers, Upstox, mStock, Dhan, Groww. Read-only default, live orders locked. Only Upstox and Dhan have implemented read-only live data clients in this prototype; the rest are OAuth-planned and clearly marked as having no live connector yet.

## AI providers
Gemini, OpenRouter, DeepSeek + OpenAI-compatible providers with fallback chain, via the server proxy.

## Security (Issue #8)
Never commit API keys, broker passwords, PIN, TOTP secrets, tokens, or .env files. Copy `.env.example` to `.env` for local values; `.env` is gitignored and secret scanning runs locally (`npm run secret-scan`, also part of `npm run validate`) and in CI. Server-side kill switch, session lock, audit log and live-order lock are enforced; the Validation & Security Center syncs them with the backend and checks simulated/live provenance labels and the "Not financial advice" disclaimer.

## Known limitations
- Market prices, OI, news, flow and order blocks on screen are simulated/seeded unless fetched live through Broker Connect with a session token; they are labelled accordingly.
- Real backtests require local NSE bhavcopy ingestion into `data/`; no data is bundled in the repo. The Data Vault fetch is manual/on-demand EOD history only (not live intraday) and can take 10–40s per request.
- Live order placement, holdings/positions/orders fetch and Dhan OAuth callback are intentionally not implemented while live orders are locked.
- AI provider calls need the user's own API key entered in the UI (memory-only); no key is bundled.
- Pine validation is a structural pre-check, not the TradingView compiler.
- The production bundle is one ~900 kB chunk (no code splitting yet).

## Roadmap
- [x] Standalone React frontend rebuild
- [x] Backend + database
- [x] NSE bhavcopy Data Vault ingestion (fetch/import tooling + provenance tables; run backfill to populate local `data/`)
- [x] Manual NSE Fetch button + watchable Data Vault ingestion monitor (no auto-schedule) and user-chosen Upstox/Dhan live-data broker selection
- [x] Upstox/Dhan live data connector (read-only, session-only tokens, backup fallback)
- [x] Real 5-year backtest (Data Vault replay, walk-forward split, costs, honest empty-vault response)
- [x] Mobile layout density fix (bottom mobile nav, table→card layouts, ≥44px touch targets, no horizontal scroll)
- [x] Security hardening (server kill switch, session lock, audit log, live-order lock, secret scan in CI)
- [ ] Live trading enable (requires explicit owner approval after paper + backtest validation)
