import { expect, type Page } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'

/** Steps several flows start with. Each test runs on its own freshly seeded database. */

export interface RecipeFields {
  readonly name: string
  readonly ingredients: string
  readonly steps?: string
}

/** Fills the form from the Recettes tab, saves, and waits for the recipe's page. */
export async function createRecipe(page: Page, recipe: RecipeFields): Promise<void> {
  await page.getByTestId(TestId.TabRecipes).click()
  await page.getByTestId(TestId.RecipeMenuToggle).click()
  await page.getByTestId(TestId.RecipeMenuNew).click()

  await page.getByTestId(TestId.RecipeFormName).fill(recipe.name)
  await page.getByTestId(TestId.RecipeFormIngredients).fill(recipe.ingredients)

  if (recipe.steps !== undefined) {
    await page.getByTestId(TestId.RecipeFormSteps).fill(recipe.steps)
  }

  await page.getByTestId(TestId.RecipeFormSave).click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText(recipe.name)
}

/** The card of one recipe in the Recettes tab. */
export function recipeCard(page: Page, name: string) {
  return page.getByTestId(TestId.RecipeCard).filter({ hasText: name })
}
