import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { fr } from '../i18n/fr'
import { IconButton } from './button'
import { TestId } from '../test-ids'

/**
 * A bottom sheet: the phone-shaped way to open a secondary screen without
 * losing the one underneath. It slides in while the backdrop fades.
 */
/**
 * The sheets open right now, innermost last. Only the innermost one answers
 * Escape and the back gesture, and the page scroll is unlocked only once the
 * last one closes — a sheet opened from a sheet used to unlock it on its way
 * out, and one Escape closed both.
 */
const openSheets: symbol[] = []

/** Let go past this share of its height, or faster than this, a sheet closes. */
const CLOSING_SHARE = 0.3
const CLOSING_SPEED_PX_S = 600

const isInnermost = (id: symbol) => openSheets.at(-1) === id

/**
 * Closes the open sheet and waits until the history entry it pushed is gone.
 *
 * For a command that leaves the page the sheet belongs to. The browser goes
 * back in its own time: navigating before it has done so lets that late "back"
 * undo the navigation.
 */
export async function closeSheetBeforeLeaving(close: () => void): Promise<void> {
  if (!window.history.state?.sheet) {
    close()
    return
  }

  const entryRemoved = new Promise<void>((resolve) => {
    window.addEventListener('popstate', () => resolve(), { once: true })
  })

  close()
  await entryRemoved
}

export function Sheet(props: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const { open } = props
  const dragControls = useDragControls()
  const panelRef = useRef<HTMLDivElement>(null)

  // The latest onClose, without re-running the effect below on every render
  // (callers pass an inline arrow): re-running it would push a history entry
  // each time.
  const onCloseRef = useRef(props.onClose)
  useEffect(() => {
    onCloseRef.current = props.onClose
  })

  useEffect(() => {
    if (!open) {
      return
    }

    const id = Symbol('sheet')
    openSheets.push(id)
    document.body.style.overflow = 'hidden'

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isInnermost(id)) {
        onCloseRef.current()
      }
    }

    // On Android the back gesture is how you close what is on top. Without an
    // entry of its own, it navigated the screen underneath away — and on the
    // Liste tab, out of the app. The entry keeps the router's own state so the
    // router sees the same location.
    const marker = `sheet-${Math.random().toString(36).slice(2)}`
    window.history.pushState({ ...window.history.state, sheet: marker }, '')
    let closedByBack = false

    const onPop = () => {
      if (isInnermost(id)) {
        closedByBack = true
        onCloseRef.current()
      }
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)

    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', onPop)

      openSheets.splice(openSheets.indexOf(id), 1)

      if (openSheets.length === 0) {
        document.body.style.overflow = ''
      }

      // Closed by its button, Escape or the backdrop: take back the entry it
      // pushed — unless the app has navigated elsewhere since.
      if (!closedByBack && window.history.state?.sheet === marker) {
        window.history.back()
      }
    }
  }, [open])

  // Only the top of the sheet pulls it: the rest scrolls, and a finger coming
  // back up a long list must not close it.
  const startDrag = (event: PointerEvent) => {
    if (event.target instanceof Element && event.target.closest('button')) {
      return
    }

    dragControls.start(event)
  }

  const endDrag = (_: unknown, { offset, velocity }: PanInfo) => {
    const height = panelRef.current?.offsetHeight ?? Infinity
    const thrown = velocity.y > CLOSING_SPEED_PX_S
    // Pulled down, then pushed back up: a change of mind, however far it went.
    const pushedBack = velocity.y < -CLOSING_SPEED_PX_S

    if (thrown || (offset.y > height * CLOSING_SHARE && !pushedBack)) {
      onCloseRef.current()
    }
  }

  // On the body: a tab is a box of its own that slides, and a sheet opened from
  // one has to cover the tab bar and stay put.
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-40 flex flex-col justify-end">
          {/*
            A convenience for the thumb, not a control: it is hidden from
            assistive technology so it does not compete with the close button
            for the same name. Escape and that button are the accessible ways
            out, and they are tested.
          */}
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => onCloseRef.current()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal
            className="relative flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-line bg-surface-overlay shadow-float"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            dragMomentum={false}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 38 }}
            onDragEnd={endDrag}
          >
            <div
              data-testid={TestId.SheetHandle}
              onPointerDown={startDrag}
              className="relative flex touch-none items-center justify-between gap-3 px-5 pt-5 pb-3 select-none"
            >
              <span
                aria-hidden
                className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-line-strong"
              />
              <h2 className="text-lg font-semibold">{props.title}</h2>
              <IconButton
                data-testid={TestId.SheetClose}
                label={fr.common.close}
                onClick={() => onCloseRef.current()}
              >
                <X size={20} strokeWidth={2.2} />
              </IconButton>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-4">{props.children}</div>

            {props.footer ? (
              <div className="border-t border-line bg-surface-overlay p-4">{props.footer}</div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
