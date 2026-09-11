# Architecture

What this codebase is shaped like, why, and where that shape is wrong.

The second half matters more than the first. Every structural decision here was
made against **one hypothesis**: that local storage will one day be replaced by
an authenticated, synced backend. That hypothesis is not yet a fact, and most of
the criticism below follows from taking it seriously.

---

## 1. The shape

Four layers, dependencies pointing inwards only.

```
ui  ──────────►  application  ──────────►  domain
                      ▲                       ▲
composition ──────────┴── infrastructure ─────┘
```

| Layer             | Sees                      | Holds                                                   |
| ----------------- | ------------------------- | ------------------------------------------------------- |
| `domain/`         | itself                    | Entities, units, the eight pure services                |
| `application/`    | `domain/`                 | Port interfaces, the six services, the reactive helpers |
| `infrastructure/` | all but `ui/`             | Dexie, canvas, fetch, clock, seeding                    |
| `ui/`             | `application/`, `domain/` | React, French strings, formatting                       |
| `composition/`    | everything                | The one place adapters are instantiated                 |

### 1.1 The domain is pure, and that is enforced

No file under `domain/` imports a package. None of them mentions `Date.now`,
`Math.random`, `window` or `fetch(`. Time, randomness and identity arrive as
arguments or as injected ports.

This is not a style preference, it is what makes the two hardest pieces
testable. The meal generator draws weighted random picks and relaxes four
constraints in a fixed order; with `mulberry32(1)` and an injected `now`, its
30 tests assert exact outcomes instead of "returns five things". The statistics
compute calendar months; with an injected clock they assert exact series.

**`tests/architecture/layer-dependencies.test.ts` is the guarantee, not the
convention.** It resolves every relative import to a layer and fails the build
on a violation. It has rejected real code twice during this build — once when a
UI file imported the composition root, once when the domain reached for a
package. A convention that is not executable is a comment.

### 1.2 Ports mark one boundary

`application/ports.ts` declares eleven interfaces in one file. Repositories,
`Clock`, `IdGenerator`, `RandomSource`, `PhotoStore`, `DocumentFetcher`,
`DatabaseMaintenance`, and the `Subscribable` contract.

No port mentions a transaction, a query builder, or anything that smells of a
particular database. `ShoppingList` is persisted whole, so atomicity stays
inside the adapter.

### 1.3 Reactivity without Dexie in the UI

Dexie's `liveQuery()` already returns `{ subscribe(observer): Subscription }`.
Declaring that shape as a port costs a five-line wrapper per repository and
means the UI subscribes to a contract instead of to a database.
`ui/hooks/use-subscribable.ts` — 30 lines — is the only bridge to React.

### 1.4 Writes are serialised

`application/task-queue.ts` is a single promise chain every writing service runs
its commands through. Every command is a read-modify-write of a whole aggregate,
so two overlapping commands each read before the other wrote, and one change
vanished. An end-to-end test found this by typing two items quickly.

---

## 2. Where this is wrong

### 2.1 The whole layering rests on a hypothesis that may never pay out

This is a single-user, offline, local-first app. If the synced backend never
arrives, then `application/ports.ts`, the six service factories, the
`Subscribable` contract and the container are all pure overhead. The same app
could be written with Dexie's React hooks calling `db.recipes` directly from
components, and it would be perhaps 40% less code.

What the layering costs, concretely:

- Adding one field to a recipe touches the entity, the service, the UI — but so
  would any design. Fine.
- Adding one _operation_ touches a port, an adapter, a service, a test suite,
  and the container. That is four files of ceremony around one function.
- The indirection is not free to read: finding where "add a recipe to the list"
  actually writes to IndexedDB takes three hops.

I would still make the same call, for one reason that is not "clean
architecture": the domain purity is what let the generator and the statistics be
tested exactly, and those are the only two parts of this app where a bug would
be invisible. But I would not defend the _repository ports_ on the same grounds.
They are the speculative half.

### 2.2 The repository suites are textbook YAGNI

`tests/repositories/*.suite.ts` are factories taking a repository constructor,
so "a future remote adapter inherits its acceptance criteria for free". There is
exactly one implementation. The factory shape costs a few lines today and buys
nothing until a second adapter exists — which is the definition of speculative
generality. It is cheap speculation, but it is speculation.

### 2.3 `DatabaseMaintenance` is a leak in an otherwise clean port set

Every other port states an intent: `getActive`, `findByIngredient`,
`softDelete`. `DatabaseMaintenance.clearAll()` states a _mechanism_ — wipe the
database — and `purgeTombstones(before)` assumes tombstones are a storage
concept the application knows about. Both exist because backup restore and the
90-day purge belong to no aggregate.

A better shape: `backup-service` owning a `replaceEverything(backup)` port
method, and the purge living entirely inside the Dexie adapter, triggered on
open. I left it as it is because moving it would have meant a bigger port
surface for the same behaviour, but the criticism stands.

### 2.4 The write queue is a blunt instrument

One global lock serialises every write in the app. It is correct, and it is
about fifteen lines. It is also pessimistic: a slow write to the recipe book
blocks an unrelated tick on the shopping list.

The reason it is a global lock rather than something finer is the rule "no port
exposes a transaction". Having refused transactions at the boundary, the
application layer had nowhere to put concurrency control except in front of
everything. The honest alternatives:

- **Optimistic concurrency**: every aggregate already carries `updatedAt`; a
  `save` could refuse a write whose base version moved and let the caller retry.
  More correct under real concurrency, more code, and it needs a conflict story
  in the UI.
- **Per-aggregate locks**: the same queue keyed by aggregate id. Ten more lines,
  removes the false contention. This is what I would do next.

At single-user scale the global lock is invisible, which is why it stayed.

### 2.5 The reactive contract is a small, hand-rolled slice of RxJS

`combineLatest` is 60 lines and deliberately does less than the real one: no
completion, no error recovery, no backpressure, no scheduler. Hand-rolled
reactive code is where subtle bugs live, and the tests for it (emission order,
late subscriber, unsubscribe, error propagation) exist precisely because I do
not trust it by inspection.

The alternative — depending on RxJS — was rejected because the architecture
forbids `application/` from importing a package at all. That rule is mine, and
it is arguably too strict: a pure, well-tested library is not a technology
choice in the way Dexie is. If the reactive layer grows one more operator, I
would revisit the rule rather than write the operator.

### 2.6 `AggregatedLine` is a read model that drifted into the domain

`aggregateShoppingList` is a pure function in `domain/services/`. Over the
build it grew `isChecked` and `addedQuantities` — two fields that exist purely
so the UI does not have to cross-reference the list itself. They are not
business rules; they are convenience for one screen.

The tidy version keeps the domain returning aggregation only, and has the
application service decorate it. I merged them because the alternative was a
second pass over the same lines in the service for no behavioural gain — a
defensible trade, but the domain is now slightly less pure than it claims.

### 2.7 `checkedSnapshots` stores derived data

The "+200 g" badge needs to know what a line held when it was ticked. The spec's
entity had nowhere to put that, so `ShoppingList` gained an array of snapshots.

Storing derived data is a standing invitation to staleness: a snapshot for a
line key that no longer exists is dead weight, and nothing prunes it today. The
alternative — recording a tick _timestamp_ and recomputing from `addedAt`
provenance — keeps only facts, but silently misses the case where an existing
recipe's servings change. I picked the version that is right more often and
accepted the garbage.

### 2.8 Statistics have no event log, by design and at a price

A list's `recipeEntries` _are_ the selections; there is no event table. This is
elegant — one source of truth, nothing to keep in sync — and it has two real
consequences:

- Editing an archived list rewrites history.
- A list that is never completed never happened. (That is now deliberate: a
  dish you may still remove has not been chosen. But it does mean the
  statistics disagree with what you remember doing.)

An append-only `selection` event log would be strictly more faithful, at the
cost of a table nothing else needs.

### 2.9 Enums

Unions of string literals became enums, on request. The trade is real in both
directions:

- **Gained**: `Aisle.Produce` at every call site instead of `'produce'`, one
  declaration to read, a natural home for per-member documentation, and no risk
  of a typo'd literal type-checking as a different valid value elsewhere.
- **Lost**: enums are not erasable syntax. They emit a runtime object, so this
  code can no longer be stripped by TypeScript's `--erasableSyntaxOnly` or run
  under Node's native type stripping, and the bundle carries ~1 KB of enum
  objects. A union costs nothing at runtime.
- **Kept anyway**: `MassUnit`, `VolumeUnit`, `CountUnit`, `FamilyTag` and
  friends are still _types over the enum's members_ — `Unit.Gram | Unit.Kilogram`
  — because they carry a real guarantee that a single flat enum would throw
  away: a function taking a `MassUnit` still refuses a teaspoon.

For an app that ships as a bundle, the runtime cost is irrelevant and the
readability is real. For a library, I would have argued the other way.

### 2.10 The UI has no unit tests

513 tests, and not one renders a component. The Playwright flows cover the three
journeys that matter, and `ui/format/` is unit-tested, but the UI is now the
largest part of the codebase and its logic — the autocomplete ranking, the
aisle grouping, the edit form's "which source of truth wins" rule — is asserted
only indirectly.

That is the biggest genuine gap in the test suite. The reason is proportion, not
principle: each component test needs a container, a subscription and a DOM, and
the flows caught every regression so far. It is a bet, and it could lose.

---

## 3. What it actually bought

Three things paid for themselves during this build, and they are worth separating
from the parts that did not:

1. **The architecture test.** Cheap, executable, and it rejected real code. Every
   codebase with layering rules should have one; most have a wiki page instead.
2. **Injected time and randomness.** The generator's relaxation order and the
   statistics' month boundaries are asserted exactly. Without injection those
   tests would be "it returned something", which is how that kind of bug ships.
3. **Whole-aggregate persistence.** No partial writes means no half-saved list,
   and it made the concurrency bug a _lost update_ — visible, reproducible,
   fixable in one place — rather than a corrupted document.

And one thing that has not been paid for yet: the ports. They are an option on a
future that may not arrive. The option is cheap, the premium is real, and it is
honest to call it what it is.
