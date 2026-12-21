# Architecture

What this codebase is shaped like, why, and what is still wrong with it.

An earlier version of this document listed ten criticisms of the design. Most
have since been fixed; §3 says which, and §4 says what is left and why it is
still there. Keeping the list honest matters more than keeping it short.

---

## 1. The shape

Four layers, dependencies pointing inwards only.

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | Sees                      | Holds                                                 |
| ----------------- | ------------------------- | ----------------------------------------------------- |
| `domain/`         | itself                    | Entities, units, the eight pure services              |
| `application/`    | `domain/`                 | Ports, the six services, read models, the write queue |
| `infrastructure/` | all but `ui/`             | Dexie, canvas, fetch, clock, seeding                  |
| `ui/`             | `application/`, `domain/` | React, French strings, formatting                     |
| `composition/`    | everything                | The one place adapters are instantiated               |

### 1.1 The domain is pure, and that is enforced

No file under `domain/` imports a package. None mentions `Date.now`,
`Math.random`, `window` or `fetch(`. Time, randomness and identity arrive as
arguments or as injected ports.

This is not a style preference. It is what makes the two hardest pieces
testable: the meal generator draws weighted picks and relaxes four constraints
in a fixed order, and with `mulberry32(1)` plus an injected `now` its tests
assert exact menus rather than "returned five things".

**`tests/architecture/layer-dependencies.test.ts` is the guarantee, not the
convention.** It resolves every relative import to a layer and fails the build on
a violation. It has rejected real code twice — a UI file importing the
composition root, and the domain reaching for a package.

### 1.2 The domain computes; the application presents

`aggregateShoppingList` turns recipes and free items into lines with summed
quantities, and stops there. Whether a line is ticked, and what has been added
to it since, is `application/services/shopping-list-view.ts` — a read model.
The rule: if a screen needs it but a rule does not, it is not domain.

### 1.3 Ports mark one boundary, and say intentions

Ten interfaces in `application/ports.ts`. No port mentions a transaction, a
query builder, or a mechanism. `SnapshotStore.replaceAll` says "make the data be
this", not "wipe six tables and write these rows" — and the Dexie adapter
honours it in one transaction, so a failed restore leaves the old data intact.

### Aisle settings

`AppSettings.aisleOrder` holds the active aisle ids in display order.
`aisleNames` holds custom labels for new and renamed aisles. Ingredient and
list references keep stable ids. Built-in ids retain their existing stored
values, and the optional label field is readable as-is from older databases and
backups. Backup format 2 tells older clients that the data may contain custom
aisles.

The catalogue serializes aisle deletion with ingredient assignment and
creation. Deletion checks the live catalogue before writing a single settings
record. Inference uses the fallback aisle when a built-in suggestion is absent.

### 1.4 Reactivity without Dexie in the UI

Dexie's `liveQuery()` already returns `{ subscribe(observer): Subscription }`.
Declaring that shape as a port costs a five-line wrapper per repository and lets
the UI subscribe to a contract. `ui/hooks/use-subscribable.ts` — 30 lines — is
the only bridge to React, and it is tested down to "ignores a value that arrives
after unmount".

### 1.5 Writes are serialised per group of data

Every command is a read-modify-write of a whole aggregate, so two overlapping
commands each read before the other wrote and one change vanished. Commands now
declare the locks they need (`DataLock.ShoppingLists`, `.Recipes`, …) and a
multi-lock command takes them all in one uninterrupted step, so two of them can
never each hold half of what the other waits for.

---

## 2. What it bought

1. **The architecture test.** Cheap, executable, and it rejected real code. Most
   codebases have a wiki page instead.
2. **Injected time and randomness.** The generator's relaxation order and the
   statistics' month boundaries are asserted exactly.
3. **Whole-aggregate persistence.** No half-saved list, and it made the
   concurrency bug a _lost update_ — visible and reproducible — rather than a
   corrupted document.

---

## 3. What was wrong, and what was done about it

| Was                                                                                         | Now                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AggregatedLine` carried `isChecked` and `addedQuantities` — a read model inside the domain | The domain aggregates only; the view is built in `application/services/shopping-list-view.ts`, and the quantity delta became `quantitiesAddedSince` in `units/convert` |
| `checkedKeys` and `checkedSnapshots` were parallel arrays that could disagree               | One `checkedLines` array, with a Dexie v2 upgrade and a test that runs it against a real v1 database                                                                   |
| Nothing pruned ticks whose line had disappeared                                             | The commands that can remove a line drop its tick, ignoring the pantry filter — a hidden line is still a line                                                          |
| `DatabaseMaintenance.clearAll()` stated a mechanism in a set of intent-stating ports        | Replaced by `SnapshotStore`; restore is one atomic `replaceAll`, and a backup now keeps tombstones so a deletion is not resurrected on the next device                 |
| Purging tombstones was an application-level port                                            | An infrastructure function the composition root calls on start-up. Nothing outside that layer knows what a tombstone is                                                |
| Repository suites were factories "so a future adapter inherits them"                        | One implementation never needed a factory. Plain test files, shared fixtures in `tests/support/`                                                                       |
| One global write lock made every command wait behind every other                            | Locks per group of data, with tests for both the serialising and the overlapping                                                                                       |
| "Editing an archived list rewrites history" was unreachable only by accident                | `assertMutable` states it: archiving is terminal                                                                                                                       |
| 500 tests, none of them rendering a component                                               | 53 component tests over the logic the UI actually carries. They found a real defect: the sheet's backdrop and its close button were both announced "Fermer"            |
| `subscribableOf` had no caller but its own test                                             | Deleted                                                                                                                                                                |
| One 598-line file held seven unrelated settings screens                                     | One file per sheet; the Liste screen and the edit screen gave up their sub-components too                                                                              |

---

## 4. What is still wrong

### 4.1 The layering still rests on a hypothesis

The whole structure exists so that replacing local storage with a synced backend
stays an infrastructure change. That backend does not exist. If it never
arrives, the ports and the container were overhead — the same app could call
Dexie from React hooks and be materially smaller.

I would still make the same call, but for a narrower reason than "clean
architecture": the domain purity is what makes the generator and the statistics
testable, and those are the only two places where a bug would be invisible. The
repository ports are the speculative half, and they remain speculative.

What the refactor did do is stop paying for parts nobody used: two ports and
three port methods are gone, and the surface is now nine interfaces (ten since the
recipe catalogue of SPEC §5.11, which does have a second implementation in sight).

### 4.2 The reactive contract is still hand-rolled

`combineLatest` and `mapSubscribable` are sixty lines that do less than RxJS: no
completion, no error recovery, no scheduler. The surface was trimmed to what the
services call, and every emission rule is tested, but hand-rolled reactive code
is where subtle bugs live.

The alternative — depending on RxJS — is refused by a rule of my own making:
`application/` imports no package. That rule is arguably too strict for a pure,
well-tested library. The line I hold: if this file ever needs a third operator,
the rule should be revisited rather than the operator written.

### 4.3 There is still no event log

A list's `recipeEntries` are the selections; nothing records them separately.
The latest-shopping recipe view joins those archived entries with the live
recipe catalogue, so it works for existing archives without a schema change.
The repository commits the archived list, its replacement and any cook logs
in a single IndexedDB transaction. The application queue alone does not provide
rollback.
Archived lists are now immutable, so the worst consequence is gone, but two
remain and both are deliberate:

- A list that is never completed never happened. That is what "count it when you
  have actually been shopping" means, and it is what the app was asked for.
- Deleting an archived list deletes the history it carried.

An append-only selection log would be strictly more faithful, at the cost of a
table nothing else needs. At this size it is not worth it; at ten years of
history it would be.

### 4.4 Enums are not erasable syntax

They emit a runtime object, so this code cannot be stripped by
`--erasableSyntaxOnly` or run under Node's native type stripping, and the bundle
carries about a kilobyte of enum objects. In exchange, `Aisle.Produce` says what
it means at every call site and the sub-types (`MassUnit`, `FamilyTag`) still
carry their guarantees as types over the enum's members.

For an app shipped as a bundle the runtime cost is irrelevant. For a library I
would have argued the other way.

### 4.5 The UI is tested at two levels, not three

There are component tests for the pieces that carry logic and end-to-end flows
for the journeys. There is nothing in between — no test renders a full screen
against real services. The seam is deliberate (component tests stub services,
e2e uses the real app), but a bug that lives exactly in the wiring between a
screen and a service is caught only by the five e2e flows.

### 4.6 `parse-quick-add` and `infer-aisle` are big tables

471 lines of aisle keywords and 320 lines of unit spellings. They are data, they
are tested, and they read fine — but they are data living in TypeScript because
that is where the type checker can see them. If a third language ever appears,
they belong in the seed files, not in the domain.
