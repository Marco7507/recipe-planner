import { expect, test } from '@playwright/test'

/** Flow 3 of SPEC.md §11.5: typed products land in the right aisle. */
test('quick-add files each product under the aisle it belongs to', async ({ page }) => {
  await page.goto('/')

  const field = page.getByLabel('Ajouter un article…')

  await field.fill('2 kg pommes de terre')
  // The preview says what it understood, and where it will land, before the
  // item is even added.
  await expect(page.getByText('2 kg', { exact: true })).toBeVisible()
  await expect(page.getByText('pommes de terre', { exact: true })).toBeVisible()
  await expect(page.getByText('· Fruits & légumes')).toBeVisible()
  await field.press('Enter')

  await field.fill('papier toilette')
  await field.press('Enter')

  // The field clears and keeps focus, so the next item is one keystroke away.
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()

  const produce = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Fruits & légumes' }),
  })
  await expect(produce.getByText('pommes de terre')).toBeVisible()
  await expect(produce.getByText('2 kg')).toBeVisible()

  const household = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Maison' }),
  })
  await expect(household.getByText('papier toilette')).toBeVisible()
})
