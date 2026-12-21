# Agent Instructions — One Master Instruction

> Coding Agent: read this file fully, plus README.md, ISSUES.md, docs/FRONTEND_STRUCTURE.md, docs/COMPONENTS.md, migrations/, src/lib/optionsMath.ts.
> Complete the FULL task in ONE run. Do not do bit by bit. Do not stop after scaffold.
> Demo page: `docs/agent_master_instruction.html` (open in browser, Copy button copies same instruction).

## Copy Card

```text
ONE MASTER INSTRUCTION — COMPLETE THE FULL TASK IN ONE RUN. DO NOT DO BIT BY BIT, DO NOT STOP AFTER SCAFFOLD, DO NOT ASK FOR NEXT STEP BETWEEN SECTIONS. Complete every section below, test everything, commit, then give final report.

REPO: https://github.com/snehal1ug/trading-platform-prototype (public, owner snehal1ug)
First read: README.md, ISSUES.md, docs/FRONTEND_STRUCTURE.md, docs/COMPONENTS.md, migrations/, src/lib/optionsMath.ts. Issues #1-#8 are ALL in scope in this one run.

GOAL: Standalone Indian F&O trading platform. Paper trading first. LIVE ORDERS LOCKED until owner explicitly approves after paper + backtest validation. Show disclaimer: prototype, not financial advice.

STACK: React + TypeScript + Vite, Tailwind, Zustand, React Query, Recharts/Lightweight Charts. Backend + database extending migrations/ (do not break existing tables). App must run: npm install && npm run dev. Production build must pass: npm run build. No TypeScript errors, no console errors, no dead buttons, every screen has loading/empty/error states.
LAYOUT: Touch responsive, fit-to-screen, auto portrait/landscape, mobile density fixed, touch targets >=44px, no horizontal scroll, tables become cards on mobile, proper sidebar + mobile nav.

BUILD ALL SCREENS COMPLETE:
1. Dashboard: Heatmap, Bulls vs Bears count, Indian indices cards/list, Global indices heatmap, Money Flow / Follow the Money, Order Blocks.
2. News: Global, India, Major Impact tabs, impact badge, source + time.
3. F&O: full Indian F&O list (~218 stocks + indices), search, sort, filter, heatmap colours, lot size, expiry.
4. Options OI Radar: Buyer view + Seller view, option chain, PCR, OI walls, Smart Strike, filters, buildup/covering with background colours: Long Buildup, Short Buildup, Long Covering, Short Covering.
5. Expiry Day: full index dropdown (NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, SENSEX, BANKEX + F&O stocks), Max Pain with auto-correcting movement tracking, momentum vs sideways expiry prediction, prediction/entry/SL alerts, Straddle/Strangle pressure mapping with breakevens, Greeks watcher (theta decay / IV increasing), time-decay seller view, Pivot chart card (P,R1-R3,S1-S3), Buyer/Seller Risk:Reward with win-rate needed.
6. Broker Connect: Zerodha, Kotak, Fyers, Upstox, mStock, Dhan, Groww. Primary/backup selection (Upstox primary, Dhan backup recommended), fetch toggles: quotes, option chain, holdings, positions, orders. Read-only default ON.
7. AI Agent Control Room: full chat control, agent can read/modify/build Pine Script, test/verify trade logic, continuous monitoring, market-structure logical view, hedging plan if view goes wrong, paper auto-trading only, explain before acting, never silent trades, kill switch.
8. Pine Library / Functions: EMA 9/21+RSI+VWAP, Supertrend+ATR, ORB, RSI Divergence, Position Size Calculator. User add/edit Pine manually, syntax validation, version history.
9. Provider Settings: Gemini, OpenRouter, DeepSeek major + full OpenAI-compatible provider/baseURL dropdown + custom provider. Multiple connections, auto-fetch/search/select latest models from /models endpoint, fallback chain on timeout/429/5xx to next model/provider.
10. Paper Trading + Trade Logs (AI + Manual same format): Instrument, View/Setup, Long/Short, Timeframe, Entry, SL, Target 1/2/3, R:R, Trigger, Warning, Plan A, Plan B, If-Plan, Takeaway, Logical Entry, Tight SL, Trailing SL, Setup View, Logic, Status, PnL, Exit Reason. CSV export, dedupe AI logs, confirm before delete.
11. Testing Build: 5-year backtest for NIFTY, BANKNIFTY, Full F&O separately, all strategies, leaderboard, equity curve, per-strategy results: trades, win rate, net return, CAGR, max drawdown, profit factor, Sharpe, test return, verdict, parameters, data source, costs/slippage. Walk-forward/out-of-sample split before calling setup proven.
12. Data Vault: NSE bhavcopy EOD cash+F&O 2021-2026 loader, corporate actions, lot history, expiry calendar, source + download date stored per file.
13. Validation & Security Center: run-all-tests, input validation (SL correct side, qty>0, risk limits), kill switch, session lock, audit log, simulated/live labels check.

OPTIONS MATH: Extend src/lib/optionsMath.ts, unit test it: Max Pain, PCR, pivots, risk:reward, Greeks (delta,gamma,theta,vega,IV), straddle/strangle breakevens/pressure, buildup classification from price+OI change. Show formula inputs on screen, no black-box numbers.

DATA HONESTY: Until live feed connected ALL data simulated/seeded, label every screen "Simulated data". Backtest model-simulated until real Data Vault loaded, label clearly. Never claim live/real-time/proven/profitable without source proof. Live connectors: Upstox primary read-only, Dhan backup, official docs only, do not invent endpoints/auth.

SECURITY NON-NEGOTIABLE: Public repo. NEVER commit API keys, broker secret, password, PIN, TOTP, tokens, .env. Keys in UI only, never stored in DB, never logged, masked. Broker login official OAuth/redirect only, never ask password/PIN/TOTP in our UI, no barcode login unless broker officially supports. .env.example empty placeholders only, secret scanning on. Check git diff for secrets before every commit.

FINISHING RULES: Update README roadmap + laptop test steps. Close issues #1-#8 only if acceptance met, otherwise comment exact remaining gap. Commit in logical commits with issue numbers, push to main (or PR if branch protection). Final report must contain: commit links, what was built per screen, how owner tests on laptop step-by-step, simulated vs live status, known limitations, security checklist result.
STOP AND ASK OWNER ONLY FOR: live trading enable, storing any credential, paid API, destructive DB change, unclear broker auth. For everything else, decide sensibly and complete in this one run.
```

## Acceptance Checklist

- [ ] npm install && npm run dev works on laptop
- [ ] npm run build passes, no TS/console errors
- [ ] All 13 sections built, no dead buttons
- [ ] Mobile + desktop, portrait + landscape checked
- [ ] Simulated data labelled everywhere, live orders locked
- [ ] No secrets in git diff, API keys never stored
- [ ] Trade log, agent paper trade, backtest, alerts tested
- [ ] README updated, issues #1-#8 updated, final report with commit links + laptop test steps
