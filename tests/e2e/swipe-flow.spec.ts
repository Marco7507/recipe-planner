import { expect, test, type Locator, type Page } from '@playwright/test'
import { TestId } from '../../src/ui/test-ids'
import { openTab, recipeCard, screenTitle } from './support'

/** A finger, not a mouse: the swipe is the browser's own touch scrolling. */
async function swipe(
  page: Page,
  from: readonly [number, number],
  to: readonly [number, number],
): Promise<void> {
  const STEPS = 10
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: readonly [number, number]) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: at === undefined ? [] : [{ x: at[0], y: at[1] }],
    })

  await touch('touchStart', from)

  for (let step = 1; step <= STEPS; step += 1) {
    const at = (axis: 0 | 1) => from[axis] + ((to[axis] - from[axis]) * step) / STEPS
    await touch('touchMove', [at(0), at(1)])
    await page.waitForTimeout(16)
  }

  await touch('touchEnd')
  await client.detach()
}

/** Pulls a sheet by its top, once it has stopped moving: a finger aims at what it sees. */
async function pullDown(page: Page, handle: Locator, distance: number): Promise<void> {
  let top = Number.NaN

  await expect(async () => {
    const before = top
    top = (await handle.boundingBox())?.y ?? Number.NaN
    expect(top).toBe(before)
  }).toPass({ intervals: [100] })

  await swipe(page, [120, top + 20], [120, top + 20 + distance])
}

const LEFT = [
  [360, 500],
  [60, 500],
] as const
const RIGHT = [
  [60, 500],
  [360, 500],
] as const

/** Flow 9 of SPEC.md §11.5: moving between the tabs with a finger. */
test('swipes between the tabs, each found again as it was left', async ({ page }) => {
  await page.goto('/')
  await expect(screenTitle(page)).toHaveText('Liste de courses')

  // Nothing before the first tab.
  await swipe(page, ...RIGHT)
  await expect(page).toHaveURL('/')

  await swipe(page, ...LEFT)
  await expect(page).toHaveURL('/recipes')
  await expect(screenTitle(page)).toHaveText('Recettes')
  await expect(recipeCard(page, 'Gratin dauphinois')).toBeVisible()

  // Scrolling down is not a swipe, even with a slanted thumb, and works from
  // beside the « + » as well.
  const firstCard = page.getByTestId(TestId.RecipeCard).first()
  await swipe(page, [220, 700], [160, 300])
  await expect(firstCard).not.toBeInViewport()
  await expect(page).toHaveURL('/recipes')

  // Tapping the tab you are on goes back to its top.
  await openTab(page, TestId.TabRecipes)
  await expect(firstCard).toBeInViewport({ ratio: 1 })

  await page.getByTestId(TestId.RecipeSearch).fill('salade')
  // With the search still focused: the browser used to snap back to it.
  await swipe(page, ...LEFT)
  await expect(page).toHaveURL('/stats')
  await swipe(page, ...LEFT)
  await expect(page).toHaveURL('/settings')
  await swipe(page, ...LEFT)
  await expect(screenTitle(page)).toHaveText('Réglages')

  await swipe(page, ...RIGHT)
  await expect(page).toHaveURL('/stats')
  await swipe(page, ...RIGHT)
  await expect(page).toHaveURL('/recipes?q=salade')
  await expect(page.getByTestId(TestId.RecipeSearch)).toHaveValue('salade')

  // A sheet holds the page still.
  await page.getByTestId(TestId.FiltersOpen).click()
  await swipe(page, ...RIGHT)

  // Pulled a little it stays, pulled down it closes.
  const handle = page.getByTestId(TestId.SheetHandle)
  await pullDown(page, handle, 30)
  await expect(handle).toBeInViewport({ ratio: 1 })
  await pullDown(page, handle, 400)
  await expect(handle).toHaveCount(0)
  await expect(screenTitle(page)).toHaveText('Recettes')

  await page.goBack()
  await expect(screenTitle(page)).toHaveText('Statistiques')
})
