# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Offline-first, single-user PWA (recipe book, shopping list, meal generator, stats). All data lives in
IndexedDB via Dexie; no server, no account. **The UI is French; the code, comments and commit messages
are English.**

## Commands

```sh
npm run dev                 # Vite dev server
npm run verify              # typecheck → lint → test → build. The gate: never commit with this red.
npm test                    # Vitest, once (unit, repository, service, component, architecture)
npm run test:e2e            # Playwright on a Pixel 7 viewport; builds + previews on :4173 itself
                            # (first time: npx playwright install chromium)
npm run format              # Prettier (no semicolons, single quotes, width 100, trailing commas)
```

Single test file / single test:

```sh
npx vitest run src/domain/services/parse-quick-add.test.ts
npx vitest run src/domain/services/parse-quick-add.test.ts -t "<part of the test name>"
npx playwright test tests/e2e/shopping-flow.spec.ts
```

Vitest runs in the `node` environment by default. Component tests opt into jsdom with a
`// @vitest-environment jsdom` docblock on the first line. Motion animations are globally skipped in
tests (`tests/support/setup-dom.ts`); `fake-indexeddb` is installed globally
(`tests/support/setup-indexeddb.ts`).

## Architecture

Four layers, dependencies pointing inwards only. The driving constraint: **nothing outside
`src/infrastructure/` and `src/composition/` may know Dexie exists**, so a future synced backend is an
infrastructure-only change.

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | May import                      | Holds                                                         |
| ----------------- | ------------------------------- | ------------------------------------------------------------- |
| `domain/`         | `domain/` only, **no packages** | Immutable entities, units, pure services                      |
| `application/`    | `domain/`, **no packages**      | `ports.ts`, services, read models, `reactive.ts`, task queue  |
| `infrastructure/` | all but `ui/`                   | Dexie adapters, clock/ids/random, fetch proxy, image, seeding |
| `ui/`             | `application/`, `domain/`       | React, routes, components, `i18n/fr.ts`, formatting           |
| `composition/`    | everything                      | `container.ts` — the only place adapters are instantiated     |

**`tests/architecture/layer-dependencies.test.ts` enforces this and fails the build.** It also forbids
`Date.now`, `Math.random`, `crypto.`, `window.`, `document.`, `navigator.`, `localStorage`,
`indexedDB`, `fetch(` anywhere in `domain/`, and imports of `infrastructure/` outside
`composition/` and `src/main.tsx`. If it fails, the change is wrong — never weaken the test. ESLint
additionally bans `dexie`/`react*` by package name per layer (path rules are the test's job, not
ESLint's).

Key mechanics that span several files:

- **Injected time, randomness, identity.** `Clock`, `RandomSource`, `IdGenerator` are ports; the domain
  takes `now`/random as arguments. This is what lets the meal generator (`generate-meal-selection.ts`,
  weighted picks + a fixed constraint-relaxation order) and statistics be asserted exactly.
- **Reactivity.** Repositories expose `observe*()` returning a `Subscribable` (the shape Dexie's
  `liveQuery` already has). Services compose them with `combineLatest`/`mapSubscribable` from
  `application/reactive.ts` (hand-rolled, deliberately no RxJS). `ui/hooks/use-subscribable.ts` is the
  only bridge to React. The UI gets services from `AppServices` via React context
  (`ui/container-context.tsx`), never from infrastructure.
- **Domain computes, application presents.** e.g. `aggregateShoppingList` (domain) sums lines;
  ticked state and "added since" live in `application/services/shopping-list-view.ts`. If a screen
  needs it but a business rule doesn't, it isn't domain.
- **Writes are serialised per data group.** Every command is a read-modify-write of a whole aggregate
  and must go through `queue.run([DataLock.X, …], task)` (`application/task-queue.ts`) naming every
  group it touches; `EVERY_LOCK` for restore.
- **Persistence.** Domain entities are stored as-is (no record types, no mappers); keep them plain and
  structured-cloneable — timestamps as `number`, never `Date`/`Map`/`Set`. Every aggregate root carries
  `updatedAt` and `deletedAt` (soft delete); tombstones are purged on start-up by an infrastructure
  function. Schema changes need a new `this.version(n)` with an `.upgrade()` in
  `infrastructure/dexie/database.ts` and a test in `tests/repositories/migration.test.ts`.
- **Backup/restore** goes through `SnapshotStore.replaceAll`, one atomic transaction; snapshots keep
  tombstones.
- **Archived shopping lists are immutable** (`assertMutable`). Statistics count a dish when a list is
  completed, not when it is added.
- **Recipe import** parses JSON-LD only (`parse-recipe-document.ts`), either from pasted HTML or via the
  optional Cloudflare Worker in `worker/` (not deployed by the build). A parsed recipe only pre-fills the
  edit form; it is never saved directly.

## Tests layout

Domain and small application/ui units are tested next to the code (`*.test.ts`). Under `tests/`:
`architecture/`, `repositories/` (Dexie adapters on fake-indexeddb, fresh DB per test via
`tests/support/database.ts`), `services/` (real adapters wired by `tests/services/harness.ts` with
`FixedClock`, `SequentialIdGenerator`, seeded `mulberry32`), `ui/` (component tests), `fixtures/`
(recipe HTML pages), `worker/`, `e2e/`.

## Conventions

- `kebab-case` files; no barrel `index.ts` files.
- No classes in `domain/` or `application/`: services and adapters are factory functions
  (`createXService(deps)`) returning an object of methods. Entities are `readonly` data; state changes
  return new values.
- **Use `enum` rather than string-literal union types** (e.g. `Aisle`, `DataLock`); narrower sub-types
  may be expressed as types over enum members (`MassUnit`). This overrides the older wording in
  SPEC.md §13.
- **No inline/single-line `if`**: always braces with a body, and leave a blank line after the block.
  Keep code airy.
- All user-facing strings go in `src/ui/i18n/fr.ts` (no i18n framework).
- Proportionality (SPEC.md §2.3): don't add an indirection unless it makes the domain purer, tests more
  deterministic, or the persistence swap smaller. No DI framework, no in-memory duplicate repositories,
  no one-file-per-use-case. Prefer fewer files.
- Frictionless entry (SPEC.md §1.1): a recipe's name is the only required field anywhere; unknown
  ingredients are created on the spot with an inferred aisle, without confirmation dialogs.
- Conventional-commit messages in English.

## Reference docs

- `SPEC.md` — the full specification (section numbers like `§5.6` are cited throughout code comments).
- `ARCHITECTURE.md` — the design rationale and an honest list of what is still wrong with it (§4).
- `PROGRESS.md` — build plan and per-pass reports of decisions where the spec left a gap.
- `FEEDBACK.md` — the owner's review feedback (in French) that drove the second pass.
