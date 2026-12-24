import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { openTab, recipeCard, screenTitle } from './support'

/** Flow 5 of SPEC.md §11.5: from "what do I feel like?" to the shopping list. */
test('finds a recipe by search and filters, and adds it to the list', async ({ page }) => {
  await page.goto('/recipes')

  const cards = page.getByTestId(TestId.RecipeCard)
  const search = page.getByTestId(TestId.RecipeSearch)
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  await search.fill('salade')
  await expect(recipeCard(page, 'Salade de lentilles')).toBeVisible()
  await expect(recipeCard(page, 'Salade César')).toBeVisible()
  await expect(recipeCard(page, 'Gratin dauphinois')).toHaveCount(0)

  await page.getByTestId(TestId.FiltersOpen).click()
  await page.getByTestId(TestId.FilterDuration).filter({ hasText: '30 min' }).click()
  await page.getByTestId(TestId.FilterTag).filter({ hasText: 'Végétarien' }).click()
  await page.getByTestId(TestId.FiltersApply).click()

  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Salade de lentilles')

  // Back from a recipe returns to the same search, not to the whole book.
  await page.getByTestId(TestId.RecipeCardLink).click()
  await expect(screenTitle(page)).toHaveText('Salade de lentilles')
  await page.goBack()
  await expect(search).toHaveValue('salade')
  await expect(cards).toHaveCount(1)

  await page.getByTestId(TestId.RecipeCardAdd).click()
  await expect(page.getByTestId(TestId.TabListBadge)).toHaveText('1')

  await page.getByTestId(TestId.FiltersClear).click()
  await search.fill('')
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  await openTab(page, TestId.TabList)
  await expect(page.getByTestId(TestId.TabListBadge)).toHaveCount(0)
  await expect(page.getByTestId(TestId.DishRow)).toHaveCount(1)
  await expect(page.getByTestId(TestId.DishRow)).toContainText('Salade de lentilles')
  await expect(
    page.getByTestId(TestId.ShoppingLine).filter({ hasText: 'lentilles' }).first(),
  ).toBeVisible()
})
