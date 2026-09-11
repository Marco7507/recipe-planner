import { expect, test } from '@playwright/test'

/** Flow 2 of SPEC.md §11.5: locked cards survive a reroll. */
test('generates five dishes, keeps the two locked ones through a reroll', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Générer des plats' }).click()

  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Générer des plats' }).click()

  // `has:` is resolved against each candidate, so the inner locator is built
  // from the page, not from the sheet.
  const cards = sheet.locator('li').filter({ has: page.getByRole('button', { name: 'Relancer' }) })
  await expect(cards).toHaveCount(5)

  await cards.nth(0).getByRole('button', { name: 'Verrouiller' }).click()
  await cards.nth(1).getByRole('button', { name: 'Verrouiller' }).click()

  const locked = [
    (await cards.nth(0).textContent()) ?? '',
    (await cards.nth(1).textContent()) ?? '',
  ]

  await sheet.getByRole('button', { name: 'Tout relancer' }).click()
  await expect(cards).toHaveCount(5)

  expect(await cards.nth(0).textContent()).toBe(locked[0])
  expect(await cards.nth(1).textContent()).toBe(locked[1])

  await sheet.getByRole('button', { name: 'Ajouter les 5 plats' }).click()

  await expect(page.getByRole('button', { name: /^Plats \(5\)/ })).toBeVisible()
})
