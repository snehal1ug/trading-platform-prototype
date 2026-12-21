# Project State — trading-platform-prototype

> Last updated: 2026-12-22 (verified against disk and `git log`)

## Goal
Indian F&O Trading Platform Prototype: Options OI Radar, Expiry Day Max Pain, Straddle/Strangle Pressure Mapping, AI Agent integration, Pine Script library, Paper Trading, 5-year backtest testing.

## Active Context
- Repo root: `/Users/snehalpatel/Downloads/trading-platform`, branch `main` tracks `origin/main` (`https://github.com/snehal1ug/trading-platform-prototype.git`).
- Latest pushed commit: `e5d7819` (expiry enhancements). All frontend screens are built and routed in `src/App.tsx`.
- `npm run validate` = secret scan → typecheck → Vitest (18 tests) → production build; all passing.
- GitHub secret scanning + push protection enabled on repo; `.github/workflows/ci.yml` runs validation on push/PR.

## Progress (verified)
- [x] Frontend shell: Sidebar, TopBar, IndexDropdown, Zustand stores (`useMarketStore`, `useTradingStore`), plain CSS dark theme in `src/index.css`.
- [x] Expiry Day desk: Max Pain gauge, momentum vs sideways prediction, entry/stop alerts, Straddle/Strangle, Greeks watcher (decay/increasing), time-decay seller view, Pivot chart, Risk:Reward, responsive option chain snapshot via `DataTable`. Every calculation shows formula inputs (`FormulaNote`).
- [x] Dashboard: Indian/global index cards, sector/global heatmaps, Bulls vs Bears, top movers, money flow.
- [x] Options OI Radar: buyer/seller views, buildup/covering colours, filters, PCR, OI walls.
- [x] F&O Stocks: 218-stock universe + 6 indices, search, sector filter, sorting, heatmap view, mobile cards.
- [x] News & Impact: Global / India / Major Impact tabs with impact badges.
- [x] Broker Connect: 7 brokers, OAuth-only simulated connect, primary/backup, fetch toggles, read-only lock, memory-only masked key.
- [x] AI Agent: control room (kill switch/session lock), provider settings (Gemini/OpenRouter/DeepSeek/OpenAI-compatible/custom presets, simulated `/models`, fallback chain), Pine library with copy.
- [x] Paper Trading: order pad with SL-side/qty/risk-% validation, R:R preview, close/delete confirmation, persistent trade logs, realised P&L.
- [x] Testing Build: deterministic model-simulated 5-year backtest engine + tests, NIFTY/BANKNIFTY/Full F&O, equity curve (Recharts), strategy leaderboard, saved runs. Explicitly labelled model-simulated until Data Vault loaded.
- [x] Validation & Security Center: in-browser run-all-tests suite (12 checks), kill switch, session lock, searchable audit log; `scripts/secret-scan.mjs`; CI workflow.
- [x] Simulated data fixtures: `fnoStocks.ts` (218 symbols), `market.ts`, `optionChain.ts`, `indices.ts`; `lib/optionsMath.ts`, `lib/buildup.ts`, `lib/backtest.ts` with unit tests.
- [ ] Issue #2: Backend + database (`server/index.mjs`, `server/migrate.mjs` referenced in package.json but NOT yet written).
- [ ] Issue #3: NSE bhavcopy Data Vault 2021–2026 (cash + F&O, corporate actions, lot sizes, expiry calendar, source + download date per file).
- [ ] Issues #4/#5: Upstox primary read-only + Dhan backup live connectors.
- [ ] Issue #6: Real 5-year backtest on Data Vault (replace model simulation).
- [ ] Issue #7: Mobile density polish beyond current responsive tables/cards.
- [ ] Issue #8: Remaining security hardening tied to backend (session lock enforcement, server-side audit log, live-order lock server-side).

## Decisions
| # | Decision | Date |
|---|---|---|
| 1 | Standalone React + TS + Vite frontend with plain CSS (no Tailwind wiring), Zustand state navigation | 2026-12-22 |
| 2 | Backend + database (agents, trade logs, broker settings, test runs) using existing migrations | 2026-12-22 |
| 3 | NSE bhavcopy Data Vault 2021-2026 | 2026-12-22 |
| 4 | Upstox live data connector (read-only) / Dhan backup connector | 2026-12-22 |
| 5 | Real 5-year backtest NIFTY/BANKNIFTY/Full F&O | 2026-12-22 |
| 6 | Mobile layout density fix | 2026-12-22 |
| 7 | Security: secret scanning, kill switch, audit log | 2026-12-22 |
| 8 | Backtest numbers must stay labelled model-simulated until real bhavcopy replay exists | 2026-12-22 |

## Blockers
- None. (GitHub PATCH for non-provider secret scanning / validity checks returned unchanged status — org/repo plan restriction; basic secret scanning + push protection are enabled.)

## Next
1. Issue #2: implement `server/migrate.mjs` and `server/index.mjs` (SQLite or existing DB choice per docs/migrations — inspect migrations and docs first), API routes for trades/audit/broker settings/providers/test runs/agent settings, validation and safe defaults; extend `.env.example` placeholders only.
2. Issue #3: Data Vault ingestion scripts for NSE bhavcopy with source/download date metadata.
3. Issues #4/#5: read-only Upstox/Dhan connectors with fallback.
4. Issue #6: real backtest replay on Data Vault.
5. Issue #7/#8: final mobile density and server-enforced security.
