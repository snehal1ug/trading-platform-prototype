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

## Brokers planned
Zerodha, Kotak, Fyers, Upstox, mStock, Dhan, Groww. Read-only default, live orders locked.

## AI providers planned
Gemini, OpenRouter, DeepSeek + OpenAI-compatible providers with fallback.

## Security
Never commit API keys, broker passwords, PIN, TOTP secrets, tokens, or .env files. Copy `.env.example` to `.env` for local values; `.env` is gitignored and secret scanning runs locally and in CI.

## Roadmap
- [x] Standalone React frontend rebuild
- [x] Backend + database
- [ ] NSE bhavcopy Data Vault 2021-2026
- [ ] Upstox/Dhan live data connector
- [ ] Real 5-year backtest
- [ ] Mobile layout density fix
