import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { createRecipe, recipeCard } from './support'

/** Flow 4 of SPEC.md §11.5: the life of a recipe in the book. */
test('creates a recipe, edits it, then deletes it', async ({ page }) => {
  await page.goto('/')
  await createRecipe(page, {
    name: 'Tarte du test',
    ingredients: '400 g tomates\n2 oignons',
    steps: 'Couper les tomates.\nCuire la tarte.',
  })

  const ingredients = page.getByTestId(TestId.RecipeIngredient)
  const steps = page.getByTestId(TestId.RecipeStep)
  await expect(ingredients).toHaveCount(2)
  await expect(ingredients.filter({ hasText: 'tomates' })).toContainText('400 g')
  await expect(steps).toHaveCount(2)

  // The form comes back filled with what was saved, not empty.
  await page.getByTestId(TestId.RecipeEdit).click()
  const name = page.getByTestId(TestId.RecipeFormName)
  await expect(name).toHaveValue('Tarte du test')
  await expect(page.getByTestId(TestId.RecipeFormSteps)).toHaveValue(
    'Couper les tomates.\nCuire la tarte.',
  )

  await name.fill('Tarte modifiée')
  await page.getByTestId(TestId.RecipeFormIngredients).fill('600 g tomates\n2 oignons\n3 œufs')
  await page.getByTestId(TestId.RecipeFormMore).click()
  await page.getByTestId(TestId.RecipeFormDuration).fill('45')
  await page.getByTestId(TestId.RecipeFormTag).filter({ hasText: 'Végétarien' }).click()
  await page.getByTestId(TestId.RecipeFormSave).click()

  // Read back after a reload: what matters is what was stored.
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Tarte modifiée')
  await page.reload()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Tarte modifiée')
  await expect(page.getByTestId(TestId.RecipeSummary)).toContainText('45 min')
  await expect(page.getByTestId(TestId.RecipeTag)).toHaveText(['Végétarien'])
  await expect(ingredients).toHaveCount(3)
  await expect(ingredients.filter({ hasText: 'tomates' })).toContainText('600 g')

  await page.getByTestId(TestId.RecipeDelete).click()
  await page.getByTestId(TestId.RecipeDeleteConfirm).click()

  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Recettes')
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()
  await expect(recipeCard(page, 'Tarte modifiée')).toHaveCount(0)

  // The deleted recipe's page is out of the history: it said "no recipe yet",
  // which read as if the whole book had been lost.
  await page.goBack()
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()
})
