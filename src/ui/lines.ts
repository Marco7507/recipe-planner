import type { ShoppingListLine } from '../application/services/shopping-list-view'
import type { AisleId } from '../domain/model/aisle'

/**
 * Groups the shopping lines into the sections the screen draws.
 *
 * The lines arrive sorted by aisle and then alphabetically. Ticked ones sink to
 * the bottom of their own aisle, so what is left to find still reads top to
 * bottom in the order you walk the shop (§8.1).
 */
export function groupByAisle(
  lines: readonly ShoppingListLine[],
): readonly (readonly [AisleId, readonly ShoppingListLine[]])[] {
  const groups = new Map<AisleId, ShoppingListLine[]>()

  for (const line of lines) {
    const bucket = groups.get(line.aisle)

    if (bucket) {
      bucket.push(line)
    } else {
      groups.set(line.aisle, [line])
    }
  }

  for (const bucket of groups.values()) {
    bucket.sort((a, b) => Number(a.isChecked) - Number(b.isChecked))
  }

  return [...groups]
}
