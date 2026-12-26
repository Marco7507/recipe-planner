import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'

/** Flow 2 of SPEC.md §11.5: locked cards survive a reroll. */
test('generates five dishes, keeps the two locked ones through a reroll', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId(TestId.GenerateDishes).click()

  // Opening the sheet draws the menu: there is nothing to press first.
  const cards = page.getByTestId(TestId.GeneratedDish)
  await expect(cards).toHaveCount(5)

  // Not the first ones: a locked card also keeps its place.
  await cards.nth(1).getByTestId(TestId.GeneratedDishLock).click()
  await cards.nth(3).getByTestId(TestId.GeneratedDishLock).click()

  const locked = [
    (await cards.nth(1).textContent()) ?? '',
    (await cards.nth(3).textContent()) ?? '',
  ]

  await page.getByTestId(TestId.GenerationRerollAll).click()
  await expect(cards).toHaveCount(5)

  expect(await cards.nth(1).textContent()).toBe(locked[0])
  expect(await cards.nth(3).textContent()).toBe(locked[1])

  await page.getByTestId(TestId.GenerationCommit).click()

  // The dishes section carries the count as a badge next to its title.
  await expect(page.getByTestId(TestId.DishesToggle)).toHaveText(/^Plats\s*5$/)
})
