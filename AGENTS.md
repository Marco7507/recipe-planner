# AGENTS.md

Everything an AI coding agent — or a new contributor — needs to work on this
repository. It is the single source: `CLAUDE.md` and `GEMINI.md` only import it,
and Codex, Cursor, Copilot and most other agents read this file directly. Keep
it up to date in the same change as the code it describes.

## The project

**Popote** — an installable, offline-first PWA: a recipe book, a
shopping list built from recipes and free text, a random menu generator, and
statistics on what you actually cook. Single user, no account, no server:
everything lives in IndexedDB on the device.

- **The UI is French; everything else is English** — identifiers, comments,
  tests, commit messages, docs. Every user-facing string lives in
  `src/ui/i18n/fr.ts` (no i18n framework).
- **Mobile first.** It is used on a phone, installed as a PWA, often one-handed
  in a shop. Check changes at a phone width (375 px), in light and dark mode.

## Commands

```sh
npm install
npm run dev                 # Vite dev server
npm run verify              # typecheck → lint → test → build. Must be green before any commit.
npm test                    # Vitest once: unit, repository, service, component, architecture, design
npm run test:e2e            # Playwright, Pixel 7 viewport; builds and serves on :4173 itself
                            # first time on a machine: npx playwright install chromium
npm run format              # Prettier: no semicolons, single quotes, width 100, trailing commas
node scripts/render-icons.mjs   # regenerate the app icons and favicon from their drawing
```

One file or one test:

```sh
npx vitest run src/domain/services/parse-quick-add.test.ts
npx vitest run src/domain/services/parse-quick-add.test.ts -t "<part of the test name>"
npx playwright test tests/e2e/shopping-flow.spec.ts
```

Vitest runs in `node` by default; a component test opts into a DOM with
`// @vitest-environment jsdom` on its first line. Motion animations are skipped
in tests (`tests/support/setup-dom.ts`) and `fake-indexeddb` is installed
globally (`tests/support/setup-indexeddb.ts`). Elements leaving an
`AnimatePresence` can linger a tick: wait with `waitFor`, don't assert at once.

## How to work here

- Run `npm run verify` before every commit, and `npm run test:e2e` when a change
  touches flows, routing, the service worker or the build.
- When a change is visible, look at it in the running app (`npm run dev`) at
  phone width before calling it done — tests do not see layout or animation.
- Fix the cause, not the symptom, and add a regression test that fails without
  the fix.
- Commits: English, Conventional Commits (`fix(list): …`, `feat(recipes): …`),
  a body that says what was wrong for the user and why. Commit and push only
  when asked; the owner works on `main`.
- Libraries are allowed when they earn their place; say which and why (with a
  link) when you add one.
- Update the docs in the same change: this file for rules and commands,
  `SPEC.md` for behaviour (sections are cited from code comments), `README.md`
  for what a user sees, `ARCHITECTURE.md` for structure and its known flaws.

## Before handing back a change

- Start from the existing UI primitives (`Button`, `ButtonLink`, `IconButton`,
  `Field`, `TextInput`, `SelectInput`, `Sheet`, `Chip`). Use links for navigation
  and buttons for actions; never put one inside the other. Keep native controls
  when they cover the interaction. Extract shared styling where it repeats,
  not a new wrapper for every one-off layout.
- For writes across tables use one adapter transaction; a task queue only
  serializes commands. Test an injected write failure and check that all affected
  data is unchanged. For imported data, validate at preview and restore before
  replacing the database, and keep a test for older valid exports.
- Prove each fix with a regression test. Run `npm run verify` and the affected
  Playwright flows; check full mobile flows and 375 px light/dark when affecting
  the UI. The GitHub CI workflow runs the full suites on pushes to `main`
  and pull requests. A deployment alone is not proof that tests ran.
- In the handoff, state what changed, what was verified (commands and failures
  or limits), and whether code is local, pushed, or deployed. If published,
  verify the remote commit and deployment; never infer one from the other.

## Code style (the owner's explicit preferences)

- **`enum`, not unions of string literals**, for any closed set of values
  (`Aisle`, `Unit`, `Tag`, `DataLock`…), with `'kebab-case'` string values. A
  narrower sub-type can be a type over enum members (`MassUnit`).
- **No single-line `if`**: always braces, and a blank line after the block.
  Keep code airy; no inline conditionals crammed into one line.
- `kebab-case` file names; no barrel `index.ts` files.
- No classes in `domain/` or `application/`: services and adapters are factory
  functions (`createXService(deps)`) returning an object of methods. Entities are
  `readonly` plain data; a change returns a new value.
- TypeScript is strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`):
  optional properties are spread in (`...(x === undefined ? {} : { x })`), not
  set to `undefined`.
- Comments explain _why_ — the constraint, the bug a line prevents — not what
  the next line does.

## Architecture

Four layers, dependencies pointing inwards only. The driving constraint:
**nothing outside `src/infrastructure/` and `src/composition/` knows Dexie
exists**, so a future synced backend is an infrastructure-only change.

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | May import                      | Holds                                                         |
| ----------------- | ------------------------------- | ------------------------------------------------------------- |
| `domain/`         | `domain/` only, **no packages** | Immutable entities, units, pure services (parsers, generator) |
| `application/`    | `domain/`, **no packages**      | `ports.ts`, services, read models, `reactive.ts`, task queue  |
| `infrastructure/` | all but `ui/`                   | Dexie adapters, clock/ids/random, image, seeding              |
| `ui/`             | `application/`, `domain/`       | React, routes, components, `i18n/fr.ts`, formatting           |
| `composition/`    | everything                      | `container.ts` — the only place adapters are instantiated     |

**`tests/architecture/layer-dependencies.test.ts` enforces this and fails the
build.** It also forbids `Date.now`, `Math.random`, `crypto.`, `window.`,
`document.`, `navigator.`, `localStorage`, `indexedDB` and `fetch(` anywhere in
`domain/`, and imports of `infrastructure/` outside `composition/` and
`src/main.tsx`. If it fails, the change is wrong — never weaken the test. ESLint
additionally bans `dexie`/`react*` by package name per layer.

Mechanisms that span several files:

- **Injected time, randomness and identity.** `Clock`, `RandomSource`,
  `IdGenerator` are ports; the domain takes `now` and a random source as
  arguments. That is what lets the menu generator (weighted picks, a fixed
  constraint-relaxation order) and the statistics be asserted exactly.
- **Reactivity.** Repositories expose `observe*()` returning a `Subscribable`
  (the shape Dexie's `liveQuery` already has). Services combine them with
  `combineLatest` / `mapSubscribable` from `application/reactive.ts`
  (hand-rolled on purpose, no RxJS). `ui/hooks/use-subscribable.ts` is the only
  bridge to React, and retries a query whose first read failed. The UI gets the
  services from `AppServices` through React context (`ui/container-context.tsx`).
- **Domain computes, application presents.** `aggregateShoppingList` sums lines;
  ticks and "added since ticked" live in `application/services/shopping-list-view.ts`.
- **Writes are serialised per group of data.** Every command is a
  read-modify-write of a whole aggregate and runs inside
  `queue.run([DataLock.X, …], task)` (`application/task-queue.ts`), naming every
  group it touches (`EVERY_LOCK` for a restore or seeding). Reads a command
  depends on happen inside the same critical section.
- **Persistence.** Entities are stored as they are (no record types, no mappers)
  and must stay structured-cloneable: timestamps as `number`, never
  `Date`/`Map`/`Set`. Every aggregate root has `updatedAt` and `deletedAt` (soft
  delete); tombstones older than 90 days are purged on start-up. A schema change
  needs a new `this.version(n)` with an `.upgrade()` in
  `infrastructure/dexie/database.ts` and a test in
  `tests/repositories/migration.test.ts` — and `backup-service.ts` must upgrade
  the same shape in an older export.
- **App shell.** The shell in `ui/app.tsx` renders the four tabs once, side by
  side, in `ui/components/tab-pager.tsx`, and the bar under them; the screens
  opened from a tab come through the outlet, over the hidden pager. A swipe is
  native scrolling with snap points, not script. Consequences to keep in mind:
  - **All four tabs stay mounted**, so nothing in a tab may rely on being
    mounted when it is opened, and each scrolls in its own box, not the window.
    The ones not in front are `inert`.
  - The address is the source of truth: a settled swipe navigates, a navigation
    scrolls. A tab that keeps state in the URL checks `useIsTabActive()` first —
    otherwise it reads its neighbour's.
  - `position: fixed` inside a tab is fixed to that tab and slides with it; a
    fixed strip wider than its buttons needs `pointer-events-none`, or it blocks
    scrolling. What must cover the whole screen is portalled to the body.
  - A focused field makes the browser snap back to its page: the pager blurs it
    when a swipe starts.
  - Screens render `Screen` from `ui/components/layout.tsx`, which measures its
    sticky header into `--header-height`.
- **Animations across screens.** A recipe's photo travels between its card and its
  page as a copy laid over the screen (`ui/photo-flight.ts`), because both exist
  at once and the recipe loads after the page changes; no `layoutId` between
  tabs and screens. What a screen makes the Liste tab do (count a dish, jump)
  goes through `useListTab()`.
- **Bottom sheets** (`ui/components/sheet.tsx`) are portalled to the body. They
  push a history entry so the Android back gesture closes the top one, and keep a stack so only the
  innermost answers Escape and the page scroll unlocks when the last closes.
  A command that leaves the page from inside a sheet closes it first with
  `closeSheetBeforeLeaving`, or the late history "back" undoes the navigation.
  Only the top of a sheet drags it down: its content scrolls.
- **Failures are never silent.** A rejected command anywhere shows an error
  toast (`ToastProvider` listens for `unhandledrejection`); screens that can
  explain a failure catch it themselves.
- **PWA updates.** `vite.config.ts` uses `registerType: 'prompt'` with
  `skipWaiting`/`clientsClaim`: a new service worker takes over at once, and
  `ui/components/update-banner.tsx` offers « Recharger » — the page never reloads
  by itself. The app checks for an update on returning to the foreground and
  hourly. Don't switch back to `autoUpdate` (it reloads mid-edit) nor drop
  `skipWaiting` (phones then stay on an old build).

## Domain rules worth knowing

- **Frictionless entry** (SPEC §1.1): a recipe needs only a name. Typing an
  unknown ingredient creates it on the spot with an
  inferred aisle (`isAisleInferred: true`); « Ranger mes ingrédients » offers
  the tidy-up later, never as a blocking dialog. « Passer » skips an ingredient
  for that opening of the sheet. Aisle names and order live in app settings.
  Keep the fallback aisle available and check the live catalogue before
  deleting any other aisle.
- Quick-add resolves to the catalogue only on an exact, alias or folded match —
  never a partial one ("filet de saumon" is not "saumon"). Near-duplicates are
  accepted and fixed with aliases.
- **Shopping list:** deleting a line removes that line only — its free items go,
  and the dishes that needed it stay with the ingredient recorded in
  `RecipeEntry.excludedIngredientIds`. The delete toast can undo it
  (`restoreLine`). Typing an item that is already ticked unticks it. Dishes
  already on the list are never offered by the generator.
- **Correcting the catalogue** from the tidy-up: `mergeIngredient` repoints every
  recipe and list from one ingredient to another, `discardIngredient` also takes
  it off the active list. Both write through `IngredientRepository.correct`, one
  transaction. A merge is the one write that reaches archived lists: it changes
  which entry they point at, never what was bought.
- **Archived lists are immutable** (`assertMutable`). Statistics count only
  completed lists, on the day they were completed; pantry staples a recipe merely
  mentions are not "bought". "Jamais cuisinées" / "Pas cuisiné depuis" ignore
  the period selector on purpose.
- Duration filters differ on purpose: the **generator** keeps recipes with no
  duration (unknown is not long); the **Recettes** time chips leave them out
  (unknown is not quick).
- Recipe filters (`ui/components/recipe-filters.tsx`): search, sort, tags and
  max time live in the URL query (`/recipes?q=…&tags=…&max=…`), replaced rather
  than pushed, so Back from a recipe restores them, and with `flushSync`, so fast
  typing on a slow phone never starts from stale filters. On a phone nothing scrolls
  sideways: a few quick filters (or the active ones, removable) under the
  search, everything else grouped in the « Filtres » panel.
- **External services sit behind a port** (the owner's rule): swapping one
  never touches the app's code, every failure is a returned value, never a
  throw, and the app keeps working offline with only that feature degraded.
- **Imports never write without review.** One page (its HTML, pasted; JSON-LD
  only) pre-fills the edit form.
  Several recipes from plain text (`domain/services/parse-recipe-text.ts`:
  `# Name` per recipe, an optional `4 personnes · 1 h 20` line, ingredients, then
  steps) are listed with a checkbox each — names already in the book unticked —
  and saved together with `recipeBook.saveMany`.

## Design system

- Tokens are CSS variables in `src/ui/styles.css` (`@theme`, redefined for dark
  mode): an **emerald** accent and neutrals carrying a trace of the same hue.
  Use the token utilities (`bg-accent`, `text-ink-muted`…), never raw colours.
- **Contrast is tested:** `tests/design/contrast.test.ts` reads the tokens and
  requires WCAG AA — 4.5:1 for every text pairing, 3:1 for borders and icons —
  in both modes. Add a pairing there when the UI introduces one.
- Element defaults sit in `@layer base`, beneath the utilities; an unlayered
  rule would override `text-*` classes on buttons.
- Icons: `lucide-react`. Animations: Motion (`motion/react`). Fonts: Inter and
  Fraunces, self-hosted (the app must look right offline). Tap targets ≥ 44 px.
- The app icon is drawn in `scripts/render-icons.mjs`; edit the drawing and
  rerun it rather than editing the PNGs.

## Tests layout

Domain and small units are tested next to the code (`*.test.ts`). Under
`tests/`: `architecture/`, `design/` (contrast), `repositories/` (Dexie adapters
on fake-indexeddb, fresh database per test via `tests/support/database.ts`),
`services/` (real adapters wired by `tests/services/harness.ts` with
`FixedClock`, `SequentialIdGenerator`, seeded `mulberry32` — service tests live
here because `src/application/` may not import infrastructure), `ui/` (component
tests; `renderInApp` in `tests/support/ui.tsx` stubs services), `fixtures/`
(recipe HTML pages), `e2e/`.

**End-to-end tests cover the main journeys only** (listed in SPEC §11.5); put
variants and edge cases in the faster suites. They find elements with
`getByTestId(TestId.X)`: the ids live in the `TestId` enum of
`src/ui/test-ids.ts`, imported by both the components and the specs. Repeated
elements share one id and are narrowed down by their text. The other tabs are
mounted too: use `openTab`, `screenTitle` and `onScreen` from
`tests/e2e/support.ts` for what several tabs have. `Chip`, `Tagline` and
`StatCard` take a `testId` prop; the other primitives pass `data-testid` through.
Component tests keep using roles and labels, which is what checks accessibility.

## Deployment and data

- `npm run build` produces a static `dist/`; host it anywhere. No server, no
  environment variables.
- The user's data exists only in IndexedDB on their device. The JSON backup in
  Réglages is the only safety net — never break restoring an older export.

## Other documents

- `SPEC.md` — product and technical specification; code comments cite it by
  section (`§8.6`). Kept in step with the app; this file and the code win if
  they ever disagree.
- `ARCHITECTURE.md` — why the code is shaped this way, and what is still wrong
  with it.
- `README.md` — what the app does, for a person.
