import { animate } from 'motion/react'
import { useCallback, useMemo, useRef, useState } from 'react'
import type { ListTab } from '../list-tab-context'

/** Plays what screens ask of the Liste tab, and counts the dishes added since it was last seen. */
export function useListTabEffects(isListOpen: boolean) {
  const iconRef = useRef<HTMLSpanElement>(null)
  const [added, setAdded] = useState(0)

  if (isListOpen && added > 0) {
    setAdded(0)
  }

  const arrive = useCallback(() => {
    setAdded((count) => count + 1)

    if (iconRef.current) {
      void animate(iconRef.current, { scale: [1, 1.3, 1] }, { duration: 0.35 })
    }
  }, [])

  const listTab = useMemo<ListTab>(
    () => ({
      receiveDish: (picture) => {
        const icon = iconRef.current

        if (!picture || !icon) {
          arrive()
          return
        }

        const from = picture.getBoundingClientRect()
        const to = icon.getBoundingClientRect()
        const x = to.left + to.width / 2 - from.left - from.width / 2
        const y = to.top + to.height / 2 - from.top - from.height / 2

        const copy = picture.cloneNode(true) as HTMLElement
        copy.setAttribute('aria-hidden', 'true')
        Object.assign(copy.style, {
          position: 'fixed',
          left: `${from.left}px`,
          top: `${from.top}px`,
          zIndex: '45',
          margin: '0',
          pointerEvents: 'none',
        })
        document.body.append(copy)

        // Up first, then down into the basket: thrown, not dragged.
        const land = () => {
          copy.remove()
          arrive()
        }

        void animate(
          copy,
          {
            x: [0, x * 0.35, x],
            y: [0, y * 0.2 - 50, y],
            scale: [1, 0.8, 0.15],
            opacity: [1, 1, 0.7],
          },
          { duration: 0.55, times: [0, 0.35, 1], ease: 'easeInOut' },
        ).then(land, land)
      },
      celebrate: () => {
        if (iconRef.current) {
          void animate(
            iconRef.current,
            { y: [0, -9, 0], rotate: [0, -8, 0] },
            { duration: 0.5, ease: 'easeOut' },
          )
        }
      },
    }),
    [arrive],
  )

  return { listTab, iconRef, added }
}
