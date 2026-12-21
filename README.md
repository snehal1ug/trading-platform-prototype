# Trading Platform Prototype

Indian markets trading platform prototype by [@snehal1ug](https://github.com/snehal1ug): F&O 218 stocks, Options OI Radar (Buyer/Seller), Expiry Day Max Pain auto-correct, Straddle/Strangle Pressure Mapping, Greeks watcher, Pivot chart, Risk:Reward buyer/seller, Heatmap, Bulls vs Bears, Indian/Global indices, Global/India impact news, AI Agent, Pine Script library, Paper Trading, Trade Logs, 5-year Testing Build, Broker Connect, Validation & Security.

## Status
Prototype / paper trading only. Market data simulated/seeded until live broker feed connected. Backtest results model-simulated until NSE bhavcopy Data Vault loaded. Not financial advice.

Live orders are LOCKED until the owner explicitly approves live trading after paper trading and backtest validation.

## Quick start
```bash
npm install
npm run dev          # frontend at http://localhost:5173
npm run db:migrate   # apply migrations to data/trading-platform.db
npm run server       # API + built frontend at http://127.0.0.1:8787
npm run validate     # secret scan → typecheck → tests → build
```

## Backend (Issue #2)
Dependency-free Node HTTP API using built-in `node:sqlite` (`server/index.mjs`, `server/db.mjs`, `server/migrate.mjs`, `server/validation.mjs`). Database path defaults to `data/trading-platform.db` (override with `DATABASE_PATH`); migrations in `migrations/` are applied once and tracked in `schema_migrations`.

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Health, paper-only and live-order lock status |
| `GET/PATCH /api/agent/settings` | Kill switch, session lock, provider/model fallback and connections (API keys rejected) |
| `POST /api/security/kill-switch` | Activate/release kill switch (blocks new paper trades immediately) |
| `POST /api/security/session-lock` | Lock/unlock mutations |
| `GET/POST /api/trades`, `PATCH /api/trades/:id/close`, `DELETE /api/trades/:id` | Paper trade log with SL-side, qty and risk-% validation |
| `GET/PATCH /api/broker/settings` | Primary/backup brokers, fetch toggles, read-only lock |
| `GET/POST /api/test-runs`, `DELETE /api/test-runs/:id` | Saved backtest runs |
| `GET /api/audit-log` | Searchable audit trail for settings/agent/trade/broker/testing/security events |

Security: API keys, tokens, passwords, PINs and TOTP secrets are rejected by the server and never stored or logged. While session lock is on, mutations return 423. `readOnly: false` and `fetchOrders: true` are rejected while live orders are locked.

## Data Vault (Issue #3)
NSE bhavcopy EOD data vault with per-file provenance (`source`, `source_url`, `downloaded_at`, `sha256`, `bytes`, `rows_imported`) in `vault_files`, plus `eod_cash`, `eod_fno`, `corporate_actions`, `lot_sizes` and `expiry_calendar` tables.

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
```

Reference CSV headers: `symbol,ex_date,action_type,ratio,dividend_amount` · `symbol,effective_from,lot_size` · `exchange,symbol,expiry_date,expiry_type`. Failed NSE fetches are recorded with `status = 'failed'` and an error message; no rows are fabricated. Vault data stays local under `data/` and is gitignored.

## Brokers planned
Zerodha, Kotak, Fyers, Upstox, mStock, Dhan, Groww. Read-only default, live orders locked.

## AI providers planned
Gemini, OpenRouter, DeepSeek + OpenAI-compatible providers with fallback.

## Security
Never commit API keys, broker passwords, PIN, TOTP secrets, tokens, or .env files. Copy `.env.example` to `.env` for local values; `.env` is gitignored and secret scanning runs locally and in CI.

## Roadmap
- [x] Standalone React frontend rebuild
- [x] Backend + database
- [x] NSE bhavcopy Data Vault ingestion (fetch/import tooling + provenance tables; run backfill to populate local `data/`)
- [ ] Upstox/Dhan live data connector
- [ ] Real 5-year backtest
- [ ] Mobile layout density fix
