import { expect, test } from '@playwright/test'

test('adds catalogue ingredients from the Placard search and persists the choices', async ({
  page,
}) => {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Placard', exact: true }).tap()

  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('searchbox', { name: 'Rechercher un ingrédient' })
  const add = dialog.getByRole('button', { name: 'Ajouter au placard', exact: true })

  await expect(add).toBeVisible()
  await expect(add).toBeDisabled()
  await search.fill('tomate')
  await expect(add).toBeEnabled()
  await add.tap()
  await expect(dialog.getByRole('button', { name: 'Supprimer tomates', exact: true })).toBeVisible()

  await search.fill('tomate')
  await expect(add).toBeDisabled()
  await expect(dialog.getByText('Cet ingrédient est déjà dans le placard.')).toBeVisible()

  await search.fill('tom')
  await expect(add).toBeDisabled()
  await dialog.getByRole('button', { name: 'Ajouter tomates cerises au placard' }).tap()
  await expect(search).toHaveValue('')
  await expect(dialog.getByRole('button', { name: 'Supprimer tomates cerises' })).toBeVisible()

  await search.fill('carott')
  await expect(add).toBeEnabled()
  await search.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Supprimer carottes' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Placard', exact: true }).tap()
  for (const name of ['tomates', 'tomates cerises', 'carottes']) {
    await expect(
      dialog.getByRole('button', { name: `Supprimer ${name}`, exact: true }),
    ).toBeVisible()
  }
})
