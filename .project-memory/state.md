# Project State — trading-platform-prototype

> Last updated: 2026-12-21

## Goal
Indian F&O Trading Platform Prototype: Options OI Radar, Expiry Day Max Pain, Straddle/Strangle Pressure Mapping, AI Agent integration, Pine Script library, Paper Trading, 5-year backtest testing.

## Active Context
Working on standalone React frontend scaffold + Vite dev server. Backend/database still pending. Issues #1–8 open.

## Progress
- [x] Initial spec scaffold (migrations, env example, issues)
- [x] LICENSE replaced with full MIT text
- [x] docs/FRONTEND_STRUCTURE.md + docs/COMPONENTS.md
- [x] package.json, index.html, src/main.tsx, src/App.tsx, src/index.css, src/lib/optionsMath.ts
- [x] Layout components: Sidebar, Header, IndexDropdown; Pages: Dashboard, OIRadar, ExpiryDay
- [ ] Tailwind config, remaining pages/data fixtures, backend/database
- [ ] Issue #1: Sidebar + IndexDropdown + Expiry Day screen

## Decisions
| # | Decision | Date |
|---|---|---|
| 1 | Standalone React frontend rebuild (sidebar, dashboard, expiry day) | 2026-12-21 |
| 2 | Backend + database (agents, trade logs, broker settings, test runs) | 2026-12-21 |
| 3 | NSE bhavcopy Data Vault 2021-2026 | 2026-12-21 |
| 4 | Upstox live data connector (read-only) / Dhan backup connector | 2026-12-21 |
| 5 | Real 5-year backtest NIFTY/BANKNIFTY/Full F&O | 2026-12-21 |
| 6 | Mobile layout density fix | 2026-12-21 |
| 7 | Security: secret scanning, kill switch, audit log | 2026-12-21 |

## Blockers
None

## Next
1. Complete issue #1 (Sidebar + IndexDropdown + Expiry Day).
2. Finish remaining pages and data fixtures.
3. Implement backend + database.
4. Connect NSE bhavcopy Data Vault.
5. Set up Upstox/Dhan connectors.
6. Run real 5-year backtest.
7. Fix mobile layout density.
8. Enable security (secret scanning, kill switch, audit log).
