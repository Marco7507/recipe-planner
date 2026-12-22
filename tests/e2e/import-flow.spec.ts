import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { recipeCard } from './support'

const TEXT = `# Tarte importée
4 personnes · 1 h 20
400 g tomates
2 oignons

Étapes
1. Couper les tomates.
2. Cuire la tarte.

# Soupe importée
500 g carottes

# Gratin dauphinois
1 kg pommes de terre`

/** Flow 7 of SPEC.md §11.5: bringing one's recipes in from plain text. */
test('imports the recipes pasted as text, except those already in the book', async ({ page }) => {
  await page.goto('/recipes')
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  await page.getByTestId(TestId.RecipeMenuToggle).click()
  await page.getByTestId(TestId.RecipeMenuImportMany).click()
  await page.getByTestId(TestId.BulkImportText).fill(TEXT)
  await page.getByTestId(TestId.BulkImportAnalyse).click()

  // Nothing is written before this review, and a duplicate starts unticked.
  const candidates = page.getByTestId(TestId.BulkImportCandidate)
  const toggle = (name: string) =>
    candidates.filter({ hasText: name }).getByTestId(TestId.BulkImportCandidateToggle)
  await expect(candidates).toHaveCount(3)
  await expect(toggle('Tarte importée')).toBeChecked()
  await expect(toggle('Soupe importée')).toBeChecked()
  await expect(toggle('Gratin dauphinois')).not.toBeChecked()

  await page.getByTestId(TestId.BulkImportSave).click()

  await expect(recipeCard(page, 'Soupe importée')).toBeVisible()
  await expect(recipeCard(page, 'Gratin dauphinois')).toHaveCount(1)
  await recipeCard(page, 'Tarte importée').getByTestId(TestId.RecipeCardLink).click()

  await expect(page.getByTestId(TestId.ScreenTitle)).toHaveText('Tarte importée')
  await expect(page.getByTestId(TestId.RecipeSummary)).toHaveText('4 portions · 1 h 20')
  await expect(page.getByTestId(TestId.RecipeIngredient)).toHaveCount(2)
  await expect(page.getByTestId(TestId.RecipeStep)).toHaveCount(2)
})
