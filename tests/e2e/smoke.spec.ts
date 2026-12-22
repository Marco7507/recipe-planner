import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { recipeCard } from './support'

/** The app must boot, seed itself and render — offline, on a phone. */
test('boots, seeds and navigates between the four tabs', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })

  await page.goto('/')
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Liste de courses')

  await page.getByTestId(TestId.TabRecipes).click()
  // The seed has to have landed for the book to have anything in it.
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  await page.getByTestId(TestId.TabStats).click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Statistiques')

  await page.getByTestId(TestId.TabSettings).click()
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Réglages')

  expect(errors).toEqual([])
})
