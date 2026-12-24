import { animate } from 'motion/react'

/**
 * A recipe's picture growing from its card into the recipe's header, and back.
 *
 * Done with a copy laid over the screen rather than a shared `layoutId`: the
 * list stays mounted under the recipe, so both pictures exist at once, and the
 * recipe is read from the database after the page has already changed.
 */

interface Box {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

interface Lifted {
  readonly recipeId: string
  readonly copy: HTMLElement
  readonly from: Box
}

const FLIGHT = { duration: 0.34, ease: [0.22, 1, 0.36, 1] } as const

/** A recipe that never shows up (deleted meanwhile) must not leave its picture behind. */
const GIVE_UP_MS = 1000

let lifted: Lifted | null = null

const px = (box: Box) => ({
  left: `${box.left}px`,
  top: `${box.top}px`,
  width: `${box.width}px`,
  height: `${box.height}px`,
})

function isOnScreen(box: Box): boolean {
  return box.top + box.height > 0 && box.top < window.innerHeight
}

function lift(recipeId: string, picture: HTMLElement): Lifted | null {
  lifted?.copy.remove()

  const from = picture.getBoundingClientRect()

  if (!isOnScreen(from)) {
    return null
  }

  const copy = picture.cloneNode(true) as HTMLElement
  copy.removeAttribute('data-testid')
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, {
    ...px(from),
    position: 'fixed',
    zIndex: '25',
    margin: '0',
    pointerEvents: 'none',
  })

  return { recipeId, copy, from }
}

/** Where an element will rest, whatever entrance its screen is still playing. */
function restingBox(element: HTMLElement): Box {
  let left = 0
  let top = -window.scrollY

  for (let at: Element | null = element; at instanceof HTMLElement; at = at.offsetParent) {
    left += at.offsetLeft
    top += at.offsetTop
  }

  return { left, top, width: element.offsetWidth, height: element.offsetHeight }
}

function land({ copy, from }: Lifted, target: HTMLElement, to: Box): void {
  target.style.visibility = 'hidden'

  const finish = () => {
    target.style.visibility = ''
    copy.remove()
  }

  document.body.append(copy)
  void animate(copy, { ...pair(from, to) }, FLIGHT).then(finish, finish)
}

function pair(from: Box, to: Box) {
  const start = px(from)
  const end = px(to)

  return {
    left: [start.left, end.left],
    top: [start.top, end.top],
    width: [start.width, end.width],
    height: [start.height, end.height],
  }
}

/** Tapping a card: its picture stays on screen while the recipe opens. */
export function openWithPhoto(recipeId: string, picture: HTMLElement | null): void {
  const next = picture ? lift(recipeId, picture) : null
  lifted = next

  if (!next) {
    return
  }

  document.body.append(next.copy)

  setTimeout(() => {
    if (lifted === next) {
      next.copy.remove()
      lifted = null
    }
  }, GIVE_UP_MS)
}

/** The recipe is on screen: its picture takes over from the card's. */
export function landOnRecipe(recipeId: string, picture: HTMLElement): void {
  const arriving = lifted
  lifted = null

  if (arriving?.recipeId === recipeId) {
    land(arriving, picture, restingBox(picture))
    return
  }

  arriving?.copy.remove()
}

/** The recipe is leaving, for the list or elsewhere: only the list picks it up. */
export function leaveRecipe(recipeId: string, picture: HTMLElement): void {
  const leaving = lift(recipeId, picture)
  lifted = leaving

  // The list takes it in the same commit, or nobody does.
  setTimeout(() => {
    if (lifted === leaving) {
      lifted = null
    }
  })
}

/** The list is back: the picture returns to its card, if that card is in sight. */
export function landOnCard(findPicture: (recipeId: string) => HTMLElement | null): void {
  const returning = lifted
  lifted = null

  const picture = returning ? findPicture(returning.recipeId) : null

  if (!returning || !picture) {
    return
  }

  const to = picture.getBoundingClientRect()

  if (isOnScreen(to)) {
    land(returning, picture, to)
  }
}
