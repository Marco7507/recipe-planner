import { animate, motion, type MotionValue } from 'motion/react'
import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ListPage } from '../routes/list-page'
import { RecipesPage } from '../routes/recipes-page'
import { SettingsPage } from '../routes/settings-page'
import { StatsPage } from '../routes/stats-page'
import { TabActiveContext } from '../tab-active-context'
import { isTabPath, tabIndexOf, TabPath, TABS } from '../tabs'

/**
 * The four tabs side by side in a sideways scroller: a swipe is the browser's
 * own scrolling, snapped to a page, so it follows the finger without any
 * script and never competes with scrolling up and down.
 *
 * Every tab stays mounted, each with its own vertical scroll. That is what lets
 * the next page show during the swipe, and what finds a tab again exactly where
 * it was left. Under a screen opened from a tab (a recipe, the form), the pager
 * is hidden rather than removed, for the same reason.
 *
 * The address stays the source of truth: a swipe navigates once it has settled,
 * and a navigation from anywhere else scrolls the pager.
 */

/** Elements created once, so moving between tabs does not re-render all four. */
const PAGES: Record<TabPath, ReactElement> = {
  [TabPath.List]: <ListPage />,
  [TabPath.Recipes]: <RecipesPage />,
  [TabPath.Stats]: <StatsPage />,
  [TabPath.Settings]: <SettingsPage />,
}

/** Without `scrollend` (Safari before 26.2), a pause this long ends the swipe. */
const SETTLE_MS = 150

export function TabPager(props: {
  ref: RefObject<HTMLDivElement | null>
  /** Position between the tabs, 0 to 3, written as the pages move. */
  progress: MotionValue<number>
  /** Where each tab leads, including the filters it was left with. */
  hrefs: readonly string[]
}) {
  const { ref: pagerRef, progress, hrefs } = props
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const index = tabIndexOf(pathname)
  const open = isTabPath(pathname)
  const wasOpen = useRef(false)
  // The page a navigation is sliding to: in front from the start, so a tap on it
  // is not lost while it arrives.
  const slidingTo = useRef<number | null>(null)
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined)

  // The page covering most of the screen: the one that answers to touch.
  const [nearest, setNearest] = useState(index)

  // The first screen paints alone; its neighbours follow without delaying it.
  const [withNeighbours, setWithNeighbours] = useState(false)

  useEffect(() => {
    startTransition(() => setWithNeighbours(true))
  }, [])

  useLayoutEffect(() => {
    const pager = pagerRef.current

    if (!pager) {
      return
    }

    // Coming back from a recipe, the tab is simply there: only a move between
    // two tabs slides.
    const slides = open && wasOpen.current
    wasOpen.current = open

    const left = index * pager.clientWidth
    setNearest(index)

    if (Math.abs(pager.scrollLeft - left) > 1) {
      slidingTo.current = slides ? index : null
      pager.scrollTo({ left, behavior: slides ? 'smooth' : 'instant' })
    }

    if (!slides) {
      animate(progress, index, { type: 'spring', stiffness: 420, damping: 34 })
    }
  }, [index, open, pagerRef, progress])

  useEffect(() => () => clearTimeout(settling.current), [])

  const settle = () => {
    const pager = pagerRef.current

    if (!pager || !open) {
      return
    }

    slidingTo.current = null
    const at = Math.round(pager.scrollLeft / pager.clientWidth)
    const isSnapped = Math.abs(pager.scrollLeft - at * pager.clientWidth) <= 2
    const href = hrefs[at]

    // A slide replaced by another one can also "end", halfway between two pages.
    if (isSnapped && at !== index && href !== undefined) {
      void navigate(href)
    }
  }

  const follow = () => {
    const pager = pagerRef.current

    if (!pager || !open || pager.clientWidth === 0) {
      return
    }

    // A field left focused holds its page: when the layout changes mid-swipe the
    // browser snaps back to the page with the focus, and the swipe is undone.
    const focused = document.activeElement

    if (slidingTo.current === null && focused instanceof HTMLElement && pager.contains(focused)) {
      focused.blur()
    }

    const at = pager.scrollLeft / pager.clientWidth
    progress.stop()
    progress.set(at)
    setNearest(slidingTo.current ?? Math.round(at))

    if (!('onscrollend' in window)) {
      clearTimeout(settling.current)
      settling.current = setTimeout(settle, SETTLE_MS)
    }
  }

  return (
    <div
      ref={pagerRef}
      inert={!open}
      onScroll={(event) => {
        // The pages' own scrolling reaches here too: React bubbles it.
        if (event.target === event.currentTarget) {
          follow()
        }
      }}
      onScrollEnd={(event) => {
        if (event.target === event.currentTarget) {
          settle()
        }
      }}
      className={`fixed inset-0 flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overflow-y-hidden overscroll-x-contain ${
        open ? '' : 'invisible'
      }`}
    >
      {TABS.map(({ path }, at) => (
        // `contain`: what a page pins to the screen (the « + » of Recettes) is
        // pinned to that page, and slides away with it.
        <div
          key={path}
          inert={at !== nearest}
          className="h-full w-full shrink-0 snap-start snap-always [contain:layout]"
        >
          {/* `layoutScroll`: rows that slide are measured against this scroll. */}
          <motion.div layoutScroll className="h-full overflow-y-auto overscroll-y-contain">
            {withNeighbours || at === index ? (
              <TabActiveContext value={open && at === index}>{PAGES[path]}</TabActiveContext>
            ) : null}
          </motion.div>
        </div>
      ))}
    </div>
  )
}

/** Tapping the tab you are on goes back to the top of it. */
export function scrollTabToTop(pager: HTMLDivElement | null, index: number): void {
  pager?.children[index]?.firstElementChild?.scrollTo({ top: 0, behavior: 'smooth' })
}
