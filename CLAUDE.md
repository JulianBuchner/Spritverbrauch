# CLAUDE.md

Instructions for Claude Code in this repository.

## Before every task

1. Read `SPEC-v2.md`. It is the binding specification for v2. `SPEC.md` (v1) stays binding
   only where `SPEC-v2.md` says so (calculation rules, formatting, test data, reference
   import) or where v2 is silent.
2. Navigation and back behaviour: `docs/bugs/02-zurueck-navigation.md`, section
   "Soll-Verhalten", stays binding (extended by SPEC-v2 §9.0).
3. If the task contradicts the spec: **ask**, do not decide yourself.
4. If something is missing from the spec: **ask**, do not invent. A plausible assumption that is
   documented nowhere is the most expensive mistake in this project.
5. The design canvas linked in SPEC-v2 shows direction and layout; where it differs from the
   spec, the spec wins.

## The project in one sentence

A self-built fuel log PWA for one private user (Julian) behind his Home-Dashboard hub, with a
small backend that also collects official E-Control fuel prices along his commute.

## What this project is not

It is not a scalable application. The user data set is ~20 KB and grows by ~30 entries a year;
the price data is a few thousand rows a year. Therefore do **not** build:

- repository or DAO interfaces, ORMs, query builders
- pagination, virtualisation, lazy loading of entries
- a caching layer over statistics
- generic plugin or adapter architectures, abstractions with a single implementation
- npm dependencies in `server/` (it runs as plain `node server/index.ts`)

Allowed since v2 (SPEC-v2 decisions E4, E19): SQLite tables for price data with simple numbered
schema migrations (`PRAGMA user_version`), and the client document migration v1 → v2.

If you can choose between "simple and obvious" and "flexible and general", choose simple and
obvious.

## Architecture rules

- `src/domain/` is pure TypeScript. No imports from Vue, Pinia or the rest of `src/`. Calculation
  logic lives there and is testable without a DOM.
- `server/shared/` holds only types and pure functions used by both client and server (it lives
  under `server/` so the existing deploy ships it). The client never imports server code that
  uses Node modules.
- `server/` uses only Node built-ins (`node:http`, `node:sqlite`, `fetch`) and only erasable
  TypeScript (no `enum`, `namespace`, parameter properties); relative imports with `.ts`.
- The Pinia store is a thin shell: it holds the loaded `Database`, calls domain functions and
  persists. No calculation logic in the store.
- Money is **always** integer cents. Fuel prices per unit are integer tenths of a cent
  (`priceMilli`). Never a float for money, not even in an intermediate variable; E-Control's
  float `amount` is converted exactly once at the boundary.
- Trip kilometres, no odometer readings (odometer/km anchors come with Phase 3, not v2). No entry
  depends on another one.
- Missing or non-computable values are `null` and shown as `–`. Never `Infinity`, `NaN` or `0`
  as a substitute.
- Colours only in `src/styles/tokens.css`; no hex values in components (exceptions: PWA
  manifest and the initial `theme-color` meta tag).

## Commands

```
npm run dev        Vite dev server
npm run server     backend (docstore + price API + poller), env: PORT, DB_PATH, POLLER
npm run poll:once  one poller run against DB_PATH (added in Subtask 1)
npm run dev:all    backend + Vite for testing on the M3 (added in Subtask 8)
npm run dev:poll   one poller run against the dev DB (added in Subtask 8)
npm run build      production build
npm run preview    production build locally
npm run lint       ESLint
npm run typecheck  vue-tsc --noEmit
npm run test       Vitest once
npm run test:watch Vitest watch mode
```

## Development on the M3 (home server) — production safety

Development happens on the M3, next to the production deployment of this app.

- Production: systemd user unit `spritverbrauch`, code in `/srv/apps/Spritverbrauch`, data in
  `/srv/data/Spritverbrauch/spritverbrauch.db`, backend on `127.0.0.1:3200`.
- **Never** write to `/srv`, never restart or reconfigure production units, never deploy,
  unless Julian explicitly says so in this session.
- Dev uses its own ports (never 3200) and its own database under `data/` (git-ignored). The
  production DB is only ever **read**, to make a writable dev copy via SQLite online backup
  (`VACUUM INTO`), never `cp` (WAL).
- Dev settings live in `.env.local` (`DEV_*` variables, see SPEC-v2 Subtask 8); Vite reads them
  via `loadEnv`, the backend gets them from `scripts/dev-all.mjs`, it never reads `.env` files.
- The poller is `off` by default; in dev only `npm run poll:once` or `POLLER=on` deliberately.
  Keep at least 10 minutes between two runs (the fixed run times in SPEC-v2 §8.2 do).
- The M3 has no screen: for browser checks use Playwright (headless Chromium) as a
  devDependency.

## Finishing a subtask

`npm run lint && npm run typecheck && npm run test && npm run build` must pass. Only then is the
subtask done.

Report at the end in three points (in German, Julian reads it):

1. What was built (file list)
2. Which assumptions you made that are not in the spec
3. What is left open

Point 2 is the most important one. Do not hide any assumption. Then wait for Julian's OK before
the next subtask, unless he said to go straight through.

## What you must not touch

- `SPEC.md` and `SPEC-v2.md` — only the human changes them
- `docs/reference/` — reference material, read-only (may not exist on this machine)
- `src/domain/__fixtures__/` — real user data, never modify or "correct" it, even if values
  look implausible. The broken entries in it are intentional test subjects.
- Areas outside the current subtask. If you see a bug there: report it, do not fix it on the side.

## Git

- Commit only when Julian asks; never push without being told.
- A `Co-Authored-By` trailer for Claude is fine; never add a `Claude-Session` line.

## Language

Code, file names, comments and commit messages in English. All user-visible texts in German,
collected in `src/strings.ts` (no i18n framework). Error messages from `src/domain/` stay there.

## Tests

`src/domain/`, `server/shared/` and the pure parts of `server/` are tested; v1 expected values come from
`SPEC.md` §12 and the real fixture `src/domain/__fixtures__/backup-reference.json` (after the
v1 → v2 migration they must be identical). E-Control responses are fixtures in
`server/__fixtures__/`; tests never hit the network.

Do **not** write tests that merely mirror your own implementation. Expected values in the specs
are determined independently — if your result differs, the implementation is wrong, not the
expected value. Never adjust an expected value to your result; report the difference instead.

UI is checked in the browser (SPEC-v2 Subtask 7), not with automated UI tests.
