import { expect, test } from '@playwright/test'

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
  await expect(page.getByRole('heading', { name: 'Liste de courses' })).toBeVisible()

  // Wait for the service worker to take control of the page.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  })

  await context.setOffline(true)
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Liste de courses' })).toBeVisible()

  const quickAdd = page.getByLabel('Ajouter un article…')
  await quickAdd.fill('2 kg pommes de terre')
  await quickAdd.press('Enter')
  await expect(page.getByText('pommes de terre', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Recettes' }).click()
  await expect(page.getByRole('link', { name: /Gratin dauphinois/ })).toBeVisible()

  // And it survives a reload while still offline: the data is in IndexedDB.
  await page.goto('/')
  await expect(page.getByText('pommes de terre', { exact: true })).toBeVisible()

  await context.setOffline(false)
})
