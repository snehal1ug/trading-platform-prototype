# ADR-001: Frontend rebuild priority

**Title:** Standalone React frontend rebuild (Issue #1)

**Date:** 2026-12-21

**Context:** Roadmap item #1. Repo has migrations and docs but no source code yet. Need to create `src/` folder structure, components, routes, Zustand/React Query stores, and a working Vite+TS app.

**Decision:** Prioritize Sidebar + IndexDropdown + Expiry Day screen first (layout foundation before routing pages). Follow component priority order in `docs/COMPONENTS.md`.

**Rationale:** UI must be functional before any market data or logic. Existing `index.html`, `main.tsx`, `App.tsx` provide a shell; we fill in layout components first.

**Status:** Open
