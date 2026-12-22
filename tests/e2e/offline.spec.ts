import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { recipeCard } from './support'

/**
 * SPEC.md §10: the app must be fully functional in airplane mode, including on
 * first load after installation. Nothing here is a mock — the service worker
 * is the one the build produced.
 */
test('works with the network cut off, and keeps what was typed offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Liste de courses')

  // Wait for the service worker to take control of the page.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  })

  await context.setOffline(true)
  await page.reload()

  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Liste de courses')

  const quickAdd = page.getByTestId(TestId.QuickAddInput)
  await quickAdd.fill('2 kg pommes de terre')
  await quickAdd.press('Enter')
  await expect(
    page.getByTestId(TestId.ShoppingLine).filter({ hasText: 'pommes de terre' }),
  ).toBeVisible()

  await page.getByTestId(TestId.TabRecipes).click()
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  // And it survives a reload while still offline: the data is in IndexedDB.
  await page.goto('/')
  await expect(
    page.getByTestId(TestId.ShoppingLine).filter({ hasText: 'pommes de terre' }),
  ).toBeVisible()

  await context.setOffline(false)
})
