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
5. The interface follows the shared design of Julian's apps since 2026-12-29: rules in
   `~/dev/App-Design/DESIGN.md`, use the skill `app-design` before any UI change. The spec says what a
   page shows and how it is calculated, `DESIGN.md` how it looks. The design canvas linked in SPEC-v2
   is history.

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
- The Pinia store `src/stores/app.ts` is a thin shell: it holds the loaded `Database`, calls domain
  functions and persists. No calculation logic in the store.
- **Shared files stay as they are.** `app-design.json` names the parts from `App-Design` (`src/frames/`,
  `src/components/ui/`, `charts/`, `filter/`, `shell/`, `src/lib/accent.ts` …) and the exceptions. A
  change starts in `App-Design`; `skill/scripts/sync.ts` there compares and updates. Own to this app:
  `src/domain/`, `src/data/`, `src/navigation/`, `src/views/`, `src/components/{entry,prices,cars,stats}/`,
  `src/lib/format.ts`, `src/stores/{app,prices}.ts`.
- **Navigation:** plain links. `src/navigation/appHistory.ts` replaces `router.push` and keeps the
  history as the rules in `rules.ts` want it. Never call `router.go` or `router.back` in a page; after
  saving the form uses `leaveForm`.
- `src/data/storageSpace.ts` names the browser storage by the path of the app. `/Spritverbrauch/` must
  stay `spritverbrauch`, and the dev tile must never share it: both run on the origin of the hub.
- `server/` imports nothing outside of `server/` except types: the deploy ships only that folder.
- Money is **always** integer cents. Fuel prices per unit are integer tenths of a cent
  (`priceMilli`). Never a float for money, not even in an intermediate variable; E-Control's
  float `amount` is converted exactly once at the boundary.
- Trip kilometres, no odometer readings (odometer/km anchors come with Phase 3, not v2). No entry
  depends on another one.
- Missing or non-computable values are `null` and shown as `–`. Never `Infinity`, `NaN` or `0`
  as a substitute.
- No colour values in components (exceptions: PWA manifest and the initial `theme-color` meta tag).

## Commands

```
npm run dev        API on 5200 and Vite on 5201 (settings in .env, see .env.example)
npm run dev:server only the API with the dev data, also behind the hub's dev tile
npm run dev:poll   one poller run against the dev DB
npm run server     backend as in production, env: HOST, PORT, DB_PATH, POLLER
npm run build      production build with service worker (scripts/build.config.ts)
npm run preview    the built app on 5201, needs dev:server
npm run favicon    public/favicon.svg after a change of the mark or the accent
npm run icons      pictures of the installed app, needs Chromium
npm run lint | typecheck | test | test:watch | format
scripts/build-hub-dev.sh       builds the hub tile "Spritverbrauch (Dev)"
scripts/dev-db-from-backup.sh  dev DB from last night's backup (stop the API first)
```

## Development on the M3 (home server) — production safety

Development happens on the M3, next to the production deployment of this app.

- Production: systemd user unit `spritverbrauch`, code in `/srv/apps/Spritverbrauch`, data in
  `/srv/data/Spritverbrauch/spritverbrauch.db`, backend on `127.0.0.1:3200`.
- **Never** write to `/srv`, never restart or reconfigure production units, never deploy,
  unless Julian explicitly says so in this session.
- Dev uses its own ports (never 3200) and its own database in `~/dev-data/Spritverbrauch`. Fresh data
  come from the nightly backup (`scripts/dev-db-from-backup.sh`), never from the production DB itself.
- Dev settings live in `.env` (git-ignored). `scripts/dev-server.ts` refuses production ports and
  paths below `/srv` and keeps the poller off; `server/` itself never reads `.env` files.
- In dev only `npm run dev:poll` asks E-Control, never a load test or a loop.
  Keep at least 10 minutes between two runs (the fixed run times in SPEC-v2 §8.2 do).
- The M3 has no screen: for browser checks use Playwright (headless Chromium). It stays a
  devDependency, the checks of the other apps use this copy too. Check the built app as well
  (`npm run build`, `npm run preview`): a fault in the chunks shows only there.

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

- `SPEC.md` and `SPEC-v2.md` — only with Julian's OK for that change
- `docs/reference/` — reference material, read-only (may not exist on this machine)
- `src/domain/__fixtures__/` and `test/fixtures/` — real data, never modify or "correct" it, even if values
  look implausible. The broken entries in it are intentional test subjects.
- Areas outside the current subtask. If you see a bug there: report it, do not fix it on the side.

## Git

- Commit only when Julian asks; never push without being told.
- A `Co-Authored-By` trailer for Claude is fine; never add a `Claude-Session` line.

## Language

Code, file names, comments and commit messages in English. All user-visible texts in German and
English in `src/i18n/de.ts` and `en.ts` with the same keys (no i18n framework). `src/domain/` has no
texts: errors are codes (`ImportError`), formats take the language as a parameter, German as in
Austria ("Jänner") is the standard.

## Tests

`src/domain/`, `server/shared/` and the pure parts of `server/` are tested; v1 expected values come from
`SPEC.md` §12 and the real fixture `src/domain/__fixtures__/backup-reference.json` (after the
v1 → v2 migration they must be identical). Tests of the server are in `test/`, so the deploy does not
ship them; E-Control responses are fixtures in `test/fixtures/`. Tests never hit the network.

Do **not** write tests that merely mirror your own implementation. Expected values in the specs
are determined independently — if your result differs, the implementation is wrong, not the
expected value. Never adjust an expected value to your result; report the difference instead.

UI is checked in the browser, not with automated UI tests.
