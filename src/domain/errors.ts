/** Domain-level failures the UI is expected to present, not crash on. */

export class IngredientInUseError extends Error {
  readonly recipeNames: readonly string[]

  constructor(recipeNames: readonly string[]) {
    super(`Ingredient is used by ${recipeNames.length} recipe(s)`)
    this.name = 'IngredientInUseError'
    this.recipeNames = recipeNames
  }
}
