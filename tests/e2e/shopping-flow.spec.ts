import { expect, test } from '@playwright/test'

/** Flow 1 of SPEC.md §11.5, end to end through the real app. */
test('a recipe goes from the book to the shop, and shows up in the statistics', async ({
  page,
}) => {
  await page.goto('/')
  const addRecipe = page.getByRole('link', { name: 'Ajouter une recette' })
  await expect(addRecipe).toBeVisible()
  await expect(addRecipe.getByRole('button')).toHaveCount(0)
  await addRecipe.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Recettes' })).toBeVisible()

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
  await page.getByRole('dialog').getByRole('button', { name: 'Terminer les courses' }).click()
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()

  await expect(page.getByRole('region', { name: 'Dernières courses' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Recettes' }).click()
  const recent = page.getByRole('region', { name: 'Dernières courses' })
  await expect(recent.locator('time')).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/)
  const recipe = recent.getByRole('link', { name: /Tarte du test/ })
  await expect(recipe).toBeHidden()
  await recent.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(recipe).toBeVisible()
  await page.reload()
  await expect(recipe).toBeHidden()
  await recent.getByText('Dernières courses').tap()
  await expect(recipe).toContainText('3 portions')
  await recipe.click()
  await expect(page.getByRole('heading', { name: 'Tarte du test' })).toBeVisible()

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
