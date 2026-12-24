import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { createRecipe, openTab, recipeCard, screenTitle } from './support'

/**
 * Flow 8 of SPEC.md §11.5. The backup file is the only safety net there is, so
 * it is tested with the file the app really writes.
 */
test('exports a backup and gets the recipes and the list back from it', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const quickAdd = page.getByTestId(TestId.QuickAddInput)
  const lines = page.getByTestId(TestId.ShoppingLine)
  await quickAdd.fill('2 kg pommes de terre')
  await quickAdd.press('Enter')
  await expect(lines).toHaveCount(1)
  await createRecipe(page, { name: 'Tarte du test', ingredients: '400 g tomates' })

  await openTab(page, TestId.TabSettings)
  await page.getByTestId(TestId.SettingsBackup).click()
  const downloading = page.waitForEvent('download')
  await page.getByTestId(TestId.BackupExport).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^popote-\d{4}-\d{2}-\d{2}\.json$/)
  const file = testInfo.outputPath('backup.json')
  await download.saveAs(file)
  await page.getByTestId(TestId.SheetClose).click()
  await expect(page.getByTestId(TestId.SheetClose)).toHaveCount(0)

  // Lose the recipe, and add something the backup does not know about.
  await openTab(page, TestId.TabRecipes)
  await recipeCard(page, 'Tarte du test').getByTestId(TestId.RecipeCardLink).click()
  await page.getByTestId(TestId.RecipeDelete).click()
  await page.getByTestId(TestId.RecipeDeleteConfirm).click()
  await expect(screenTitle(page)).toHaveText('Recettes')
  await expect(recipeCard(page, 'Tarte du test')).toHaveCount(0)
  await openTab(page, TestId.TabList)
  await quickAdd.fill('papier toilette')
  await quickAdd.press('Enter')
  await expect(lines).toHaveCount(2)

  await openTab(page, TestId.TabSettings)
  await page.getByTestId(TestId.SettingsBackup).click()
  await page.getByTestId(TestId.BackupImport).setInputFiles(file)
  await page.getByTestId(TestId.BackupImportConfirm).click()
  await expect(page.getByTestId(TestId.SheetClose)).toHaveCount(0)

  // A restore replaces everything: the recipe is back, the later item is gone.
  await openTab(page, TestId.TabList)
  await expect(lines).toHaveCount(1)
  await expect(lines).toContainText('pommes de terre')
  await expect(lines).toContainText('2 kg')
  await openTab(page, TestId.TabRecipes)
  await expect(recipeCard(page, 'Tarte du test')).toBeVisible()
})
