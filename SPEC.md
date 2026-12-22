# Popote — Technical Specification

> The product and technical specification the app was built from. Code
> comments cite it by section (`§1.1`, `§8.6`…). It has been kept in step with
> what the app does; where it and the code ever disagree, `AGENTS.md` and the
> code win. Default decisions for open points are in §14.

**Version** 2.0 — 7 September 2026
**Target** Mobile-first installable PWA, single user, fully offline
**Codebase language** English — identifiers, filenames, comments, tests, commits
**UI language** French only, all strings centralised in `src/ui/i18n/fr.ts`

---

## 1. Goal

An installable PWA to:

1. keep a recipe book with structured ingredients;
2. build a shopping list from recipes **and** from free-text products;
3. randomly generate a selection of dishes;
4. show statistics about the most frequently selected dishes.

### Non-goals (v1) — do not implement

- No authentication, no data backend, no multi-user, no realtime.
- No weekly calendar, no per-day or per-meal slots. Meal selection is a **flat list**.
- No price or budget tracking.
- No barcode scanning, no push notifications.
- No runtime i18n machinery — French strings live in one module, that is all.

### 1.1 Guiding principle — frictionless entry

**The app must never ask for more than the user actually knows.** Every entry
path is permissive; precision is optional and always correctable later.

- **The only required field when saving a recipe is its name.** Servings, duration,
  tags, steps and even ingredients are optional. A recipe with just a name is valid.
- **Quantities are optional per line.** `tomates` is a complete ingredient line.
  Quantity and unit are both nullable, and a line without a quantity still puts
  the ingredient on the shopping list.
- **Ingredients are never created through a form.** Typing an unknown ingredient
  creates it immediately with inferred defaults — aisle guessed by `inferAisle`,
  unit taken from the input or `piece` — with no dialog and no interruption. The
  catalogue is a by-product of use, never a prerequisite for it.
- **No modal ever blocks a save.** Anything ambiguous gets a sensible default and
  resurfaces later as an optional tidy-up task, cf. §8.6.
- **Bulk text beats structured forms.** Ingredients and steps are entered as free
  multiline text, one item per line, parsed on the fly. A structured view exists
  for fine editing but is never mandatory.

Where any rule elsewhere in this document appears to conflict with this section,
**this section wins.**

---

## 2. Architecture

The driving constraint: **nothing outside `src/infrastructure/` and
`src/composition/` may know that Dexie exists.** Replacing local persistence
with an authenticated, synced backend must be an infrastructure-only change.

Four layers, dependencies pointing inwards only:

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | May import from                  | Contains                                                       |
| ----------------- | -------------------------------- | -------------------------------------------------------------- |
| `domain/`         | `domain/` only                   | Entities, value objects, pure business logic                   |
| `application/`    | `application/`, `domain/`        | Port interfaces, use cases, read models                        |
| `infrastructure/` | all but `ui/`                    | Port implementations (Dexie, canvas, fetch, clock)             |
| `ui/`             | `ui/`, `application/`, `domain/` | React components, hooks, French strings                        |
| `composition/`    | everything                       | The composition root. **Only place wiring concrete adapters.** |

### 2.1 Hard rules

1. `domain/` imports **nothing** — no `dexie`, no `react`, no `Date.now()`, no
   `Math.random()`, no `crypto`, no `window`. Every input arrives as an argument.
2. `application/` depends only on port **interfaces**, never on an implementation.
3. `ui/` never imports `infrastructure/`. It obtains everything from the
   container via React context.
4. Time, randomness and identity are **injected ports** (`Clock`, `RandomSource`,
   `IdGenerator`). This is what makes the business logic deterministically testable.
5. A port exists to mark a **boundary that will realistically move**, not to
   satisfy a pattern. See §2.3.

### 2.2 Enforcement — machine-checked, part of the build

**`tests/architecture/layer-dependencies.test.ts` is the primary guarantee.**
It walks every file under `src/`, resolves each relative import specifier to a
layer, and asserts:

- no file under `domain/` or `application/` imports **any** external package
  (test files may import `vitest` and `fake-indexeddb`);
- no file imports a layer its own layer is not allowed to see, per the matrix above;
- only `src/composition/**` and `src/main.tsx` import from `infrastructure/`;
- no file under `domain/` mentions `Date.now`, `Math.random`, `crypto.`,
  `window.`, `document.`, `navigator.`, `localStorage`, `sessionStorage`,
  `indexedDB` or `fetch(` — inject a port instead;
- the scan found files at all, so the suite can never pass vacuously.

This test failing fails the build. **It is already written and verified against
deliberately planted violations** — do not weaken it. If a change makes it fail,
the change is wrong, not the test.

ESLint adds a second, narrower line of defence: `no-restricted-imports` bans
`dexie`, `dexie-react-hooks`, `react`, `react-dom` and `react-router` by exact
name in `domain/` and `application/`, and the Dexie packages in `ui/`. Path-based
rules are deliberately **not** expressed in ESLint — glob matching against
relative specifiers is unreliable, and `eslint-plugin-boundaries` was dropped for
that reason. Paths are the architecture test's job.

### 2.3 Proportionality — what this architecture deliberately does NOT do

This is a single-user personal app, not an enterprise system. The layering above
exists for **one concrete reason**: replacing local persistence with an
authenticated synced backend must not touch the domain or the UI. Anything that
does not serve that goal, or does not make the business logic testable, is
ceremony and is deliberately omitted:

| Omitted                                        | Why                                                                                                                                                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In-memory duplicates of every repository       | Dexie on `fake-indexeddb` is already fast and deterministic. A second implementation would be redundant test scaffolding, not an extra guarantee.                                                     |
| Separate persistence record types plus mappers | Domain entities are already plain, immutable, structured-cloneable data. The mapping would be the identity function, and its round-trip tests would assert nothing. Entities are stored as-is (§6.4). |
| One file per use case                          | Around 25 one-function files for operations that mostly load an aggregate, change it and save it. They are grouped into ~6 cohesive services instead (§6.2).                                          |
| Branded id types                               | `type RecipeId = string` reads the same and costs no casts at every boundary.                                                                                                                         |
| A separate read-model layer                    | Folded into the application services that already own the data.                                                                                                                                       |
| Ports for image compression and file download  | Browser-only concerns with no second implementation in sight and nothing to swap. Plain modules.                                                                                                      |
| A DI framework or container library            | The container is one function returning one object literal (§6.3).                                                                                                                                    |

**The rule to apply when in doubt:** if an indirection does not make the domain
purer, the tests more deterministic, or the persistence swap smaller, do not add
it. Prefer the version with fewer files.

What is kept, because each of these earns its place:

- a pure, exhaustively tested `domain/`;
- repository **ports** — the actual swap point;
- the `Subscribable` contract, so reactivity does not tie the UI to Dexie (§5.4);
- injected `Clock`, `RandomSource` and `IdGenerator`, which is what makes the
  generator and the statistics deterministically testable;
- `updatedAt` and `deletedAt` on every aggregate root — the one thing that
  cannot be retrofitted once a sync layer exists;
- the architecture test (§2.2), which is cheap and machine-checked;
- adapter test suites (§11.3), which are the acceptance criteria a future
  adapter has to meet.

---

## 3. Directory layout

```
src/
  domain/
    model/
      aisle.ts                  # Built-in aisles and custom aisle ids
      unit.ts                   # Unit unions, families, conversion table
      ingredient.ts
      recipe.ts
      shopping-list.ts
      cook-log.ts
      app-settings.ts
      tag.ts                    # tag vocabulary + parsing helpers
      identifiers.ts            # plain string aliases, not branded types (§2.3)
    units/
      convert.ts                # toBaseUnit, family lookup, addQuantities
      normalize.ts              # 1200 g -> { value: 1.2, unit: 'kg' }  (locale-free)
    services/
      aggregate-shopping-list.ts
      generate-meal-selection.ts
      parse-quick-add.ts
      parse-ingredient-lines.ts
      infer-aisle.ts
      parse-recipe-document.ts
      find-cookable-recipes.ts
      compute-statistics.ts
      random.ts                 # RandomSource interface + mulberry32 factory (pure)
    errors.ts
  application/
    ports.ts                    # every port interface, one file, cf. §6.1
    reactive.ts                 # Subscribable helpers + combineLatest, tested
    services/                   # ~6 cohesive services, cf. §6.2
      shopping-list-service.ts
      recipe-service.ts
      catalog-service.ts
      import-service.ts
      statistics-service.ts
      backup-service.ts
  infrastructure/
    dexie/
      database.ts               # Dexie subclass, schema versions
      recipe-repository.ts      # stores domain entities as-is, cf. §6.4
      ingredient-repository.ts
      shopping-list-repository.ts
      cook-log-repository.ts
      settings-repository.ts
      photo-store.ts
    system.ts                   # SystemClock, CryptoIdGenerator, WebCryptoRandomSource
    proxy-document-fetcher.ts
    image-compression.ts        # canvas; called from ui/, not a port
    seed-database.ts
  composition/
    container.ts                # buildContainer(): Container
    container-context.tsx       # provider + typed hooks
  ui/
    app.tsx
    i18n/fr.ts                  # every French string, flat keyed object
    format/
      quantity.ts               # normalized quantity -> "1,2 kg" (fr-FR)
      unit-label.ts
      aisle-label.ts
      tag-label.ts
      date.ts
    routes/
    components/
    hooks/
  main.tsx                      # composition root entry
seed-data/
  ingredients.json
  recipes.json
worker/                         # import proxy, NOT deployed by the build
  src/index.ts
  wrangler.toml
tests/
  architecture/
  repositories/                 # reusable adapter suites, cf. §11.3
  fixtures/
  e2e/
```

---

## 4. Stack

| Concern            | Choice                                                                | Notes                                                                                                        |
| ------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Build              | Vite 8 + TypeScript 6                                                 | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `verbatimModuleSyntax` |
| UI                 | React 19                                                              |                                                                                                              |
| Routing            | React Router 8, `createBrowserRouter`                                 |                                                                                                              |
| Styles             | Tailwind CSS v4                                                       | mobile-first, no component library                                                                           |
| Persistence        | Dexie 4 — **infrastructure only**                                     | `dexie-react-hooks` is **forbidden**, cf. §5.4                                                               |
| Styles runtime     | `@tailwindcss/vite` 4                                                 |                                                                                                              |
| PWA                | `vite-plugin-pwa` (Workbox), `registerType: 'prompt'` + `skipWaiting` |                                                                                                              |
| Unit tests         | Vitest 5 (config in `vite.config.ts` via `vitest/config`)             |                                                                                                              |
| IndexedDB in tests | `fake-indexeddb`                                                      | for Dexie contract tests                                                                                     |
| E2E                | Playwright, mobile viewport                                           |                                                                                                              |
| Lint               | ESLint 10 (flat config) + Prettier                                    | package bans only, cf. §2.2                                                                                  |
| Hosting            | static (Cloudflare Pages / Vercel / Netlify)                          |                                                                                                              |

---

## 5. Domain model

### 5.1 Value objects

```ts
// domain/model/unit.ts
export type MassUnit = 'g' | 'kg'
export type VolumeUnit = 'ml' | 'cl' | 'dl' | 'l'
export type CountUnit =
  | 'piece'
  | 'tbsp'
  | 'tsp'
  | 'pinch'
  | 'clove'
  | 'bunch'
  | 'slice'
  | 'can'
  | 'packet'
  | 'sprig'
  | 'leaf'
  | 'head'
export type Unit = MassUnit | VolumeUnit | CountUnit

export interface Quantity {
  readonly value: number
  readonly unit: Unit
}

// domain/model/aisle.ts
export enum Aisle {
  Produce = 'produce',
  Butcher = 'butcher',
  Fishmonger = 'fishmonger',
  Dairy = 'dairy',
  Bakery = 'bakery',
  SavoryGrocery = 'savory-grocery',
  SweetGrocery = 'sweet-grocery',
  CannedGoods = 'canned-goods',
  Frozen = 'frozen',
  Drinks = 'drinks',
  CondimentsSpices = 'condiments-spices',
  Household = 'household',
  Other = 'other',
}

export type AisleId = Aisle | `custom-${string}`
```

**Unit families.** Mass has base `g` (`kg` = 1000). Volume has base `ml`
(`cl` = 10, `dl` = 100, `l` = 1000). **Every `CountUnit` is its own
non-convertible family.**

Explicitly forbidden: any `tbsp`/`tsp` → `ml` or `piece` → `g` conversion.
Those depend on density and on the ingredient; they produce silent wrong
results. Quantities are summed within a family and listed side by side otherwise.

### 5.2 Entities

Every aggregate root carries `updatedAt` and an optional `deletedAt`.

Id types are **plain aliases** — `export type RecipeId = string` — not branded
types. Branding would buy compile-time protection against mixing ids, at the
cost of a cast at every literal and every boundary. On a project this size the
alias reads the same and stays out of the way (§2.3).

```ts
export interface Ingredient {
  readonly id: IngredientId
  readonly name: string // French content, e.g. "pommes de terre"
  readonly aliases: readonly string[]
  readonly aisle: AisleId
  readonly defaultUnit: Unit
  readonly isPantryStaple: boolean
  readonly isAisleInferred: boolean // true until the user confirms it, cf. §1.1
  readonly updatedAt: number
  readonly deletedAt?: number
}

export interface RecipeLine {
  readonly ingredientId: IngredientId
  readonly quantity: number | null // null = unspecified; never scaled
  readonly unit: Unit | null // null when no quantity was given
  readonly note?: string
  readonly isOptional: boolean
}

export interface Recipe {
  readonly id: RecipeId
  readonly name: string
  readonly servings: number // reference servings
  readonly lines: readonly RecipeLine[]
  readonly steps: readonly string[]
  readonly tags: readonly Tag[]
  readonly durationMinutes: number | null
  readonly photoId?: PhotoId
  readonly sourceUrl?: string
  readonly createdAt: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

export interface RecipeEntry {
  readonly recipeId: RecipeId
  readonly servings: number // wanted servings; differs -> scaling
  readonly addedAt: number
}

export interface FreeItem {
  readonly id: FreeItemId
  readonly label: string
  readonly quantity: number | null
  readonly unit: Unit | null
  readonly ingredientId?: IngredientId // set when quick-add resolved one
  readonly addedAt: number
}

export interface ShoppingList {
  readonly id: ShoppingListId
  readonly status: 'active' | 'archived'
  readonly recipeEntries: readonly RecipeEntry[]
  readonly freeItems: readonly FreeItem[]
  readonly checkedKeys: readonly string[]
  readonly createdAt: number
  readonly closedAt?: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

export interface CookLog {
  readonly id: CookLogId
  readonly recipeId: RecipeId
  readonly at: number
  readonly rating?: 1 | 2 | 3 // 1 meh, 2 good, 3 excellent
  readonly updatedAt: number
  readonly deletedAt?: number
}

export interface AppSettings {
  readonly aisleOrder: readonly AisleId[]
  readonly aisleNames?: Readonly<Partial<Record<AisleId, string>>>
  readonly defaultServings: number // 2
  readonly hidePantryStaples: boolean // true
  readonly importProxyUrl: string | null // null
  readonly seedVersion: number
  readonly updatedAt: number
}
```

`ShoppingList` is **one aggregate**, always persisted whole. No partial writes.
This keeps atomicity inside the adapter (no transaction concept leaks into the
ports) and gives future sync a natural per-document granularity.

`deletedAt` is a deliberate provision: soft deletes are the one thing that
cannot be retrofitted once a sync layer exists, because a client that was
offline during a deletion has no way to learn about it. Repositories filter out
soft-deleted records on every read; a maintenance task hard-purges records
deleted more than 90 days ago.

### 5.3 Tag vocabulary

Prefixed strings. Within a family the filter is OR; across families it is AND.

- `type:starter` `type:main` `type:dessert`
- `diet:vegetarian` `diet:vegan` `diet:fish` `diet:meat`
- `family:pasta` `family:rice` `family:legumes` `family:potatoes`
  `family:soup` `family:salad` `family:oven` `family:pan` `family:sandwich`
- `occasion:quick` `occasion:batch-cooking` `occasion:guests`

`family:*` drives the diversity constraint of the generator.

Default `aisleOrder`: produce → butcher → fishmonger → dairy → bakery →
savory-grocery → sweet-grocery → canned-goods → frozen → drinks →
condiments-spices → household → other.

### 5.4 Reactivity without Dexie in the UI

`dexie-react-hooks` / `useLiveQuery` is **banned from `ui/`**: it would hard-wire
the UI to Dexie and defeat the whole point. Instead, `application/ports/subscribable.ts`
defines a minimal, technology-neutral contract:

```ts
export interface Subscription {
  unsubscribe(): void
}

export interface Observer<T> {
  next(value: T): void
  error?(cause: unknown): void
}

export interface Subscribable<T> {
  subscribe(observer: Observer<T>): Subscription
}
```

- Dexie's `liveQuery()` already returns this shape, so each
  `Dexie*Repository.observe*()` method is a thin wrapper.
- Each `InMemory*Repository` implements it with a simple listener set.
- A future HTTP-backed adapter implements it with a local cache plus polling or
  a websocket. The UI is unaffected.
- `application/reactive/combine.ts` provides `combineLatest`, needed because
  read models span several repositories. Pure and unit-tested — no RxJS dependency.
- `ui/hooks/use-subscribable.ts` (~25 lines) turns a `Subscribable<T>` into
  `{ data, error, isLoading }` React state. It is the **only** bridge between
  the reactive contract and React.

### 5.5 Shopping list aggregation

`domain/services/aggregate-shopping-list.ts`, pure:

```ts
export interface AggregatedLine {
  readonly key: string // stable, see below
  readonly ingredientId: IngredientId | null
  readonly label: string
  readonly aisle: AisleId
  readonly isPantryStaple: boolean
  readonly quantities: readonly Quantity[] // empty when nothing was quantified
  readonly hasUnspecifiedQuantity: boolean // at least one source gave no quantity
  readonly sources: readonly LineSource[] // empty for a pure free item
  readonly fromFreeItem: boolean
}

export function aggregateShoppingList(input: {
  list: ShoppingList
  recipes: ReadonlyMap<RecipeId, Recipe>
  ingredients: ReadonlyMap<IngredientId, Ingredient>
  settings: AppSettings
}): readonly AggregatedLine[]
```

1. Expand each `RecipeEntry` applying the scale factor `entry.servings / recipe.servings`.
   A line with `quantity: null` contributes **presence only**: it is never scaled
   and sets `hasUnspecifiedQuantity` on its aggregated line.
2. Group by `ingredientId`. Within a group, sum per unit family after converting
   to the family base unit. A group whose every source is unquantified yields
   empty `quantities` and `hasUnspecifiedQuantity: true` — the UI then renders
   the name alone, which is exactly what you want for "du basilic".
3. Merge `FreeItem`s: those carrying an `ingredientId` join the matching group;
   the others become their own line with `ingredientId: null` and `aisle: 'other'`.
4. If `settings.hidePantryStaples`, drop lines whose ingredient is a pantry
   staple — unless the line came from a `FreeItem` (explicit intent wins).
5. Sort by `settings.aisleOrder`, then alphabetically by label within each aisle.

**Line key** — must stay stable so the checked state survives adding or
removing a recipe:

- ingredient line: `ingredient:{ingredientId}`
- unresolved free item: `free:{freeItemId}`

Accepted consequence: if you tick "400 g tomatoes" and then add a recipe needing
200 g more, the line stays ticked but shows a discreet `+200 g` badge. Tapping
the badge dismisses it. The alternative — silently unticking — loses work you
already did in the shop.

**Provenance**: `sources` lets the UI show, per line, which recipes contributed
what. Removing a recipe mechanically removes its contribution.

### 5.6 Meal generation

`domain/services/generate-meal-selection.ts`, pure, driven by an injected
`RandomSource`:

```ts
export interface GenerateMealSelectionInput {
  readonly count: number
  readonly candidates: readonly Recipe[]
  readonly cookLogs: readonly CookLog[]
  readonly recentSelections: readonly { recipeId: RecipeId; at: number }[]
  readonly filters: { tags?: readonly Tag[]; maxDurationMinutes?: number }
  readonly excludeSelectedWithinDays: number // default 21
  readonly maxPerFamily: number // default 1
  readonly weighting: 'fair-rotation' | 'favorites' | 'uniform'
  readonly lockedRecipeIds: readonly RecipeId[]
  readonly now: number // injected, never Date.now()
  readonly random: RandomSource // injected, seeded in tests
}

export interface GenerateMealSelectionResult {
  readonly picked: readonly Recipe[]
  readonly relaxedConstraints: readonly RelaxedConstraint[]
  readonly shortfall: number
}
```

- `RandomSource` is `{ next(): number }`. `mulberry32(seed)` lives in
  `domain/services/random.ts`; `WebCryptoRandomSource` in infrastructure.
  There is no `Math.random()` anywhere in `domain/`.
- **Weighting**
  - `fair-rotation` (default): weight proportional to days since last selection,
    capped at 180; a never-selected recipe gets the maximum weight.
  - `favorites`: weight proportional to `(1 + averageRating) * log(1 + selectionCount)`.
  - `uniform`: equal weights.
- **Diversity**: at most `maxPerFamily` picks share the same `family:*` tag.
- **Relaxation** — when candidates run short, relax in **exactly this order**,
  recording each step in `relaxedConstraints` for the UI to surface:
  1. `excludeSelectedWithinDays` → 0
  2. `maxPerFamily` → unlimited
  3. `filters.maxDurationMinutes` → unlimited
  4. `filters.tags` → ignored

  Tags relax last because they are the most intentional filter — someone asking
  for vegetarian does not want beef. If slots remain empty, return
  `shortfall > 0` so the UI can say so honestly.

- Locked recipes occupy their slot and are excluded from the draw.

### 5.7 Quick-add parsing

`domain/services/parse-quick-add.ts` returns `{ quantity, unit, name }` plus an
optional resolved ingredient, matched by exact name, then alias, then fuzzy
(lowercased, accent-stripped, naive singularisation).

| Input                        | Expected                      |
| ---------------------------- | ----------------------------- |
| `2 kg pommes de terre`       | `2 kg` + "pommes de terre"    |
| `200g farine`                | `200 g` + "farine"            |
| `1,5 L lait`                 | `1.5 l` + "lait"              |
| `3 gousses d'ail`            | `3 clove` + "ail"             |
| `sel`                        | `null` + "sel"                |
| `2 boîtes de tomates pelées` | `2 can` + "tomates pelées"    |
| `une botte de radis`         | `1 bunch` + "radis"           |
| `500 ml de crème`            | `500 ml` + "crème"            |
| `papier toilette`            | `null` + unresolved → `other` |

French number words handled from `un` to `douze` only. Elided articles
(`d'`, `de`, `du`, `des`, `la`, `le`, `les`) stripped between unit and name.
French unit spellings map to English unit codes (`cuillère à soupe`/`cs` → `tbsp`).
**Vague quantifiers** (`un peu de`, `quelques`, `une poignée de`, `selon le goût`)
parse to `quantity: null` rather than failing — per §1.1, imprecision is a valid
input, not an error.

Imported and professional recipes (§5.11) write quantities more loosely, and
the parser reads those too:

- a unit glued to the number, accents and dots included: `2càs`, `2c.a.s.`,
  `6pincées`, `1,5bottes`, `½l`, `½botte`, `1/2pc`;
- `cuil. à soupe`, `cuil. à café`, `pc`/`pcs`/`pce`, `pqt`, `barquette`, and a
  unit introduced by `de` (`1/3 de botte`);
- a **range** (`15-20g`, `80 à 100 g`, `2 à 3 gousses`) at its **upper bound**:
  the list is for buying, and the lower bound leaves the cook short;
- a dash between quantity and name (`2càs - Chocolat`) is dropped;
- a quantity **after the name** (`Filet de canard 400g`, `Mayonnaise - 1 càs`),
  only when a unit or a separating dash marks it, so `pizza 4 fromages` and
  `yaourt 0%` keep their number;
- `PM` (pour mémoire), `QS` (quantité suffisante) and `quelques gouttes de`
  are vague quantifiers;
- a half **in words** at the start (`un demi citron`, `1 demi-botte de persil`,
  `Demi-baguette`, `3 demi-poivrons` → 1.5), while `demi-sel`, `demi-écrémé` and
  `demi-glace` stay part of the name.

`parse-ingredient-lines.ts` applies the above to a whole multiline block,
returning one result per non-empty line and stripping leading `-`, `*` or `•`.
It backs both the recipe textarea (§8.3) and HTML import (§5.8).

`infer-aisle.ts` maps an unresolved ingredient name to an `Aisle` through an
explicit keyword table — e.g. `lait|crème|beurre|yaourt|fromage` → `dairy`,
`poulet|bœuf|porc|jambon|lardons` → `butcher`, `saumon|cabillaud|crevette` →
`fishmonger`, `papier|éponge|lessive|sac` → `household` — falling back to
`other`. Accent- and case-insensitive. Every ingredient it creates carries
`isAisleInferred: true` so §8.6 can offer a batch tidy-up later.

### 5.8 Recipe document parsing

`domain/services/parse-recipe-document.ts` takes an **HTML string** and performs
**no network access** — fetching is a port, cf. §7.

1. Find a `<script type="application/ld+json">` block containing a `Recipe`
   object, including nested in an `@graph` or an array.
2. Map `name`, `recipeYield` → `servings`, `recipeIngredient[]` → lines via
   `parseQuickAdd`, `recipeInstructions` → `steps`, `totalTime`/`cookTime`
   (ISO 8601 duration) → `durationMinutes`, `image` → photo URL.
3. Return a discriminated result: `{ ok: true, draft }` or `{ ok: false, reason }`.
   No CSS-selector scraping fallback — too fragile, out of scope.

**A parsed recipe is never written straight to the database.** It pre-fills the
recipe edit form so you can glance at it before saving. Per §1.1 that review is a
glance, not a chore: unresolved ingredients arrive pre-filled with inferred
defaults and a discreet marker, and **no per-ingredient form blocks the save**.
You are reviewing a recipe, not classifying a catalogue.

### 5.9 Cookable recipes

`domain/services/find-cookable-recipes.ts` — "what can I cook with what I have":

- pantry staples count as always available;
- lines with `isOptional: true` are ignored;
- `ratio` = available required ingredients / total required;
- sorted by number of missing ingredients ascending, then `ratio` descending;
- UI splits into three sections: **Réalisables** (nothing missing),
  **Il te manque 1 ingrédient**, **Il te manque 2 ingrédients**. Stop there.

### 5.10 Statistics

`domain/services/compute-statistics.ts`, computed from shopping lists (active
and archived) and cook logs. **There is no separate event table**: a list's
`recipeEntries` are the source of truth for selections. Removing a recipe from a
list before closing it therefore means it was never selected — that is the
intended semantics.

Period selector: 3 months / 12 months / all time. Outputs:

1. top 10 most selected recipes;
2. recipes never cooked (no cook log) — the useful nudge when you have 40
   recipes and cook 8 of them;
3. last-cooked date per recipe, oldest first;
4. diet split (meat / fish / vegetarian / vegan) as a share of the total;
5. distinct recipes per month (diversity), as a series;
6. top 15 most purchased ingredients.

### 5.11 Recipe catalogue (« Découvrir »)

Recipes the user does not have yet, to search and add to the book like a
favourite. The first source is the **METRO chef catalogue**, an open data set
([data.gouv.fr](https://www.data.gouv.fr/datasets/recettes-de-chefs-pour-professionnels),
Licence Ouverte 2.0, 411 recipes in French with quantities, servings, times and
steps). Every screen showing one of its recipes names the source and links to it.

- **Bundled, not fetched.** `scripts/build-recipe-catalog.mjs` turns the
  downloaded JSON into `public/catalog/metro-recipes.json` (brand names removed,
  text-only durations converted, step sections kept as a prefix). The service
  worker precaches it, so the catalogue works offline once the app is installed.
- **Behind a port.** `RecipeCatalog.load()` returns the recipes and their
  source, or a `CatalogFailure` (`catalog-unavailable`, `catalog-invalid`) —
  never a rejection. `infrastructure/static-recipe-catalog.ts` reads the file
  lazily, checks every field, drops a malformed recipe rather than the file,
  and retries after a failed load. Nothing outside it and the composition root
  knows the catalogue is a file, or METRO's.
- **Same filters as the book.** `domain/services/search-catalog.ts` searches
  by name or ingredient text and applies the §8.2 tags and time limit; the
  tags come from the category, only where the category states them for sure
  (`viande` → main + meat, `vegetale` → vegetarian, …).
- **Added in one step.** `discover-service.addToLibrary(id)` saves the recipe
  through the recipe book's own `save`: its ingredient text goes through §5.7
  like any pasted recipe, unknown ingredients are created with inferred aisles,
  and the source URL is kept. This is the one import that does not open the
  edit form first: the recipe is a curated, structured one, and the toast
  offers « Annuler » (the ordinary delete). A recipe whose source URL is
  already in the book is not added twice, and two overlapping adds of the same
  recipe share one save.
- **Screens.** Recettes has a `Mes recettes | Découvrir` switch above the
  search (`?view=discover`, replaced like the filters, so Back leaves the
  screen). Switching keeps the search, so a dish missing from the book is
  looked for in the catalogue at once. Découvrir reuses the search field and
  filters — without the sort, which the catalogue has no history for — and
  lists the matches under « Recettes de chefs · hors ligne », thirty at a time,
  with a heart per card (filled when the source URL is already in the book;
  tapping it then offers « Ouvrir »). The source and licence close the list.
- **Detail** (`/recipes/discover/:id`, read-only): a name tile (the catalogue
  has no photos), time, servings, difficulty, category, chef, introduction.
  `Ajouter à mes recettes`
  (or `Dans mes recettes`, leading to the book's copy), then the servings
  stepper with `Ajouter à la liste`, which adds the recipe to the book and to
  the list in one tap. The ingredients are grouped by sub-preparation and shown
  as §5.7 reads them, scaled from the recipe's servings to the household's
  default, each with the aisle it will land in. Steps open on request. The
  source and licence, with a link to the original, close the page: the licence
  asks for them, the cook does not need them first.
- **Failures** are screens, not errors: the catalogue not loaded (first opening
  offline) or unreadable shows what happened with `Réessayer`; an id the
  catalogue no longer has says so.

---

## 6. Ports and use cases

### 6.1 Port interfaces (`application/ports.ts`)

```ts
export interface Clock {
  now(): number
}
export interface IdGenerator {
  generate(): string
}

export interface RecipeRepository {
  findById(id: RecipeId): Promise<Recipe | null>
  findAll(): Promise<readonly Recipe[]>
  findByIngredient(id: IngredientId): Promise<readonly Recipe[]>
  save(recipe: Recipe): Promise<void>
  softDelete(id: RecipeId, at: number): Promise<void>
  observeAll(): Subscribable<readonly Recipe[]>
}

export interface ShoppingListRepository {
  getActive(): Promise<ShoppingList | null>
  findById(id: ShoppingListId): Promise<ShoppingList | null>
  findArchived(limit: number): Promise<readonly ShoppingList[]>
  findAll(): Promise<readonly ShoppingList[]> // statistics
  save(list: ShoppingList): Promise<void> // whole aggregate, atomic
  complete(archived: ShoppingList, next: ShoppingList, logs: readonly CookLog[]): Promise<void>
  observeActive(): Subscribable<ShoppingList | null>
}

export interface PhotoStore {
  put(id: PhotoId, blob: Blob): Promise<void>
  get(id: PhotoId): Promise<Blob | null>
  delete(id: PhotoId): Promise<void>
}

export interface DocumentFetcher {
  fetchHtml(url: string): Promise<{ ok: true; html: string } | { ok: false; reason: string }>
}

export interface RecipeCatalog {
  load(): Promise<CatalogLoad> // recipes + source, or a CatalogFailure (§5.11)
}

export interface RandomSource {
  next(): number
}
```

`IngredientRepository`, `CookLogRepository` and `SettingsRepository` follow the
same shape. All of them live in this **single file** — they are interfaces, they
are read together, and splitting eleven of them across eleven files buys nothing.

**No port exposes a transaction, a query builder, or anything resembling a Dexie
or SQL concept.** Method names state intent.

Image compression and file download are deliberately **not** ports (§2.3): they
are browser-only concerns with nothing to swap. `infrastructure/image-compression.ts`
is called straight from the recipe edit screen, and the backup download is a few
lines in the UI acting on the JSON string that `backup-service.ts` produces.

### 6.2 Application services (`application/services/`)

Seven services grouped by the aggregate they own, rather than one file per
operation (§2.3). Each is a factory taking its ports explicitly and returning an
object of methods — no classes, no decorators, no container magic:

```ts
export function createShoppingListService(deps: {
  lists: ShoppingListRepository
  recipes: RecipeRepository
  ingredients: IngredientRepository
  settings: SettingsRepository
  clock: Clock
  ids: IdGenerator
}) {
  /* ... */
}
```

| Service                 | Owns                                                                                                                                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shopping-list-service` | `observeActiveList` (aggregated read model), `addRecipe`, `removeRecipe`, `changeEntryServings`, `addFreeItem`, `removeFreeItem`, `toggleLineChecked`, `dismissQuantityBadge`, `completeShopping`, `restoreArchivedList`, `observeArchivedLists`, `observeRecentShoppingRecipes` |
| `recipe-service`        | `observeCatalog`, `save`, `delete`, `logCooking`, `rateCooking`, `generateMeals`, `commitGeneratedMeals`, `findCookableRecipes`                                                                                                                                                  |
| `catalog-service`       | `observeIngredients`, `parseIngredientText`, `resolveOrCreateIngredients`, `saveIngredient`, `deleteIngredient`, `confirmIngredientAisle`, `saveAisle`, `deleteAisle`, `reorderAisles`, `updateSettings`                                                                         |
| `import-service`        | `importFromUrl`, `importFromHtml` — both returning a recipe draft, never writing                                                                                                                                                                                                 |
| `discover-service`      | `searchCatalog`, `findCatalogRecipe`, `observeLibrarySources`, `addToLibrary` (§5.11)                                                                                                                                                                                            |
| `statistics-service`    | `observeStatistics(period)`                                                                                                                                                                                                                                                      |
| `backup-service`        | `exportToJson`, `importFromJson`                                                                                                                                                                                                                                                 |

`completeShopping` archives the active list (`status`, `closedAt`), creates a
fresh active one, and optionally writes cook logs for the selected recipes in
one transaction. If a write fails, all changes roll back and the user may retry.

The read models of §5.5 and §5.10 are exposed as `observe*` methods on the
service that owns the data, composed with `combineLatest` from
`application/reactive.ts`. There is no separate read-model layer.

### 6.3 Persistence shape — entities stored as-is

Dexie stores domain entities **directly**, with no intermediate record type and
no mapper (§2.3). The entities are plain immutable objects of primitives, arrays
and nested plain objects, which is exactly what IndexedDB's structured clone
accepts. Photos are the one exception and live in their own table as `Blob`s.

Two consequences to respect:

- **Never put a class instance, a `Map`, a `Set` or a `Date` in an entity.**
  Timestamps are `number` (epoch milliseconds) throughout, which is why every
  entity in §5.2 uses `number` and not `Date`.
- If a future backend needs a different wire shape, the mapping appears **then**,
  inside that adapter, where it belongs. It is not needed now and writing it now
  would only add identity functions and vacuous round-trip tests.

### 6.4 Composition root

`composition/container.ts` exports `buildContainer(overrides?): Container`, the
single place where concrete adapters are instantiated. Its shape, `AppServices`,
is declared in `application/app-services.ts`; `ui/container-context.tsx`
provides it through React context with typed accessor hooks (it lives in `ui/`
because `ui/` may not import `composition/`). `main.tsx` builds
the production container and renders the app. Nothing else imports
`infrastructure/`, and the architecture test enforces it.

---

## 7. URL import — the two paths

CORS prevents a static PWA from fetching a third-party page. Both paths are
implemented, the second guaranteeing the feature works with zero infrastructure.

**A. Proxy (nominal)** — `worker/` holds a Cloudflare Worker taking `?url=`,
which validates the scheme is `https:`, rejects private and loopback addresses
(SSRF), follows at most 3 redirects, caps the response at 2 MB, and returns the
HTML with `Access-Control-Allow-Origin`. **The build writes the Worker and its
`wrangler.toml` but does not deploy it** — deployment needs interactive auth.
The Worker URL is set in Settings (`importProxyUrl`); while it is null, the
"import from URL" action is disabled with an explanation.

**B. Paste (always available)** — a textarea where you paste the page HTML, run
through the exact same parser. Works offline, no dependency.

`ProxyDocumentFetcher` implements `DocumentFetcher` for path A. Path B calls
`importRecipeFromHtml` directly, bypassing the fetcher.

---

## 8. UI

Bottom tab bar, four tabs, respecting `env(safe-area-inset-bottom)`:
**Liste** · **Recettes** · **Stats** · **Réglages**.
Tap targets ≥ 44 px. No hover-dependent interaction. Light and dark via
`prefers-color-scheme`. French decimal comma everywhere via `Intl.NumberFormat('fr-FR')`.

**Formatting lives in `ui/format/`, not in the domain.** The domain normalises
(`1200 g` → `{ value: 1.2, unit: 'kg' }`, locale-free, tested);
`ui/format/quantity.ts` renders `"1,2 kg"`, handles French plurals and the usual
fractions (`½`, `¼`, `¾`), and is unit-tested separately.

| Normalised     | Rendered    |
| -------------- | ----------- |
| `{1.2, 'kg'}`  | `1,2 kg`    |
| `{900, 'g'}`   | `900 g`     |
| `{1.5, 'l'}`   | `1,5 L`     |
| `{25, 'cl'}`   | `25 cl`     |
| `{3, 'piece'}` | `3`         |
| `{1, 'clove'}` | `1 gousse`  |
| `{2, 'clove'}` | `2 gousses` |
| `{0.5, 'tsp'}` | `½ c. à c.` |

### 8.1 Liste (`/`) — default screen

- Sticky **quick-add field** at top with live parse preview
  (`2 kg pommes de terre` → chip `2 kg · Pommes de terre · Fruits & légumes`).
  Submit adds, clears, keeps focus. **A quantity is optional** — `tomates` alone
  is a valid entry. An unknown ingredient is created on the spot with an inferred
  aisle, so the second time you type it, it is already filed in the right
  section. No dialog, no confirmation.
- Collapsible **"Plats" section**: selected recipes with a servings stepper and
  a remove action. Buttons `Générer des plats` and `Ajouter une recette`.
- **Lines grouped by aisle**, sticky aisle headers. Tapping a line ticks it; a
  ticked line goes struck-through, dimmed, and slides to the bottom of its
  aisle. The recipes that put an item on the list are written under it.
- A delete button on each line removes **that line only**: its free items go,
  and the dishes that needed it stay, with the ingredient struck off their
  entry. An undo toast puts it back. Typing an item that is already ticked
  unticks it.
- `Terminer les courses` archives the list, creates a new one, and offers to log
  the selected dishes as cooked.
- Header counter: `12 / 27 articles`.

### 8.2 Generation sheet

Opened from Liste. Contains: a `Nombre de plats` stepper (default 5); tag chips
and a `temps max` selector (30 / 45 / 60 / illimité); a weighting toggle
(`Rotation équitable` / `Mes favoris` / `Au hasard`); result cards with photo,
name, duration and tags, each carrying a **lock** toggle and an individual
**reroll**; a `Tout relancer` button preserving locked cards; a warning banner
when `relaxedConstraints` is non-empty; and `Ajouter les N plats`.

### 8.3 Recettes (`/recipes`)

- **Dernières courses**, above the catalogue: links to recipes from the most
  recent completed list that included dishes, with its date and selected servings,
  independent of cook logs. A card starts collapsed, showing only its title
  and numeric date, and expands without changing the catalogue sort or filters. A deleted recipe is listed as
  unavailable, and completing a list of loose items does not hide these dishes.

- Search by name and by ingredient (`domain/services/match-search.ts`): every
  word typed must start a word of the recipe's name or of one of its
  ingredients, in any order; link words (`et`, `à la`, `de`…), accents and
  plurals do not count. `ricotta épinard` finds « Pâtes ricotta et épinards ».
- Beside the search field, a `Filtres`
  button (with the number of active filters) opens a panel grouping every
  option — sort, preparation time (`≤ 15 min` / `30 min` / `45 min` / `1 h`; a
  recipe with no time given is left out), type, diet, occasion, family — as
  wrapping chips, with `Réinitialiser` and `Voir N recettes`.
- Under the search field, no sideways scrolling: three quick filters
  (`≤ 30 min`, `Végétarien`, `Plat`) while nothing is on, otherwise the active
  filters, each removable with its ×, and `Tout effacer`. The list starts with
  its count.
- Search, sort and filters live in the URL, so Back from a recipe returns to
  the list as it was left.
- Cards: photo, name, duration, last cooked.
- Sort: alphabetical / recently added / never cooked.
- FAB → `Nouvelle recette` · `Importer depuis une URL` · `Coller une recette` ·
  `Importer plusieurs recettes` (plain text pasted or from a `.txt`/`.md` file,
  `# Name` per recipe, reviewed with a checkbox each before saving).
- **Detail** (`/recipes/:id`): photo, reference servings, formatted ingredients,
  steps, tags. Actions: servings stepper + `Ajouter à la liste`, `Mode cuisson`,
  `J'ai cuisiné ça` (with optional 3-level rating), `Modifier`, `Supprimer`.
- **Edit** (`/recipes/:id/edit`) — built around §1.1. **Only `name` is required**;
  `Enregistrer` is enabled as soon as it is non-empty.
  - **Ingredients: one free-text line each, in a single textarea**, placeholder
    `un ingrédient par ligne — "tomates", "2 kg pommes de terre", "un peu de basilic"`.
    Each line goes through `parseIngredientLines`, with a live chip preview
    underneath. Unknown ingredients are auto-created on save with inferred
    defaults and a discreet dot — never a dialog. A `Vue détaillée` toggle
    switches to the structured list for fine editing (quantity, unit, optional
    flag, note); it is an option, never a step.
  - **Steps: one textarea, one line per step.** Reorderable in the detailed view.
  - Servings pre-filled from `settings.defaultServings`. Duration and tags are
    optional and collapsed behind `Plus de détails`.
  - Photo optional (capture or file, resized to 1200 px wide, WebP quality 0.8
    through `infrastructure/image-compression.ts`). A replaced or deleted photo
    is removed from storage.
  - **New recipe** (`/recipes/new`) is the same screen: name, paste the
    ingredients, save. Nothing else is mandatory.

### 8.4 Cook mode (`/recipes/:id/cook`)

Full screen, one step at a time, very large type. `navigator.wakeLock.request('screen')`
on entry, released on exit, re-acquired on `visibilitychange`; silent no-op when
unsupported. Swipe and large `Précédent`/`Suivant` buttons. Ingredients relevant
to the current step recalled at the bottom when detectable. If a step contains a
duration ("laisser cuire 20 minutes"), offer a `Lancer 20 min` timer with a
visible countdown, a sound and `navigator.vibrate` on completion. Wake lock,
timer and vibration are `ui/hooks/`, not domain concerns.

### 8.5 Stats (`/stats`)

The six statistics of §5.10, from `StatisticsService.observeStatistics`. A
dish counts on the day its list was completed; pantry staples a recipe merely
mentions are not counted as bought.

### 8.6 Réglages (`/settings`)

- **Gérer les rayons**: add, rename, delete and reorder aisles. Added aisles
  start at the end. Drag by the handle or use the arrows to reorder. Names are
  required, limited to 60 characters and compared without case or accents.
  Deletion requires confirmation and is blocked while a live catalogue
  ingredient uses the aisle. The fallback aisle (`other`) can be renamed and
  reordered. Inference points to it when its suggested aisle has been deleted.
- **Placard**: search the ingredient catalogue above the list of pantry staples.
  Use the adjacent `Ajouter` button or Enter on an exact or sole available match.
  When several results match, choose one from the list. Includes the
  `Masquer les articles de placard` toggle.
- **Catalogue d'ingrédients**: search, edit aisle / default unit / aliases,
  create, delete (blocked when in use, listing the recipes that use it).
- **Ranger mes ingrédients**: batch tidy-up for everything auto-created with an
  inferred aisle (`isAisleInferred: true`). Surfaced as an optional card
  (`14 ingrédients à ranger`) leading to a fast one-tap-per-item flow — aisle
  pre-suggested, confirm, correct or choose **Passer**. A skipped ingredient
  remains pending and reappears the next time the sheet opens.
- **Qu'est-ce que je peux cuisiner ?** — §5.9, with a
  `Tout ce qui est dans ma liste de courses` shortcut.
- **Historique des listes**: archived lists with `Refaire cette liste`.
- **Sauvegarde**: `Exporter en JSON` (full dump, photos base64-encoded, saved as
  `popote-YYYY-MM-DD.json`) and
  `Importer` with a confirmation screen stating what will be overwritten.
  Non-negotiable while local-only: it is the only safety net.
- **Proxy d'import**: `importProxyUrl` field, empty by default.

---

## 9. Seed data

Loaded on first launch, versioned by `AppSettings.seedVersion`. Ingredient and
recipe **names, steps and notes are French content**; identifiers, keys, units,
aisles and tags are English codes.

- **`seed-data/ingredients.json`** — about 200 common French ingredients, each
  with `aisle`, `defaultUnit`, `aliases`, `isPantryStaple`. Mark as pantry
  staples: sel, poivre, huile d'olive, huile de tournesol, vinaigre, farine,
  sucre, levure, moutarde, beurre.
- **`seed-data/recipes.json`** — about 28 everyday recipes with `servings`,
  lines referencing the catalogue, steps, tags across all four families, and
  `durationMinutes`. Coverage requirement so the generator is genuinely
  testable: at least 6 `diet:vegetarian`, 3 `diet:fish`, 5 `occasion:quick`,
  3 `occasion:batch-cooking`, and **at least 2 recipes per `family:*` tag**.
- No photos in the seed (payload size). Photo-less cards render a gradient
  derived from a hash of the recipe name.

---

## 10. PWA

`manifest.webmanifest` with `name` and `short_name` both `Popote` (the label
under the home-screen icon), `display: 'standalone'`,
`theme_color`, `background_color`, `start_url: '/'`, `lang: 'fr'`, 192 px and
512 px icons plus a `maskable` variant. Workbox precaches the app shell;
the import proxy is `NetworkOnly`. No business data passes through the service
worker — everything lives in IndexedDB. A new service worker takes over as soon as
it is installed (`skipWaiting`), and a `Nouvelle version disponible — Recharger`
banner offers the reload — the page never reloads by itself. The app checks
for an update when it comes back to the foreground and every hour. Verify the app is fully functional
in airplane mode, including on first load after installation.

---

## 11. Testing

### 11.1 Architecture tests — write these first

`tests/architecture/layer-dependencies.test.ts` per §2.2. This is the executable
form of the whole architecture requirement; it must exist before feature code.

### 11.2 Domain unit tests — `src/domain/` covered exhaustively

- **units/convert** — conversions inside each family; refusal across families;
  `addQuantities` on mixed families; `null` quantity handling.
- **units/normalize** — every row of the §8 table, on the normalisation side.
- **aggregate-shopping-list** — same ingredient across two recipes;
  non-integer scaling (3 servings of a 4-serving recipe); `g` + `tbsp` mix on one
  ingredient → two entries in `quantities`; `null` quantity preserved and never
  scaled; pantry filtering; resolved free item merged into a recipe line;
  unresolved free item → `other`; **`key` stability across add-then-remove**;
  sort order following `aisleOrder`; **a line with no quantity sets
  `hasUnspecifiedQuantity` and is never scaled**; a group whose every source is
  unquantified yields empty `quantities`; a group mixing `400 g` with an
  unquantified source yields both the sum and the flag.
- **generate-meal-selection** — determinism at a fixed seed; each filter;
  recent-selection exclusion; `maxPerFamily`; locked recipes preserved;
  **the exact relaxation order**; `shortfall` when the catalogue is too small;
  `count: 0`; empty catalogue; `count` greater than the catalogue size.
- **parse-quick-add** — every row of the §5.7 table; empty input; digits only;
  unknown unit word; vague quantifiers → `quantity: null` with the name intact.
- **parse-ingredient-lines** — multiline block; blank lines skipped; leading
  `-`, `*`, `•` stripped; a block mixing quantified and unquantified lines.
- **infer-aisle** — one case per keyword group; accents and casing ignored;
  ambiguous name resolves deterministically; unknown name → `other`.
- **parse-recipe-document** — three real HTML fixtures (Marmiton included); a
  fixture with no JSON-LD → `ok: false`; nested `@graph`; ISO 8601 duration
  (`PT1H30M` → 90); string `recipeYield` (`"4 personnes"` → 4).
- **find-cookable-recipes** — exact match; missing one; pantry staples ignored;
  optional lines ignored.
- **compute-statistics** — top selections; never cooked; monthly diversity;
  empty period; a recipe deleted after being selected.
- **reactive/combine** — emission order; late subscriber; unsubscribe cleanup;
  error propagation.

### 11.3 Repository tests — written as reusable suites

One plain test file per repository, `tests/repositories/<name>.test.ts`, run
against the Dexie adapter on `fake-indexeddb` (fresh database per test, shared
helpers in `tests/support/`). There is one implementation, so the suites are
not factories; a future adapter would turn them into one. Writing a second,
in-memory implementation today would be redundant scaffolding (§2.3).

Each suite covers: save then read back identically; `findById` on a missing id;
soft-deleted records absent from reads; `observe*` emitting an initial value and
emitting again on write; unsubscribe stopping emissions; and the aggregate
persisted whole, so a change to a nested array is not lost.

### 11.4 Application service tests

Every service method is tested against the Dexie adapters on `fake-indexeddb`,
with a `FixedClock`, a `SequentialIdGenerator` and a seeded `RandomSource`.
Fully deterministic, no DOM, and each test gets a fresh database.

### 11.5 E2E (Playwright, mobile viewport)

1. Create a recipe → add it at 3 servings → check the aggregated quantities →
   tick a line → complete shopping → it appears in history and the selection
   statistic increments.
2. Generate 5 dishes → lock 2 cards → reroll all → the 2 locked are unchanged →
   add to the list.
3. Quick-add `2 kg pommes de terre` then `papier toilette` → both land in the
   correct aisles.

### 11.6 Build exit criteria

`npm run verify` (typecheck → lint → test → build) plus `npm run test:e2e` must
pass in full. No skipped tests. No `any` without a comment justifying it.
**Never commit with `verify` red.**

---

## 12. What this architecture buys, concretely

When authentication and cross-device sync are added later, the change set is:

1. new adapters under `infrastructure/remote/` implementing the **same** ports
   in `application/ports.ts`, backed by a local cache plus a sync engine;
2. the repository suites of §11.3 are pointed at them — they are the acceptance
   criteria, already written;
3. `composition/container.ts` picks the adapter set — one object literal;
4. auth screens added under `ui/`, plus an `AuthGateway` port;
5. if the backend wants a different wire shape, a mapper appears inside that
   adapter — the only place it was ever needed.

`domain/` and `application/services/` are untouched. `updatedAt` and `deletedAt`
on every aggregate root, plus whole-aggregate persistence, already give
last-write-wins sync the granularity and the tombstones it needs.

---

## 13. Conventions

- Files and directories `kebab-case.ts`. Types `PascalCase`, values
  `camelCase`. A closed set of values is an `enum` with `'kebab-case'` string
  values (`Aisle.Produce = 'produce'`), not a union of string literals; a
  narrower sub-type can be a type over enum members (`MassUnit`).
- No single-line `if`: always braces, and a blank line after the block.
- Prefer `type`/`interface` over classes in `domain/`. Entities are immutable
  `readonly` data; state changes are functions returning new values.
- No classes in `application/` either: a service is a factory function returning
  an object of methods, and adapters are factory functions too. Dexie adapters
  may hold the `Dexie` instance in a closure.
- No barrel `index.ts` re-export files — they defeat the boundary lint rules.
- Tests sit next to the code as `*.test.ts`, except architecture, repository,
  service, component, fixture and E2E suites, which live under `tests/` (service
  tests need the Dexie adapters, which `src/application/` may not import).
- Commit messages in English, conventional-commits style.

---

## 14. Open points — default decisions to apply

None of these may interrupt the build.

1. **Deleting an in-use ingredient** → blocked, listing the recipes using it.
2. **Deleting a recipe present in the active list** → allowed; the `RecipeEntry`
   is removed and a toast says so.
3. **Unit conflict between catalogue and recipe** → the recipe wins;
   `defaultUnit` is only an input suggestion.
4. **Fractional servings** → allowed in 0.5 steps, minimum 0.5.
5. **Duplicate recipe name** → allowed, with a non-blocking warning.
6. **IndexedDB quota** → warn past 80 % of `navigator.storage.estimate()`;
   call `navigator.storage.persist()` on first launch.
7. **Schema migrations** → use Dexie versions from v1 onwards (`version(1)`),
   so later changes are painless.
8. **Purging tombstones** → on app start, hard-delete records whose `deletedAt`
   is older than 90 days.
9. **Recipe with no ingredients** → allowed. Adding it to a list contributes
   nothing to the list but still counts as a selection for statistics.
10. **Recipe with no quantities at all** → allowed. The servings stepper stays
    visible; scaling is simply a no-op.
11. **Auto-created ingredient duplicating an existing one under another
    spelling** → accepted. The fix is to add that spelling as an alias from the
    catalogue, and `Ranger mes ingrédients` is where it surfaces. Never block
    entry to prevent it.
12. **Empty recipe name** → the only hard validation in the app. `Enregistrer`
    stays disabled; no error message needed.
