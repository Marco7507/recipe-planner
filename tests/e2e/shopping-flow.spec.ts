import { expect, test } from '@playwright/test'

/** Flow 1 of SPEC.md §11.5, end to end through the real app. */
test('a recipe goes from the book to the shop, and shows up in the statistics', async ({ page }) => {
  await page.goto('/recipes/new')

  await page.getByLabel('Nom').fill('Tarte du test')
  await page.getByLabel('Ingrédients').fill('400 g tomates\n2 oignons')
  await page.getByRole('button', { name: 'Enregistrer' }).click()

  await expect(page.getByRole('heading', { name: 'Tarte du test' })).toBeVisible()

  // The recipe was saved for 2 servings; ask for 3 and the quantities follow.
  const stepper = page.getByRole('group', { name: 'portions' })
  await stepper.getByRole('button', { name: 'portions +' }).click()
  await stepper.getByRole('button', { name: 'portions +' }).click()
  await expect(stepper).toContainText('3')

  await page.getByRole('button', { name: 'Ajouter à la liste' }).click()

  await page.getByRole('link', { name: 'Liste' }).click()
  await expect(page.getByRole('heading', { name: 'Liste de courses' })).toBeVisible()

  // 400 g for 2 servings, scaled to 3.
  await expect(page.getByText('600 g')).toBeVisible()
  await expect(page.getByText('3', { exact: true }).first()).toBeVisible()

  // A plain click, not .check(): the box is driven by the stored list, so it
  // flips once the write has come back round through the subscription.
  await page.getByRole('checkbox', { name: 'tomates' }).click()
  await expect(page.getByText('1 / 2 articles')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'tomates' })).toBeChecked()

  await page.getByRole('button', { name: 'Terminer les courses' }).first().click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Terminer les courses' })
    .click()
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()

  await page.getByRole('link', { name: 'Réglages' }).click()
  await page.getByRole('button', { name: 'Historique des listes' }).click()
  await expect(page.getByRole('button', { name: 'Refaire cette liste' })).toHaveCount(1)
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click()

  await page.getByRole('link', { name: 'Stats' }).click()
  const topSelected = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Plats les plus choisis' }),
  })
  await expect(topSelected.getByText('Tarte du test')).toBeVisible()
  await expect(topSelected.getByText('1 fois')).toBeVisible()
})
