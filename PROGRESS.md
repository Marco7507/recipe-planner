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

- [ ] 1. `domain/model/`: `aisle.ts`, `identifiers.ts`, `tag.ts`, `ingredient.ts`,
      `recipe.ts`, `shopping-list.ts`, `cook-log.ts`, `app-settings.ts`.
- [ ] 2. `domain/units/normalize.ts` — locale-free normalisation (§8 table, left column).
- [ ] 3. `domain/services/infer-aisle.ts` — keyword table, §5.7.
- [ ] 4. `domain/services/parse-quick-add.ts` — §5.7 table, vague quantifiers → `null`.
- [ ] 5. `domain/services/parse-ingredient-lines.ts` — multiline block, §5.7.
- [ ] 6. `domain/services/aggregate-shopping-list.ts` — §5.5, incl. `hasUnspecifiedQuantity`
      and stable line keys.
- [ ] 7. `domain/services/random.ts` (`mulberry32`) + `generate-meal-selection.ts` — §5.6,
      including the exact relaxation order.
- [ ] 8. `domain/services/parse-recipe-document.ts` + 4 HTML fixtures in `tests/fixtures/` — §5.8.
- [ ] 9. `domain/services/find-cookable-recipes.ts` — §5.9.
- [ ] 10. `domain/services/compute-statistics.ts` — §5.10, the six outputs.

## Application (SPEC §6)

- [ ] 11. `application/ports/` — all ports of §6.1, plus `subscribable.ts`.
- [ ] 12. `application/reactive/combine.ts` — `combineLatest`, tested.
- [ ] 13. `infrastructure/persistence/memory/` — in-memory adapter per repository port.
- [ ] 14. `tests/contract/` — one contract suite per repository port, green on the
      in-memory implementations (§11.3).
- [ ] 15. `infrastructure/persistence/dexie/` — `database.ts`, `records.ts`,
      `mappers.ts`, one adapter per port. **The same contract suites must pass on
      Dexie via `fake-indexeddb`.** Round-trip tests for every mapper (§11.5).
- [ ] 16. `application/use-cases/` — every use case of §6.2, tested against the
      in-memory adapters with `FixedClock`, `SequentialIdGenerator`, seeded random (§11.4).
- [ ] 17. `application/read-models/` — shopping list, recipe catalog, statistics.
- [ ] 18. `infrastructure/system/`, `media/`, `http/`, `backup/` — clock, id generator,
      random source, `CanvasImageProcessor`, `ProxyDocumentFetcher`, backup gateway.
- [ ] 19. `composition/container.ts` + `container-context.tsx`, wired in `src/main.tsx`.

## Data

- [ ] 20. `seed-data/ingredients.json` — ~200 French ingredients (§9), and
      `seed-data/recipes.json` — ~28 recipes meeting the §9 coverage requirement
      (≥2 recipes per `family:*` tag, so the generator's diversity constraint is
      genuinely testable). Plus `infrastructure/seed/seed-database.ts`.

## UI (SPEC §8 — obey §1.1 throughout)

- [ ] 21. Shell: Tailwind wiring, bottom tab bar with safe-area insets, routes,
      `ui/i18n/fr.ts`, `ui/format/` (quantity, unit, aisle, tag, date) with tests
      for the §8 rendering table.
- [ ] 22. `ui/hooks/use-subscribable.ts` — the only bridge between `Subscribable` and React.
- [ ] 23. Liste (§8.1) + generation sheet (§8.2).
- [ ] 24. Recettes list, detail, edit / new (§8.3) — name is the only required field.
- [ ] 25. Cook mode (§8.4) — wake lock, timers, vibration.
- [ ] 26. Stats (§8.5).
- [ ] 27. Réglages (§8.6) — aisle order, pantry, catalogue, "Ranger mes ingrédients",
      cookable recipes, list history, JSON export/import, proxy URL.

## Finishing

- [ ] 28. PWA: manifest, icons (192/512/maskable), Workbox precache, update banner (§10).
      Verify the app works in airplane mode.
- [ ] 29. `worker/` — import proxy source and `wrangler.toml`. **Do not deploy**:
      deployment needs interactive Cloudflare auth. Leave it for the user.
- [ ] 30. Playwright: the three flows of §11.6.
- [ ] 31. Final `npm run verify && npm run test:e2e`. Write a build report at the
      bottom of this file: what was completed, what was skipped and why.

## Blockers

_Append anything that could not be completed, with the reason. Then continue
with the next independent step rather than stopping._
