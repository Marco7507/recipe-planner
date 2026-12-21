import { expect, test } from '@playwright/test'

/**
 * « Découvrir » (SPEC.md §5.11): finding a chef's recipe without leaving the
 * app, keeping it with one tap, taking it back, and shopping for it.
 */

const RECIPE = 'Brochette de poulet saté & riz gluant'

test('adds a catalogue recipe to the book with the heart, and undoes it', async ({ page }) => {
  await page.goto('/recipes')
  await page.getByRole('button', { name: 'Découvrir', exact: true }).tap()
  await page.getByRole('searchbox', { name: 'Nom ou ingrédient…' }).fill('brochette de poulet')

  const add = page.getByRole('button', { name: `Ajouter « ${RECIPE} » à mes recettes` })
  const kept = page.getByRole('button', { name: `« ${RECIPE} » est dans mes recettes` })

  await add.tap()
  await expect(page.getByRole('status')).toContainText('Ajoutée à vos recettes')
  await expect(kept).toBeVisible()

  await page.getByRole('status').getByRole('button', { name: 'Annuler' }).tap()
  await expect(add).toBeVisible()

  await add.tap()
  await expect(kept).toBeVisible()

  // The search is kept across the switch: the book has it now.
  await page.getByRole('button', { name: 'Mes recettes', exact: true }).tap()
  await page.getByRole('link', { name: new RegExp(RECIPE) }).tap()
  await expect(page.getByRole('heading', { name: RECIPE })).toBeVisible()
  await expect(page.getByText('Filet de poulet blanc')).toBeVisible()
})

test('opens a catalogue recipe and puts it on the shopping list', async ({ page }) => {
  await page.goto('/recipes?view=discover&q=brochette%20de%20poulet')
  await page.getByRole('link', { name: new RegExp(RECIPE) }).tap()

  await expect(page.getByRole('heading', { name: RECIPE })).toBeVisible()
  await expect(page.getByText('Source : METRO France, Licence Ouverte 2.0')).toBeVisible()
  await expect(page.getByText('Filet de poulet blanc')).toBeVisible()

  await page.getByRole('button', { name: 'Ajouter à la liste', exact: true }).tap()
  await expect(page.getByRole('status')).toContainText('Ajoutée à vos recettes et à la liste')
  await expect(page.getByRole('link', { name: 'Dans mes recettes' })).toBeVisible()

  await page.getByRole('link', { name: 'Liste' }).tap()
  await expect(page.getByText(/filet de poulet blanc/i).first()).toBeVisible()
})

test('searches the catalogue with the network cut off', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  })

  await context.setOffline(true)
  await page.goto('/recipes?view=discover')

  await expect(page.getByText('411 recettes')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Nom ou ingrédient…' }).fill('brochette de poulet')
  await expect(page.getByRole('link', { name: new RegExp(RECIPE) })).toBeVisible()

  await context.setOffline(false)
})
