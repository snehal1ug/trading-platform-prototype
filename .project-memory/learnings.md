# Learnings — trading-platform-prototype

- Frontend stack is React + TypeScript + Vite (Zustand, TanStack Query, Recharts, Tailwind). Scaffold exists only inside trading-platform-frontend-scaffold.zip — verify on disk before trusting.
- Repo is NOT committed: branch main has 0 commits, no origin remote. Keep git scoped with `git -C <project> ...`.
- `.env.example` exists but has no secrets — never commit API keys/tokens.
- Migrations define tables: agent_settings, trade_logs, broker_settings, test_runs.
- 2026-12-22: earlier state.md and journal falsely reported frontend files built and pushed. Disk shows only zips. Grounding rule: verify claimed files exist before acting — stale state.md causes agent loops/hallucinations.
- 2026-12-22: Scaffold needs `@types/react`/`@types/react-dom`, `tsconfig.json` and `vite.config.ts` to build; added them. `npm run build` passes.
- Expiry Day screen uses plain CSS in `src/index.css` (Tailwind dependency present but not wired).
- Repo still has no `origin` remote; local commits cannot be pushed until one is added.
- 2026-12-22: `origin` added and all frontend commits pushed through `e5d7819`. Plain CSS convention holds; reuse `.card`, `.pill`, `.radar-controls`, `.field`, `.stat-grid`, `DataTable` (mobile cards), `FormulaNote`, `Tabs`, `DataBadge`.
- 2026-12-22: `DataTable` supports `rowClassName`; option chain snapshot uses it for ATM/max-pain highlights.
- 2026-12-22: Backtest engine (`src/lib/backtest.ts`) is deterministic seeded simulation; keep "Model-simulated" badges until real bhavcopy replay replaces it.
- 2026-12-22: Validation suite in `ValidationPage.tsx` mirrors Vitest coverage (12 checks); `npm run validate` runs secret-scan → typecheck → test → build.
- 2026-12-22: `package.json` scripts already reference `server/index.mjs` and `server/migrate.mjs`; those files still need to be implemented for Issue #2.
- 2026-12-22: Issue #2 backend implemented with Node 24 built-in `node:sqlite` (no npm dep). `server/db.mjs` + `server/migrate.mjs`; migrations 0001/0004/0008 added; `server/validation.mjs` pure validators; `server/index.mjs` HTTP API. `npm test` runs vitest + node:test (`server/db.check.mjs`, `server/vault.check.mjs`).
- 2026-12-22: `node:sqlite` is not resolvable inside Vitest's Vite resolver ("Failed to load url sqlite") — keep sqlite-dependent tests in `node --test` files named `*.check.mjs` so Vitest ignores them.
- 2026-12-22: NSE archive fetch works from this machine with browser-like User-Agent + Referer. Pre-2024-07 URLs are `archives.nseindia.com/content/historical/.../cmDDMMMYYYYbhav.csv.zip` / `fo...`; post-2024-07 UDiFF are `nsearchives.nseindia.com/content/cm|fo/BhavCopy_NSE_CM|FO_0_0_0_YYYYMMDD_F_0000.csv.zip`. Verified 2025-01-02 cash (2930 rows) and F&O (33341 rows), 2021-01-04 cash (2074 rows).
- 2026-12-22: `.gitignore` `*secret*` ignored `scripts/secret-scan.mjs`; fixed with `!scripts/secret-scan.mjs` and force-added. Watch gitignore globs when adding new scripts.
- 2026-12-22: Data Vault schema in `migrations/0009_create_data_vault.sql`; `server/vault.mjs` has CSV parsers for old + UDiFF formats, ZIP extractor, importers and `vaultStatus`; CLI `scripts/vault-ingest.mjs`; API `GET /api/vault/status`.
