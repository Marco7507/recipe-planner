/** Domain-level failures the UI is expected to present, not crash on. */

/**
 * Archiving a list is terminal. The statistics read archived lists as facts —
 * what was actually bought — so editing one after the fact would rewrite
 * history without anybody asking.
 */
export class ArchivedListError extends Error {
  constructor() {
    super('An archived shopping list cannot be changed')
    this.name = 'ArchivedListError'
  }
}

export class IngredientInUseError extends Error {
  readonly recipeNames: readonly string[]

  constructor(recipeNames: readonly string[]) {
    super(`Ingredient is used by ${recipeNames.length} recipe(s)`)
    this.name = 'IngredientInUseError'
    this.recipeNames = recipeNames
  }
}
