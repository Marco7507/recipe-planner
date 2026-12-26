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

/** Only a real layout shows this: the floating button used to sit on the last card's own « + ». */
test('leaves the last recipe clear of the floating button', async ({ page }) => {
  await page.goto('/recipes')

  const lastAdd = page.getByTestId(TestId.RecipeCard).last().getByTestId(TestId.RecipeCardAdd)
  const floating = page.getByTestId(TestId.RecipeMenuToggle)
  await expect(lastAdd).toBeAttached()

  // As far down as the book goes: there is no scrolling the card any higher.
  // Asked again each time, because the cards settle after they appear.
  await expect(async () => {
    await lastAdd.evaluate((button) => {
      for (let box = button.parentElement; box; box = box.parentElement) {
        box.scrollTop = box.scrollHeight
      }
    })

    const add = (await lastAdd.boundingBox())!
    const fab = (await floating.boundingBox())!
    expect(add.y + add.height).toBeLessThanOrEqual(fab.y)
  }).toPass({ timeout: 5_000 })

  await lastAdd.click()
  await expect(page.getByTestId(TestId.TabListBadge)).toHaveText('1')
})
