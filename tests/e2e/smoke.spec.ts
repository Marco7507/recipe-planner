import { expect, test } from '@playwright/test'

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
  await expect(page.getByRole('heading', { name: 'Liste de courses' })).toBeVisible()

  await page.getByRole('link', { name: 'Recettes' }).click()
  // The seed has to have landed for the book to have anything in it.
  await expect(page.getByRole('link', { name: /Gratin dauphinois/ })).toBeVisible()

  await page.getByRole('link', { name: 'Stats' }).click()
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible()

  await page.getByRole('link', { name: 'Réglages' }).click()
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()

  expect(errors).toEqual([])
})
