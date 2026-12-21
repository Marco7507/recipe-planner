# Recipe Planner

An installable, offline-first PWA to keep a recipe book, build a shopping list
from recipes and from free text, draw a random selection of dishes, and see what
you actually cook.

Single user, no account, no server: everything lives in IndexedDB on the device.
The interface is French; the codebase is English.

## Quick start

```sh
npm install
npm run dev
```

Then open the URL Vite prints. On first launch the app seeds itself with 269
French ingredients and 29 everyday recipes, so there is something to look at
immediately.

## Scripts

| Script               | What it does                                                               |
| -------------------- | -------------------------------------------------------------------------- |
| `npm run dev`        | Vite dev server                                                            |
| `npm run build`      | Production build into `dist/`                                              |
| `npm run preview`    | Serve the production build locally                                         |
| `npm run typecheck`  | `tsc --noEmit`                                                             |
| `npm run lint`       | ESLint                                                                     |
| `npm run format`     | Prettier, in place                                                         |
| `npm test`           | Vitest, once                                                               |
| `npm run test:watch` | Vitest, watching                                                           |
| `npm run verify`     | typecheck → lint → test → build. **The gate: never commit with this red.** |
| `npm run test:e2e`   | Playwright, mobile viewport (needs `npx playwright install chromium` once) |

GitHub CI runs the same verification and mobile Playwright suite on pull
requests and pushes to `main`. See [the handoff checklist](AGENTS.md#before-handing-back-a-change).

## What it does

- **Liste** — a sticky quick-add field that parses as you type (`2 kg pommes de
terre` → `2 kg · Pommes de terre · Fruits & légumes`), lines grouped under
  sticky aisle headers in your store's order, tap to tick, delete with undo,
  and provenance per line: which recipe put this here.
- **Recettes** — search by name _or by ingredient_, tag and preparation-time
  filters (kept when you come back from a recipe), a detail screen
  whose quantities scale live with the servings stepper, and a full-screen cook
  mode that keeps the screen awake and offers a timer when a step mentions one.
  **Dernières courses** links back to the recipes from the last completed
  shopping list with dishes, with the selected servings. **Découvrir**, beside
  your own recipes, searches 411 chef recipes shipped with the app (METRO, open
  licence) with the same filters, offline too: a heart adds one to your book
  (with « Annuler »), and its page shows the ingredients scaled to your
  servings with the aisle each will go to, ready to put on the list.
- **Stats** — most-selected dishes, never-cooked ones, what you have not cooked
  in a while, diet split, monthly diversity, most-bought ingredients.
  Recipes can be imported one at a time from a page, or several at once from
  plain text.
- **Réglages** — add, rename, delete and reorder aisles, manage pantry staples
  with a search field and an **Ajouter** button, edit the ingredient catalogue,
  tidy auto-filed ingredients with the option to skip an item until the next
  session, check what you can cook, review past lists, and export a full JSON
  backup with photos.

Two ideas drive the whole thing:

**The app never asks for more than you know.** A recipe needs only a name. Quantities are optional per line — `tomates` is a complete
ingredient. Typing an unknown ingredient creates it on the spot with a guessed
aisle, no dialog, no confirmation; tidying up is offered later and is never a
nag.

**Nothing outside `src/infrastructure/` and `src/composition/` knows the data is
in Dexie.** Swapping local storage for an authenticated synced backend is meant
to be an infrastructure-only change.

## How it is built

| Concern     | Choice                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------- |
| Build       | Vite 8, TypeScript 6 (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| UI          | React 19, React Router 8, Tailwind CSS v4                                                 |
| Persistence | Dexie 4 over IndexedDB — infrastructure only                                              |
| PWA         | `vite-plugin-pwa` (Workbox), new versions offered by a banner                             |
| Tests       | Vitest, `fake-indexeddb`, Playwright                                                      |

Four layers, dependencies pointing inwards only:

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | May import from                  | Contains                                                                                                   |
| ----------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `domain/`         | `domain/` only                   | Entities and pure business logic. No `Date.now`, no `Math.random`, no browser. Every input is an argument. |
| `application/`    | `application/`, `domain/`        | Port interfaces, services, read models                                                                     |
| `infrastructure/` | all but `ui/`                    | Dexie, canvas, fetch, clock                                                                                |
| `ui/`             | `ui/`, `application/`, `domain/` | React, French strings, formatting                                                                          |
| `composition/`    | everything                       | The only place concrete adapters are wired                                                                 |

**This is machine-checked.** `tests/architecture/layer-dependencies.test.ts`
walks every file under `src/`, resolves each relative import to a layer and
fails the build on a violation. It also fails if the domain so much as mentions
`Date.now`, `Math.random`, `window` or `fetch(`. It has already rejected code
written during this build — when it fails, the change is wrong, not the test.

Time, randomness and identity are injected ports, which is what makes the meal
generator and the statistics deterministic under test.

### Layout

```
src/
  domain/          model, units, services — pure, exhaustively tested
  application/     ports.ts, reactive.ts, task-queue.ts, services/, app-services.ts
  infrastructure/  dexie/, system.ts, proxy-document-fetcher.ts, seed/
  composition/     container.ts — one function, one object literal
  ui/              app.tsx, routes/, components/, hooks/, format/, i18n/fr.ts
seed-data/         ingredients.json, recipes.json
worker/            import proxy (not deployed)
tests/             architecture/, repositories/, services/, ui/, support/, fixtures/, e2e/
```

## Testing

Unit, component and integration tests (Vitest), plus 5 Playwright specs on a
phone viewport. `npm run verify` runs all but the Playwright ones.

- **Domain** — covered exhaustively, including every row of the parsing and
  formatting tables, the generator's exact constraint-relaxation order, and the
  shopping-list aggregation edge cases.
- **Repositories** — the Dexie adapters on `fake-indexeddb`, a fresh database
  per test, including the schema upgrade and the atomicity of a restore.
- **Services** — tested against those same adapters with a fixed clock,
  sequential ids and a seeded random source.
- **Components** — the UI logic worth asserting: the quick-add field's ranking
  and preview, the bridge to React, the shopping lines, the sheet and the
  stepper. Animations are switched off, since an assertion should not race a
  spring.
- **End to end** — the three flows of the spec, plus a boot/seed smoke test and
  one that cuts the network to prove the app works in airplane mode.

## Your data

It lives in IndexedDB, on the device, and nowhere else. There is no sync and no
backup but the one you take: **Réglages → Sauvegarde → Exporter en JSON** writes
everything, photos included. Importing replaces what is there, after telling you
exactly what the file holds.

Soft deletes and `updatedAt` are recorded on every aggregate from day one —
they are the one thing that cannot be retrofitted once a sync layer exists.

## Importing a recipe from the web

Two paths, and the second always works:

- **Paste** — copy a recipe page's source into _Coller une recette_. Offline, no
  setup. The page's JSON-LD is parsed; there is no CSS scraping fallback,
  because that breaks on every site redesign.
- **URL** — needs the small Cloudflare Worker in `worker/`, since CORS stops a
  static app from fetching a third-party page itself. It is **not deployed by
  default**; see [`worker/README.md`](worker/README.md), then paste its URL into
  _Réglages → Proxy d'import_.

Either way the result pre-fills the edit form. A parsed recipe is never written
straight to the database.

**Several at once** — _Importer plusieurs recettes_ takes plain text, pasted or
from a `.txt` / `.md` file: each recipe starts with `# Name`, optionally followed
by servings and time (`4 personnes · 1 h 20`), its ingredients one per line, and
its steps (after an `Étapes` heading, or as the next paragraph). The recipes
found are listed for review — those already in the book start unticked — and
only the ticked ones are saved.

## Deployment

`npm run build` produces a static `dist/` — host it anywhere (Cloudflare Pages,
Vercel, Netlify, a bucket). No server, no environment variables, no database.

## Documentation

- [`AGENTS.md`](AGENTS.md) — everything an AI coding agent (or a new
  contributor) needs: commands, rules, architecture, decisions. `CLAUDE.md` and
  `GEMINI.md` only point to it.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — how the code is shaped, why, and a
  frank list of where that shape is wrong.
- [`SPEC.md`](SPEC.md) — the product and technical specification; code comments
  cite it by section (`§8.6`).
