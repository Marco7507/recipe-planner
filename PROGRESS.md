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
- [ ] 5. `domain/services/parse-ingredient-lines.ts` — multiline block, §5.7.
- [ ] 6. `domain/services/aggregate-shopping-list.ts` — §5.5, incl. `hasUnspecifiedQuantity`
      and stable line keys.
- [ ] 7. `domain/services/random.ts` (`mulberry32`) + `generate-meal-selection.ts` — §5.6,
      including the exact relaxation order.
- [ ] 8. `domain/services/parse-recipe-document.ts` + 4 HTML fixtures in `tests/fixtures/` — §5.8.
- [ ] 9. `domain/services/find-cookable-recipes.ts` — §5.9.
- [ ] 10. `domain/services/compute-statistics.ts` — §5.10, the six outputs.

## Application (SPEC §6)

Read **SPEC §2.3 (Proportionality)** before starting this section. It lists what
this layer deliberately does *not* build: no in-memory duplicate repositories,
no persistence record types, no mappers, no one-file-per-use-case, no separate
read-model layer. Prefer the version with fewer files.

- [ ] 11. `application/ports.ts` — every port interface in one file (§6.1).
      `application/reactive.ts` — `Subscribable` helpers and `combineLatest`, tested.
- [ ] 12. `infrastructure/dexie/` — `database.ts` plus one repository per aggregate.
      **Domain entities are stored as-is**: no record types, no mappers (§6.3).
      Timestamps stay `number`; never put a `Date`, `Map` or `Set` in an entity.
- [ ] 13. `tests/repositories/` — one reusable suite **factory** per repository
      port, run against the Dexie adapters on `fake-indexeddb` (§11.3). Factory
      shape so a future remote adapter inherits these acceptance criteria; do not
      write a second implementation today.
- [ ] 14. `infrastructure/system.ts` — `SystemClock`, `CryptoIdGenerator`,
      `WebCryptoRandomSource`. Plus `proxy-document-fetcher.ts`,
      `image-compression.ts` (a plain module, not a port) and `seed-database.ts`.
- [ ] 15. `application/services/` — the six services of §6.2, each a factory
      taking its ports explicitly. Tested against the Dexie adapters on
      `fake-indexeddb` with `FixedClock`, `SequentialIdGenerator` and a seeded
      `RandomSource`, fresh database per test (§11.4). The `observe*` methods are
      the read models — there is no separate read-model layer.
- [ ] 16. `composition/container.ts` — one function returning one object literal,
      plus `container-context.tsx`, wired in `src/main.tsx`.

## Data

- [ ] 17. `seed-data/ingredients.json` — ~200 French ingredients (§9), and
      `seed-data/recipes.json` — ~28 recipes meeting the §9 coverage requirement
      (≥2 recipes per `family:*` tag, so the generator's diversity constraint is
      genuinely testable). Plus `infrastructure/seed/seed-database.ts`.

## UI (SPEC §8 — obey §1.1 throughout)

- [ ] 18. Shell: Tailwind wiring, bottom tab bar with safe-area insets, routes,
      `ui/i18n/fr.ts`, `ui/format/` (quantity, unit, aisle, tag, date) with tests
      for the §8 rendering table.
- [ ] 19. `ui/hooks/use-subscribable.ts` — the only bridge between `Subscribable` and React.
- [ ] 20. Liste (§8.1) + generation sheet (§8.2).
- [ ] 21. Recettes list, detail, edit / new (§8.3) — name is the only required field.
- [ ] 22. Cook mode (§8.4) — wake lock, timers, vibration.
- [ ] 23. Stats (§8.5).
- [ ] 24. Réglages (§8.6) — aisle order, pantry, catalogue, "Ranger mes ingrédients",
      cookable recipes, list history, JSON export/import, proxy URL.

## Finishing

- [ ] 25. PWA: manifest, icons (192/512/maskable), Workbox precache, update banner (§10).
      Verify the app works in airplane mode.
- [ ] 26. `worker/` — import proxy source and `wrangler.toml`. **Do not deploy**:
      deployment needs interactive Cloudflare auth. Leave it for the user.
- [ ] 27. Playwright: the three flows of §11.5.
- [ ] 28. Final `npm run verify && npm run test:e2e`. Write a build report at the
      bottom of this file: what was completed, what was skipped and why.

## Blockers

_Append anything that could not be completed, with the reason. Then continue
with the next independent step rather than stopping._
