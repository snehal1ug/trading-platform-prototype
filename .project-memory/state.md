# Project State — trading-platform-prototype

> Last updated: 2026-12-24 (verified against disk, tests and `git log`)

## Goal
Indian F&O Trading Platform Prototype: Options OI Radar, Expiry Day Max Pain, Straddle/Strangle Pressure Mapping, AI Agent Control Room, Pine Script library, Paper Trading & Trade Logs, 5-year backtest, Data Vault, Broker Connect, Validation & Security. Paper trading only; live orders locked until owner explicit approval.

## Active Context
- Repo root: `/Users/snehalpatel/Downloads/trading-platform`, branch `main` tracks `origin/main` (`https://github.com/snehal1ug/trading-platform-prototype.git`).
- 2026-12-23/24 manual NSE fetch + broker choice: added Data Vault nav/page with on-demand NSE bhavcopy Fetch button (IST date, future-date block, weekend hint, F&O/Cash/Both, force re-download, per-file result), watchable Ingestion Monitor (5s polling toggle, refresh, stored/failed filter, latest 100 attempts incl. errors), `POST /api/vault/fetch` + shared `server/vaultFetch.mjs`, provenance/failure status fields (`filesFailed`, `filesTotal`, `files`), BacktestPage links, and explicit user-chosen live broker in Broker Connect (Upstox or Dhan only; other brokers marked OAuth-planned/no live connector; 400 for unimplemented brokers; labelled backup fallback).
- Earlier UI pass: removed standalone TopBar, added auto-collapsing `StatusDot` (amber simulated → emerald `Live data` wired to `useLiveFeedStore` from Broker Connect live fetch), moved Kill switch + `Paper Only`/`Live Locked` session lock into Sidebar footer, moved compact instrument selector into Radar/Broker/Agent headers, and tightened global card/grid spacing for above-the-fold density. Expiry Day polish: stripped inline FORMULA notes and subtitles from all nine Expiry Day cards and made the feed status dot solid/non-pulsing so it stays visible after auto-collapse. Eyebrow cleanup: removed `· Issue #...` dev references from all page eyebrows and the placeholder page copy. Eyebrow removal: deleted the redundant uppercase eyebrow labels above page titles on all 10 pages so each page opens with just its heading/subtitle. Expiry Day card grid fix: equal-height paired cards via scoped `.grid-2--stretch` + flex cards + `justify-between` on prediction/R:R, and aligned Greeks summary values with a uniform 2rem label row. Risk:Reward/Greeks/time-decay pass: standard `1 : 2.00` notation + comma-formatted editable inputs + aligned stat labels; Greeks card now full-width showing all 11 table columns (with `DataTable` overflow-aware scroll hint on narrow desktops); concise nowrap Greeks labels with `Option buyer decay` hint; seller pill reads `Max profit ≈ 402.58 (if pinned at 26,500)`. Earlier feature commits: `4e463b1` (security wiring), `346ff94` (UI market/mobile), `3751a27` (backtest UI), `fc7f1cf` (paper trading), `ac16daf` (agent/pine), `fbdd9e8` (server AI proxy + real backtest + migration 0010), `4483bae` (connectors).
- 2026-12-23 interaction polish pass: every Expiry Day card now uses `ExpandableCard` with hover/focus-revealed Minimize/Expand + Maximize/Restore controls, localStorage layout persistence (`tp.expiry-card-layout.v1`), sidebar `Reset layout`, LIFO Escape stack, keyboard-first IndexDropdown/expiry pills, amber focus-visible rings, sticky table headers + amber ATM row + ITM/OTM shading + `Jump to ATM` when maximized, comma formatting in alerts/prediction/strangle readouts, and inline kill-switch confirmation with red `Kill switch ON` state.
- 2026-12-23 backtest failure fix: blank/invalid inputs are now caught before any API call (string-backed numeric fields + field-level errors/aria-invalid); friendly "Backend unavailable. Start it with `npm run server` and retry." for dead backend/proxy-500 (no bogus `dev:all` hint); direct `runRealBacktest` options validated and metrics guarded against NaN/Infinity; simulated engine rejects bad inputs/unknown instruments and never emits non-finite metrics; BacktestPage marks vault readiness from `counts.fno > 0` with honest empty-vault messaging and handles sim errors; .empty-state command block wraps on mobile (0 overflow at 390×844).
- `npm run validate` passes: secret scan 0 findings, `tsc --noEmit` clean, Vitest 93 tests (12 files), node:test 11 tests, production build OK. Live CDP checks verified Data Vault fetch/skip/failure/filter/watch/offline, Broker broker-choice flow, Backtest links, and mobile 390×844 0 overflow.
- Headless Chrome smoke test: all 10 nav screens render with zero console errors/exceptions; mobile 390×844 has 0 horizontal overflow; Validation "Run all tests" 13/13 passed.
- GitHub secret scanning + push protection enabled; CI workflow runs validation on push/PR.

## Progress (verified)
- [x] Issue #1: Standalone React frontend rebuild — all 13 sections built: Expiry Day, Dashboard (incl. Order Blocks), Options OI Radar (incl. Smart Strike + full option chain), F&O Stocks, News & Impact, Broker Connect, AI Agent Control Room, Pine Library, Provider Settings, Paper Trading & Trade Logs, Testing Build, Data Vault UI, Validation & Security Center.
- [x] Issue #2: Backend + database — `server/index.mjs`, `server/db.mjs`, `server/migrate.mjs`, `server/validation.mjs`, migrations 0001–0010, extended trade logs.
- [x] Issue #3: Data Vault — `migrations/0009`, `server/vault.mjs`, `server/vaultFetch.mjs`, `scripts/vault-ingest.mjs`, `GET /api/vault/status`, `POST /api/vault/fetch`; real NSE bhavcopy fetch verified (2021 + 2025 formats); Data Vault page with manual Fetch button + watchable ingestion monitor (on-demand only, no scheduler).
- [x] Issue #4/#5: Read-only Upstox + Dhan connectors (`server/connectors.mjs`), user-chosen live broker per request/first, labelled backup fallback on timeout/429/5xx/401/403, planned brokers rejected 400 and marked in UI, session-only token headers, Broker Connect live read-only panel.
- [x] Issue #6: Real 5-year backtest — `server/backtest.mjs`, `POST /api/backtest/run`, Data Vault replay for NIFTY/BANKNIFTY/Full F&O, 5 strategies, costs/slippage, 70/30 walk-forward split, honest empty-vault response; BacktestPage wired with vault status and simulated fallback clearly separated.
- [x] Issue #7: Mobile layout density — bottom mobile nav, table→cards, ≥44px touch targets (toggle labels 52px), no horizontal scroll at 390×844.
- [x] Issue #8: Security — secret scanner (`scripts/secret-scan.mjs`), CI, server kill switch (blocks paper trades + AI chat 423), session lock (mutations 423), server audit log, live-order lock, validation suite 13/13, provenance/disclaimer checks, global footer disclaimer.
- [x] AI Agent/Providers/Pine — full control room, explain-before-act approvals, hedging, logic verification, monitoring, real `/models` discovery + fallback chain via `server/ai.mjs`, versioned Pine Library with v5 structural validation.
- [x] Paper Trading — all required fields, CSV export, AI dedupe, confirm-before-delete, risk/SL validation, close with exit reason.
- [x] README updated with roadmap, laptop test steps, endpoints, limitations; `.gitignore` fixed `/data/` so `src/data` is not ignored for new files.

## Decisions
| # | Decision | Date |
|---|---|---|
| 1 | Standalone React + TS + Vite frontend with plain CSS, Zustand state navigation | 2026-12-22 |
| 2 | Dependency-free Node HTTP API + built-in `node:sqlite`; sqlite tests via `node --test` (`*.check.mjs`) | 2026-12-22 |
| 3 | NSE bhavcopy Data Vault with per-file provenance; failed fetches recorded, nothing fabricated | 2026-12-22 |
| 4 | Upstox primary + Dhan backup read-only clients; tokens session-only via headers, never stored/logged | 2026-12-22 |
| 5 | Real backtest proven only when OOS trades ≥10, OOS net return >0, OOS Sharpe ≥0.5, profit factor ≥1.2 | 2026-12-22 |
| 6 | Mobile bottom nav + table→card layout; no horizontal overflow | 2026-12-22 |
| 7 | API keys UI-memory only via `X-Provider-Key`; secret scan local + CI; live orders locked server-side | 2026-12-22 |
| 8 | All simulated data labelled; model-simulated backtest kept separate from real vault replay | 2026-12-22 |
| 9 | NSE bhavcopy fetch is manual/on-demand UI + API only (no scheduler); Data Vault history path stays separate from broker live path | 2026-12-23 |
| 10 | User picks live broker (Upstox or Dhan only); other brokers OAuth-planned and rejected by live endpoints; fallback attempts labelled | 2026-12-23 |

## Blockers
- None. (GitHub PATCH for non-provider secret scanning / validity checks returned unchanged status — org/repo plan restriction; basic secret scanning + push protection are enabled.)

## Next
- Optional owner-approved follow-ups: run full Data Vault backfill (`npm run vault:ingest -- --kind all --from 2021-01-01 --to 2026-12-31 --limit 50`) for real 5-year backtests; add code splitting for the ~900 kB bundle; implement live order placement only after explicit owner approval and paper + backtest validation.
