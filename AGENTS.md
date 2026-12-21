# AGENTS.md — Trading Platform Prototype

## How to use this agent for any project

When you point the agent at a new repository (e.g., `/Users/snehalpatel/Downloads/trading-platform`), it will automatically:

1. **Detect the project**
   - Locate its root directory.
   - Read `README.md` and `.env.example` for description/tags.
   - Run `gh repo view <owner>/<repo>` to get topics, default branch, remote.
   - Check migration files (`migrations/*.sql`) for table schemas.

2. **Read project memory** — always start each session by reading:
   - `<root>/.project-memory/state.md`
   - `<root>/learnings.md`
   - `<root>/journal/YYYY-MM-DD.md`
   - `<root>/decisions/adr-*.md`

3. **Use codingsystem conventions** (if a `codingsystem/` folder exists):
   - `GOAL.md` → current objective
   - `LOOP.md` → autonomous workflow
   - `SECURITY.md` → pre-commit checklist

4. **Ground every action**: never guess signatures/types/libraries. Verify exact signatures from source before writing calls. Run typecheck/lint/tests after changes.

5. **Task chunking**: break multi-step work into single-responsibility steps; verify each before moving on.

6. **Stateless handoffs**: persist only durable context (.project-memory journal + state); reset scope at phase boundaries.

7. **Validation is truth**: treat compiler/test failures as authoritative signals; fix code, don't rationalize past tooling.

## Pointing at any project

You can tell the agent which project to work on by naming its path. The agent will:
- Detect the repo root,
- Load its own `AGENTS.md`,
- Apply the procedure above,
- Continue without re-explaining basics.

If no project is specified, ask which repository you want to work in.

## Git safety (prevents context-bloat compaction)

- Before any git command, confirm the repo root matches the project: `git -C <project> rev-parse --show-toplevel` must equal `<project>`.
- If the project folder has no `.git`, run git commands only after `git init` or by cloning the real repo into that folder. Never run `git status` from a parent/home directory.
- Never scan outside the project root (`../../`, home dir). Scope all `ls/find/grep/git` to `<project>`.

## Project Memory System

Located at `<root>/.project-memory/`:
- `state.md` — current goal, progress, blockers, next steps
- `learnings.md` — accumulated patterns, gotchas, conventions
- `journal/YYYY-MM-DD.md` — per-session logs
- `decisions/adr-NNN-title.md` — architecture decisions

Create these directories if missing. Update `state.md` at session start and completion.
