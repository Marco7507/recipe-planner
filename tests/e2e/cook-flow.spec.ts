import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { createRecipe } from './support'

/** Flow 6 of SPEC.md §11.5: cooking a recipe step by step, and keeping track of it. */
test('follows a recipe in cook mode and records that it was cooked', async ({ page }) => {
  await page.goto('/')
  await createRecipe(page, {
    name: 'Soupe du test',
    ingredients: '500 g carottes',
    steps: 'Éplucher les carottes.\nCuire à l’eau.\nMixer.',
  })

  await page.getByTestId(TestId.RecipeCook).click()
  const progress = page.getByTestId(TestId.CookProgress)
  const step = page.getByTestId(TestId.CookStep)
  const next = page.getByTestId(TestId.CookNext)

  await expect(progress).toHaveText('Étape 1 / 3')
  await expect(step).toHaveText('Éplucher les carottes.')
  await expect(page.getByTestId(TestId.CookPrevious)).toBeDisabled()

  await next.click()
  await expect(step).toHaveText('Cuire à l’eau.')
  await page.getByTestId(TestId.CookPrevious).click()
  await expect(step).toHaveText('Éplucher les carottes.')

  await next.click()
  await expect(step).toHaveText('Cuire à l’eau.')
  await next.click()
  await expect(step).toHaveText('Mixer.')
  await expect(progress).toHaveText('Étape 3 / 3')

  await page.getByTestId(TestId.CookFinish).click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Soupe du test')

  await page.getByTestId(TestId.RecipeLogCooking).click()
  await page.getByTestId(TestId.RecipeRating).filter({ hasText: 'Excellent' }).click()

  // The sheet covers the tab bar until it is gone.
  await expect(page.getByTestId(TestId.RecipeRating)).toHaveCount(0)
  await page.getByTestId(TestId.TabStats).click()
  const cooked = page.getByTestId(TestId.StatsLastCooked)
  await expect(cooked).toContainText('Soupe du test')
  await expect(cooked).toContainText("aujourd'hui")
})
