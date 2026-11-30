import { expect, test } from '@playwright/test'

test('manages aisles and returns to ingredients passed during tidying', async ({ page }) => {
  await page.goto('/')
  const field = page.getByLabel('Ajouter un article…')
  for (const product of ['produit mystère', 'écorces de citron']) {
    await field.fill(product)
    await field.press('Enter')
    await expect(page.getByRole('checkbox', { name: product })).toBeVisible()
  }

  await page.getByRole('link', { name: 'Réglages' }).click()
  const dialog = page.getByRole('dialog')
  const manage = page.getByRole('button', { name: 'Gérer les rayons' })
  const close = () => dialog.getByRole('button', { name: 'Fermer' }).click()
  const edit = (name: string) =>
    dialog.getByRole('button', { name: `Modifier ${name}`, exact: true })
  const save = () => dialog.getByRole('button', { name: 'Enregistrer' }).click()

  await manage.click()
  await dialog.getByRole('button', { name: 'Ajouter un rayon' }).click()
  await dialog.getByLabel('Nom du rayon').fill('Crèmerie')
  await save()
  await expect(dialog.getByRole('alert')).toHaveText('Un rayon porte déjà ce nom.')

  await dialog.getByLabel('Nom du rayon').fill('Vrac')
  await save()
  await expect(edit('Vrac')).toBeVisible()
  await dialog.getByRole('button', { name: 'Vrac ↑' }).click()
  await expect(dialog.getByRole('listitem').last()).toContainText('Autres')
  await close()

  const tidy = page.getByRole('button', { name: 'Ranger mes ingrédients' }).first()
  await tidy.click()
  const ingredient = dialog.locator('p.font-display')
  await expect(ingredient).toHaveText(/produit mystère|écorces de citron/)
  const skipped = await ingredient.innerText()
  const filed = skipped === 'produit mystère' ? 'écorces de citron' : 'produit mystère'

  await dialog.getByRole('button', { name: 'Passer' }).click()
  await expect(ingredient).toHaveText(filed)
  await dialog.getByRole('button', { name: 'Vrac', exact: true }).click()
  await expect(dialog.getByText(/à la prochaine ouverture/)).toBeVisible()
  await close()
  await expect(dialog).toHaveCount(0)

  await tidy.click()
  await expect(ingredient).toHaveText(skipped)
  await close()

  await manage.click()
  await edit('Vrac').click()
  await dialog.getByRole('button', { name: 'Supprimer le rayon' }).click()
  await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Déplacez d’abord ses ingrédients')
  await dialog.getByRole('button', { name: 'Annuler' }).click()
  await dialog.getByLabel('Nom du rayon').fill('Produits en vrac')
  await save()
  await expect(edit('Produits en vrac')).toBeVisible()

  await dialog.getByRole('button', { name: 'Ajouter un rayon' }).click()
  await dialog.getByLabel('Nom du rayon').fill('À supprimer')
  await save()
  await edit('À supprimer').click()
  await dialog.getByRole('button', { name: 'Supprimer le rayon' }).click()
  await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Ajouter un rayon' })).toBeVisible()
  await expect(edit('À supprimer')).toHaveCount(0)

  await page.reload()
  await manage.click()
  await expect(edit('Produits en vrac')).toBeVisible()
  await expect(edit('À supprimer')).toHaveCount(0)
  await expect(dialog.getByRole('listitem').last()).toContainText('Autres')
  await close()

  await page.getByRole('link', { name: 'Liste' }).click()
  const section = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Produits en vrac' }),
  })
  await expect(section.getByRole('checkbox', { name: filed })).toBeVisible()
})
