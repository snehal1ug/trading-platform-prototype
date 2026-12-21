# Learnings — trading-platform-prototype

- Frontend stack is React + TypeScript + Vite (Zustand, TanStack Query, Recharts, Tailwind). Scaffold exists only inside trading-platform-frontend-scaffold.zip — verify on disk before trusting.
- Repo is NOT committed: branch main has 0 commits, no origin remote. Keep git scoped with `git -C <project> ...`.
- `.env.example` exists but has no secrets — never commit API keys/tokens.
- Migrations define tables: agent_settings, trade_logs, broker_settings, test_runs.
- 2026-12-22: earlier state.md and journal falsely reported frontend files built and pushed. Disk shows only zips. Grounding rule: verify claimed files exist before acting — stale state.md causes agent loops/hallucinations.
- 2026-12-22: Scaffold needs `@types/react`/`@types/react-dom`, `tsconfig.json` and `vite.config.ts` to build; added them. `npm run build` passes.
- Expiry Day screen uses plain CSS in `src/index.css` (Tailwind dependency present but not wired).
- Repo still has no `origin` remote; local commits cannot be pushed until one is added.
