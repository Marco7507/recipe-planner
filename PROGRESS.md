# Build progress

Ordered build plan. **Work strictly top to bottom**, resuming at the first
unchecked step. Read `SPEC.md` in full before starting.

After each step: run `npm run verify`, tick the box here, and commit.
Never commit with `verify` red.

## Foundation

- [x] **0. Toolchain and architecture guard** — Vite 8 / TS 6 / Vitest 5 / ESLint 10
      scaffold, strict tsconfig, layer directories, `npm run verify` script.
      `tests/architecture/layer-dependencies.test.ts` written and **verified
      against deliberately planted violations** (domain importing dexie, ui
      importing infrastructure, `Date.now` in domain — all four assertions fire).
      `src/domain/model/unit.ts` and `src/domain/units/convert.ts` implemented
      with 31 passing tests. Commit `feat: scaffold toolchain and architecture guard`.

## Domain (pure, exhaustively tested — SPEC §5)

- [x] 1. `domain/model/`: `aisle.ts`, `identifiers.ts`, `tag.ts`, `ingredient.ts`,
      `recipe.ts`, `shopping-list.ts`, `cook-log.ts`, `app-settings.ts`.
- [x] 2. `domain/units/normalize.ts` — locale-free normalisation (§8 table, left column).
- [x] 3. `domain/services/infer-aisle.ts` — keyword table, §5.7.
- [x] 4. `domain/services/parse-quick-add.ts` — §5.7 table, vague quantifiers → `null`.
- [x] 5. `domain/services/parse-ingredient-lines.ts` — multiline block, §5.7.
- [x] 6. `domain/services/aggregate-shopping-list.ts` — §5.5, incl. `hasUnspecifiedQuantity`
      and stable line keys.
- [x] 7. `domain/services/random.ts` (`mulberry32`) + `generate-meal-selection.ts` — §5.6,
      including the exact relaxation order.
- [x] 8. `domain/services/parse-recipe-document.ts` + 4 HTML fixtures in `tests/fixtures/` — §5.8.
- [x] 9. `domain/services/find-cookable-recipes.ts` — §5.9.
- [x] 10. `domain/services/compute-statistics.ts` — §5.10, the six outputs.

## Application (SPEC §6)

Read **SPEC §2.3 (Proportionality)** before starting this section. It lists what
this layer deliberately does _not_ build: no in-memory duplicate repositories,
no persistence record types, no mappers, no one-file-per-use-case, no separate
read-model layer. Prefer the version with fewer files.

- [x] 11. `application/ports.ts` — every port interface in one file (§6.1).
      `application/reactive.ts` — `Subscribable` helpers and `combineLatest`, tested.
- [x] 12. `infrastructure/dexie/` — `database.ts` plus one repository per aggregate.
      **Domain entities are stored as-is**: no record types, no mappers (§6.3).
      Timestamps stay `number`; never put a `Date`, `Map` or `Set` in an entity.
- [x] 13. `tests/repositories/` — one reusable suite **factory** per repository
      port, run against the Dexie adapters on `fake-indexeddb` (§11.3). Factory
      shape so a future remote adapter inherits these acceptance criteria; do not
      write a second implementation today.
- [ ] 14. `infrastructure/system.ts` — `SystemClock`, `CryptoIdGenerator`,
      `WebCryptoRandomSource`. Plus `proxy-document-fetcher.ts`,
      `image-compression.ts` (a plain module, not a port) and `seed-database.ts`.
- [x] 15. `application/services/` — the six services of §6.2, each a factory
      taking its ports explicitly. Tested against the Dexie adapters on
      `fake-indexeddb` with `FixedClock`, `SequentialIdGenerator` and a seeded
      `RandomSource`, fresh database per test (§11.4). The `observe*` methods are
      the read models — there is no separate read-model layer.
- [x] 16. `composition/container.ts` — one function returning one object literal,
      plus `container-context.tsx`, wired in `src/main.tsx`.

## Data

- [x] 17. `seed-data/ingredients.json` — ~200 French ingredients (§9), and
      `seed-data/recipes.json` — ~28 recipes meeting the §9 coverage requirement
      (≥2 recipes per `family:*` tag, so the generator's diversity constraint is
      genuinely testable). Plus `infrastructure/seed/seed-database.ts`.

## UI (SPEC §8 — obey §1.1 throughout)

- [x] 18. Shell: Tailwind wiring, bottom tab bar with safe-area insets, routes,
      `ui/i18n/fr.ts`, `ui/format/` (quantity, unit, aisle, tag, date) with tests
      for the §8 rendering table.
- [x] 19. `ui/hooks/use-subscribable.ts` — the only bridge between `Subscribable` and React.
- [x] 20. Liste (§8.1) + generation sheet (§8.2).
- [x] 21. Recettes list, detail, edit / new (§8.3) — name is the only required field.
- [x] 22. Cook mode (§8.4) — wake lock, timers, vibration.
- [x] 23. Stats (§8.5).
- [x] 24. Réglages (§8.6) — aisle order, pantry, catalogue, "Ranger mes ingrédients",
      cookable recipes, list history, JSON export/import, proxy URL.

## Finishing

- [x] 25. PWA: manifest, icons (192/512/maskable), Workbox precache, update banner (§10).
      Verify the app works in airplane mode.
- [x] 26. `worker/` — import proxy source and `wrangler.toml`. **Do not deploy**:
      deployment needs interactive Cloudflare auth. Leave it for the user.
- [x] 27. Playwright: the three flows of §11.5.
- [x] 28. Final `npm run verify && npm run test:e2e`. Write a build report at the
      bottom of this file: what was completed, what was skipped and why.

## Blockers

None. Every step was completed.

---

# Build report

`npm run verify` (typecheck → lint → 510 unit/integration tests → build) and
`npm run test:e2e` (5 Playwright specs on a Pixel 7 viewport) both pass.

## What was built

All 28 steps. The domain is pure and exhaustively tested, the application
services are tested against the Dexie adapters on `fake-indexeddb` with a fixed
clock, sequential ids and a seeded random source, and the four tabs plus cook
mode are wired to real data. The app installs, seeds itself on first launch and
is fully usable in airplane mode — there is an end-to-end test that cuts the
network, reloads, adds an item and reloads again.

## Decisions worth knowing about

These are places where the spec left a gap, or where following it literally
would have broken something it also asks for. Each is implemented and commented
at the point it matters.

1. **`ShoppingList.checkedSnapshots`** — §5.5 asks for a discreet `+200 g` badge
   on a ticked line and §6.2 for `dismissQuantityBadge`, neither of which can
   exist without storing what the line held when it was ticked. The entity in
   §5.2 has nowhere to put that, so it gained one array of plain data.
   Comparing against a snapshot rather than a tick timestamp also catches a
   servings change, not only an added recipe.

2. **The React context lives in `ui/`, not `composition/`** — §6.4 puts
   `container-context.tsx` under `composition/`, but §2.2's matrix forbids `ui/`
   from importing `composition/`, and that matrix is machine-checked. The
   contract `AppServices` now lives in `application/`, the provider and hooks in
   `ui/`, and `composition/` builds a value of that shape. The architecture test
   caught this the moment the first screen was written.

3. **`application/task-queue.ts`** — the end-to-end test for §11.5's third flow
   failed on its first run: typing two items into quick-add in quick succession
   lost one of them. Every command in this layer is a read-modify-write on a
   whole aggregate, so two overlapping commands each read before the other wrote.
   One queue, shared by every writing service (they write to the same
   aggregates), makes each command a critical section. Regression tests fire
   commands concurrently.

4. **Aisle reordering uses arrow buttons, not drag-and-drop** (§8.6). HTML drag
   events do not fire on touch, which is the only device this app targets. A
   44 px arrow works with one thumb, with a screen reader, and on a desktop.

5. **"Jamais cuisinées" and "Pas cuisiné depuis longtemps" ignore the period
   selector** (§5.10, outputs 2 and 3). "Never" and "last" are statements about
   the whole history; slicing them by a three-month window turns them into a
   different statistic that happens to share a name. The four counting outputs
   do respect the period.

6. **A recipe with no stated duration passes a duration filter** (§5.6). An
   unknown duration is not evidence of a long recipe, and §1.1 guarantees plenty
   of recipes will have none — excluding them would make the filter relax
   constantly and punish permissive entry.

7. **Quick-add resolves to the catalogue only on an exact, alias or folded
   match** — never on a partial one. Merging "filet de saumon" into "saumon"
   would be a silent mistake; creating a near-duplicate is what §14.11
   explicitly accepts and what "Ranger mes ingrédients" exists to tidy.

8. **Ports beyond §6.1** — `saveAll` on the repositories (seeding and backup
   restore), `observeAll` on shopping lists (statistics are reactive),
   `PhotoStore.listAll` (backups carry photos), and one `DatabaseMaintenance`
   port for the two whole-database operations that belong to no aggregate:
   purging tombstones on start-up and wiping before a restore.

9. **Service tests live under `tests/`, not beside the code.** §13 puts tests
   next to their subject, but §11.4 requires service tests to run against the
   Dexie adapters, and §2.2 forbids any file under `src/application/` from
   importing infrastructure. The same applies to the recipe-document fixtures,
   which need `node:fs`.

10. **Seed data is slightly larger than asked**: 269 ingredients (§9 says about 200) and 29 recipes (about 28), because the §9 coverage requirement — at
    least two recipes per `family:*` tag across nine families — sets the floor.
    A test asserts the coverage, since that coverage is what makes the
    generator's diversity constraint genuinely testable.

## Deliberately not built

- **The Worker is written but not deployed** (§7, step 26). `wrangler deploy`
  needs an interactive Cloudflare login. `worker/README.md` has the two commands.
  Nothing is blocked meanwhile: "Coller une recette" runs the same parser on
  pasted HTML, offline. Its SSRF guard is unit-tested regardless.
- **No second, in-memory repository implementation** (§2.3). The suites in
  `tests/repositories/` are factories, so a future adapter inherits them.
- **No component-level React tests.** The UI is covered by the Playwright flows
  against the real build; the logic worth asserting lives in the domain and in
  `ui/format/`, both of which are unit-tested.

## Left for the user

- Deploy the Worker if URL import is wanted, then paste its URL into
  **Réglages → Proxy d'import**.
- Deploy the static build (`dist/`) anywhere; no server is required.

---

# Second pass — review feedback

Everything in `feedback.md` was addressed. `npm run verify` (513 tests) and
`npm run test:e2e` (5 flows) pass.

## Interface

Rebuilt on a warm OKLCH token palette — cream and ink in light, deep warm brown
in dark, each mode chosen rather than derived — with Fraunces for headings and
Inter for everything else, both self-hosted so the typography survives airplane
mode. Every emoji was replaced by a real icon. One `Button` and one `IconButton`
now decide what an action looks like, which is what put hover, focus rings, 44 px
targets and press feedback everywhere at once.

Motion carries the movement the first build had none of: the tab pill slides
between tabs, sheets spring up over a fading backdrop, the dishes section
expands and collapses, cook mode swipes between steps, statistics bars grow, and
a ticked line travels to the bottom of its aisle instead of teleporting there.

## Behaviour

- **Autocomplete** in quick-add, ranked prefix-first, keyboard-navigable,
  computed against the catalogue the screen already has.
- **Generation was not broken — the screen was.** The sheet opened on its empty
  state, which read as "no dish matches", with the real action buried in the
  footer under the same label as the button that had just been pressed. It now
  draws as soon as it opens, and the empty message only appears after a draw
  that genuinely found nothing.
- **Tapping a line ticks it.** The provenance sheet is gone; the recipes that
  put an item on the list are written under it instead.
- **A delete button on every line**, and on every dish.
- **A back arrow** on every screen you reach from somewhere else.
- **Add to the list in one tap** from a recipe card.
- **Statistics count once the shopping is done**, not when a dish is added — a
  dish you may still remove has not been chosen yet.

## Code

- Every string-literal union is an enum. Sub-types like `MassUnit` survive as
  types over the enum's own members, so a function taking a mass still refuses
  a teaspoon.
- 194 single-statement `if`s gained a body and a blank line after them.
- Eight empty directories removed.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) documents the structure and, at greater
  length, where it is wrong.

## Libraries added

| Library                                | Why                                                        |
| -------------------------------------- | ---------------------------------------------------------- |
| [lucide-react](https://lucide.dev)     | Real SVG icons, tree-shaken                                |
| [Motion](https://motion.dev)           | Layout and presence animations React cannot express in CSS |
| [clsx](https://github.com/lukeed/clsx) | Conditional class names in the two button primitives       |
| [Fontsource](https://fontsource.org)   | Inter and Fraunces as self-hosted variable fonts           |

All four are UI-only. The architecture test still holds: `domain/` and
`application/` import no package at all.

---

# Third pass — architecture refactor

The criticism list in [`ARCHITECTURE.md`](ARCHITECTURE.md) was turned into the
work plan. `npm run verify` (582 tests) and `npm run test:e2e` (5 flows) pass.

## Model and layering

- `checkedKeys` and `checkedSnapshots` merged into one `checkedLines` array —
  two parallel arrays could disagree — with a Dexie v2 upgrade tested against a
  real v1 database.
- Ticks whose line no longer exists are dropped when the change that removed it
  is written.
- `AggregatedLine` lost `isChecked` and `addedQuantities`: the domain
  aggregates, `shopping-list-view.ts` presents, and the quantity delta became
  `quantitiesAddedSince` in `units/convert`.
- `assertMutable` makes archiving terminal instead of merely unreachable.

## Ports

- `DatabaseMaintenance` is gone. Backup and restore speak through
  `SnapshotStore`, whose `replaceAll` is one transaction — a restore that fails
  halfway no longer leaves neither the old data nor the new — and whose reads
  keep tombstones, so a deletion is not resurrected on the next device.
- Purging tombstones is an infrastructure function, not a port.
- Two ports and three port methods removed.

## Concurrency

One global write lock became locks per group of data, taken atomically when a
command needs several. Saving a recipe no longer waits behind a tick.

## Tests

- The repository suite factories were an indirection around a single call; each
  adapter now has a plain test file, with fixtures and helpers in
  `tests/support/`.
- 53 component tests, the gap the last report called the biggest one. They
  found a real defect: a sheet's backdrop and its close button were both
  announced "Fermer".

## Shape

Seven settings screens left their shared 598-line file; the Liste screen and the
edit screen gave up their sub-components; `subscribableOf`, which nothing but
its own test called, was deleted.

§4 of `ARCHITECTURE.md` lists what was deliberately left alone, and why.
