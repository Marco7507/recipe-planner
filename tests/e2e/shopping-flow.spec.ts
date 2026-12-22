import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'

/** Flow 1 of SPEC.md §11.5, end to end through the real app. */
test('a recipe goes from the book to the shop, and shows up in the statistics', async ({
  page,
}) => {
  await page.goto('/')
  const addRecipe = page.getByTestId(TestId.AddRecipeLink)
  await expect(addRecipe).toBeVisible()
  await expect(addRecipe.getByRole('button')).toHaveCount(0)
  await addRecipe.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Recettes')

  await page.goto('/recipes/new')

  await page.getByTestId(TestId.RecipeFormName).fill('Tarte du test')
  await page.getByTestId(TestId.RecipeFormIngredients).fill('400 g tomates\n2 oignons')
  await page.getByTestId(TestId.RecipeFormSave).click()

  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Tarte du test')

  // The recipe was saved for 2 servings; ask for 3 and the quantities follow.
  await page.getByTestId(TestId.StepperIncrease).click()
  await page.getByTestId(TestId.StepperIncrease).click()
  await expect(page.getByTestId(TestId.StepperValue)).toHaveText('3')

  await page.getByTestId(TestId.RecipeAddToList).click()

  await page.getByTestId(TestId.TabList).click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Liste de courses')

  // 400 g for 2 servings, scaled to 3.
  const tomatoes = page.getByTestId(TestId.ShoppingLine).filter({ hasText: 'tomates' })
  await expect(tomatoes).toContainText('600 g')
  await expect(page.getByTestId(TestId.DishRow).getByTestId(TestId.StepperValue)).toHaveText('3')

  // A plain click, not .check(): the box is driven by the stored list, so it
  // flips once the write has come back round through the subscription.
  await tomatoes.getByTestId(TestId.ShoppingLineToggle).click()
  await expect(page.getByTestId(TestId.ShoppingCounter)).toHaveText('1 / 2 articles')
  await expect(tomatoes.getByTestId(TestId.ShoppingLineToggle)).toBeChecked()

  await page.getByTestId(TestId.CompleteShopping).click()
  await page.getByTestId(TestId.CompleteShoppingConfirm).click()
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()

  await expect(page.getByTestId(TestId.RecentShopping)).toHaveCount(0)
  await page.getByTestId(TestId.TabRecipes).click()
  const recent = page.getByTestId(TestId.RecentShopping)
  await expect(recent.locator('time')).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/)
  const recipe = recent.getByTestId(TestId.RecentShoppingRecipe)
  await expect(recipe).toBeHidden()
  await recent.getByTestId(TestId.RecentShoppingToggle).focus()
  await page.keyboard.press('Enter')
  await expect(recipe).toBeVisible()
  await page.reload()
  await expect(recipe).toBeHidden()
  await recent.getByTestId(TestId.RecentShoppingToggle).tap()
  await expect(recipe).toContainText('Tarte du test')
  await expect(recipe).toContainText('3 portions')
  await recipe.click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Tarte du test')

  await page.getByTestId(TestId.TabSettings).click()
  await page.getByTestId(TestId.SettingsHistory).click()
  await expect(page.getByTestId(TestId.HistoryEntry)).toHaveCount(1)
  await page.getByTestId(TestId.SheetClose).click()

  await page.getByTestId(TestId.TabStats).click()
  const topSelected = page.getByTestId(TestId.StatsTopSelected)
  await expect(topSelected).toContainText('Tarte du test')
  await expect(topSelected).toContainText('1 fois')
})
