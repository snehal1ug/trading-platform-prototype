# Frontend Structure — `src/`

Standalone React + TypeScript + Vite frontend for the Indian F&O trading platform prototype.

## Directory layout

```
src/
├── pages/                 # Route-level page components
│   ├── Dashboard.tsx
│   ├── OIRadar.tsx
│   ├── ExpiryDay.tsx
│   ├── StraddleStrangle.tsx
│   ├── Greeks.tsx
│   ├── PivotChart.tsx
│   ├── RiskReward.tsx
│   ├── Heatmap.tsx
│   ├── BullsBears.tsx
│   ├── Indices.tsx
│   ├── News.tsx
│   ├── AIAgent.tsx
│   ├── PineScripts.tsx
│   ├── PaperTrading.tsx
│   ├── TradeLogs.tsx
│   ├── Backtest.tsx
│   ├── BrokerConnect.tsx
│   └── Settings.tsx
├── components/            # Shared reusable UI components
│   ├── layout/
│   │   ├── Sidebar.tsx
│   │   ├── Header.tsx
│   │   └── IndexDropdown.tsx
│   ├── market/
│   │   ├── IndexCard.tsx
│   │   └── PriceTicker.tsx
│   ├── fno/
│   │   └── FNOStockList.tsx
│   ├── options/
│   │   ├── OIRadarGrid.tsx
│   │   └── OptionChain.tsx
│   ├── expiry/
│   │   ├── MaxPain.tsx
│   │   └── ExpiryHeatmap.tsx
│   ├── news/
│   │   └── NewsFeed.tsx
│   ├── broker/
│   │   └── BrokerStatus.tsx
│   ├── ai/
│   │   └── AIChat.tsx
│   ├── trading/
│   │   ├── TradeLogTable.tsx
│   │   └── PaperOrderForm.tsx
│   ├── testing/
│   │   └── BacktestPanel.tsx
│   └── system/
│       └── KillSwitch.tsx
├── lib/                   # Pure logic & utilities
│   ├── optionsMath.ts     # maxPain(), pcr(), pivots(), riskReward()
│   ├── api.ts             # Simulated market data / broker API client
│   ├── constants.ts       # Symbols, lot sizes, market hours
│   └── utils.ts           # Formatters, helpers
├── store/                 # Zustand state stores
│   ├── marketStore.ts
│   ├── tradesStore.ts
│   ├── brokerStore.ts
│   └── uiStore.ts
├── data/                  # Seed / simulated data fixtures
│   ├── indices.ts
│   ├── fno218.ts
│   ├── optionChain.ts
│   └── news.ts
├── types/                 # TypeScript type definitions
│   ├── index.ts
│   ├── option.ts
│   ├── trade.ts
│   └── broker.ts
├── hooks/                 # Custom React hooks
│   ├── useMarketData.ts
│   ├── useOptionChain.ts
│   └── useBroker.ts
├── App.tsx                # App shell + routes
├── main.tsx               # Vite entry point
└── index.css              # Global styles + CSS variables
```

## Tech stack

- React 18 + TypeScript
- Vite (dev server + build)
- Zustand (state)
- TanStack Query (server state / caching)
- Recharts (charts: pivots, heatmap, Greeks)
- Lucide-react (icons)
- Tailwind CSS (utility styling)

## Route map

| Path | Page | Issue |
|------|------|-------|
| `/` | Dashboard | #1 |
| `/oi-radar` | OIRadar | #1 |
| `/expiry-day` | ExpiryDay | #1 |
| `/straddle-strangle` | StraddleStrangle | #1 |
| `/greeks` | Greeks | #1 |
| `/pivot-chart` | PivotChart | #1 |
| `/risk-reward` | RiskReward | #1 |
| `/heatmap` | Heatmap | #1 |
| `/bulls-bears` | BullsBears | #1 |
| `/indices` | Indices | #1 |
| `/news` | News | #1 |
| `/ai-agent` | AIAgent | #2 |
| `/pine-scripts` | PineScripts | #1 |
| `/paper-trading` | PaperTrading | #2 |
| `/trade-logs` | TradeLogs | #2 |
| `/backtest` | Backtest | #6 |
| `/broker-connect` | BrokerConnect | #4, #5 |
| `/settings` | Settings | #8 |
