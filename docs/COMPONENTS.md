# Component Priority Order

Build order for Issue #1 (Standalone React frontend rebuild). Priority 1 = first real components.

## Priority 1 — App shell + IndexDropdown + Expiry Day

1. `src/components/layout/Sidebar.tsx` — persistent nav, route links, broker status pill
2. `src/components/layout/Header.tsx` — app title, market status, user/ai toggle
3. `src/components/layout/IndexDropdown.tsx` — NIFTY / BANKNIFTY / FINNIFTY / MIDCPNIFTY / stock selector (218 F&O stocks)
4. `src/pages/ExpiryDay.tsx` — expiry day container: Max Pain + Straddle/Strangle pressure
5. `src/components/expiry/MaxPain.tsx` — max pain strike auto-correct, PCR, pivot chart
6. `src/components/expiry/ExpiryHeatmap.tsx` — buyer/seller pressure heatmap
7. `src/pages/Dashboard.tsx` — index cards, quick links to OI radar / expiry / backtest

## Priority 2 — Options OI Radar + Greeks

8. `src/pages/OIRadar.tsx` — OI radar grid, buyer vs seller
9. `src/components/options/OIRadarGrid.tsx` — strike × expiry grid with OI, delta OI
10. `src/components/options/OptionChain.tsx` — option chain snapshot
11. `src/pages/Greeks.tsx` — Greeks watcher (delta, gamma, theta, vega)

## Priority 3 — Charts & Risk

12. `src/pages/PivotChart.tsx` — pivot points (daily/weekly/monthly)
13. `src/pages/RiskReward.tsx` — risk:reward buyer/seller calculator
14. `src/pages/Heatmap.tsx` — sector/stock heatmap
15. `src/pages/BullsBears.tsx` — bulls vs bears sentiment gauge

## Priority 4 — Indices, News, AI, Pine, Paper, Logs

16. `src/pages/Indices.tsx` — Indian + global indices
17. `src/pages/News.tsx` — global/India impact news feed
18. `src/pages/AIAgent.tsx` — AI agent chat (provider selector: Gemini/OpenRouter/DeepSeek)
19. `src/pages/PineScripts.tsx` — Pine Script library
20. `src/pages/PaperTrading.tsx` — paper trading panel
21. `src/pages/TradeLogs.tsx` — trade log table (AI/Manual source)
22. `src/pages/Backtest.tsx` — 5-year testing build panel

## Priority 5 — Broker + System

23. `src/pages/BrokerConnect.tsx` — broker connect (Zerodha default, read-only)
24. `src/pages/Settings.tsx` — settings, kill switch, audit log
25. `src/components/system/KillSwitch.tsx` — kill switch toggle

## Component shared libs

- `src/lib/optionsMath.ts` — maxPain(), pcr(), pivots(), riskReward() — pure, testable
- `src/store/marketStore.ts` — market data state (Zustand)
- `src/store/tradesStore.ts` — trade log state
- `src/data/fno218.ts` — 218 F&O stock symbols + lots
