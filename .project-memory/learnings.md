# Learnings — trading-platform-prototype

- Frontend is a standalone React + TypeScript + Vite app (Zustand state, TanStack Query, Recharts, Lucide icons, Tailwind CSS). Build works (`npm run build`).
- Migrations define tables: `agent_settings`, `trade_logs`, `broker_settings`, `test_runs`.
- `.env.example` exists but not yet filled with secrets — never commit API keys/tokens.
- Issues #1–8 are all OPEN; start with #1 (frontend structure).
- Backend/database not yet built; roadmap includes NSE bhavcopy Data Vault, Upstox/Dhan connectors.
- Compaction warnings were caused by too many tool calls without proper project memory; creating `.project-memory/` resolves context churn.
