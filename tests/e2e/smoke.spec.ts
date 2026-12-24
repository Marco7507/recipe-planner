import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { openTab, recipeCard, screenTitle } from './support'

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
  await expect(screenTitle(page)).toHaveText('Liste de courses')

  await openTab(page, TestId.TabRecipes)
  // The seed has to have landed for the book to have anything in it.
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  await openTab(page, TestId.TabStats)
  await expect(screenTitle(page)).toHaveText('Statistiques')

  await openTab(page, TestId.TabSettings)
  await expect(screenTitle(page)).toHaveText('Réglages')

  expect(errors).toEqual([])
})
