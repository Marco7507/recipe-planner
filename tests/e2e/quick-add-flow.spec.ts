import { expect, test } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'

/** Flow 3 of SPEC.md §11.5: typed products land in the right aisle. */
test('quick-add files each product under the aisle it belongs to', async ({ page }) => {
  await page.goto('/')

  const field = page.getByTestId(TestId.QuickAddInput)

  await field.fill('2 kg pommes de terre')
  // The preview says what it understood, and where it will land, before the
  // item is even added.
  const preview = page.getByTestId(TestId.QuickAddPreview)
  await expect(preview).toContainText('2 kg')
  await expect(preview).toContainText('pommes de terre')
  await expect(preview).toContainText('· Fruits & légumes')
  await field.press('Enter')

  await field.fill('papier toilette')
  await field.press('Enter')

  // The field clears and keeps focus, so the next item is one keystroke away.
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()

  const produce = page.getByTestId(TestId.AisleSection).filter({ hasText: 'Fruits & légumes' })
  await expect(produce.getByTestId(TestId.ShoppingLine)).toHaveCount(1)
  await expect(produce).toContainText('pommes de terre')
  await expect(produce).toContainText('2 kg')

  const household = page.getByTestId(TestId.AisleSection).filter({ hasText: 'Maison' })
  await expect(household.getByTestId(TestId.ShoppingLine)).toHaveCount(1)
  await expect(household).toContainText('papier toilette')
})
