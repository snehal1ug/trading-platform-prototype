# Project State — trading-platform-prototype

> Last updated: 2026-12-22 (verified against disk)

## Goal
Indian F&O Trading Platform Prototype: Options OI Radar, Expiry Day Max Pain, Straddle/Strangle Pressure Mapping, AI Agent integration, Pine Script library, Paper Trading, 5-year backtest testing.

## Active Context
Frontend scaffold is extracted on disk (`docs/`, `package.json`, `index.html`, `src/`). Repo has a local `main` branch with no remote configured — pushes are not possible until `origin` is added. `npm install`, `npm run build` (tsc --noEmit + vite build) and Vite dev server verified.

## Progress (verified)
- [x] migrations/ (0002, 0003, 0005, 0007) + .env.example + ISSUES.md + README.md
- [x] Full MIT LICENSE restored from scaffold zip (replaces truncated text)
- [x] Frontend scaffold on disk + tsconfig.json, vite.config.ts, @types/react, @types/react-dom added
- [x] Issue #1 (partial): Sidebar, IndexDropdown, Expiry Day screen with MaxPainGauge, StraddleStrangleCard, PivotChart, RiskRewardCard, Option Chain Snapshot
- [x] Simulated data layer: data/indices.ts, data/optionChain.ts, types, format helpers, Zustand store
- [x] Build verified: `npm run build` passes; UI smoke-tested in Chrome via browse (index switch, expiry switch, sidebar nav, loading/error/empty states)
- [ ] Remaining pages/data fixtures (Dashboard, Options Radar, F&O, News, Broker, Agent, Paper Trading, Testing, Validation)
- [ ] Tailwind config (currently plain CSS; tailwindcss dep unused)
- [ ] Backend + database — NOT started
- [ ] NSE bhavcopy Data Vault, Upstox/Dhan connectors, 5-year backtest — NOT started
- [ ] Mobile layout density fix — NOT started
- [ ] Security hardening — NOT started
- [ ] Push to GitHub — blocked: no `origin` remote

## Decisions (from 2026-12-21 — goal/direction still valid)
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
- No git remote configured (`git remote -v` empty) — commit exists locally only; cannot push or open GitHub links until user adds origin.

## Next
1. Add git remote (if pushing to GitHub is desired) and push the local commit.
2. Build remaining pages/data fixtures per docs/FRONTEND_STRUCTURE.md (Dashboard, Options Radar, F&O Table, BrokerConnect, TestingBuild, etc.).
3. Wire Tailwind config or keep plain CSS convention.
4. Backend + database, then NSE bhavcopy Data Vault / Upstox connector / 5-year backtest.
