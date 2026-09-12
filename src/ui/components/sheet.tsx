import { AnimatePresence, motion } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { fr } from '../i18n/fr'
import { IconButton } from './button'

/**
 * A bottom sheet: the phone-shaped way to open a secondary screen without
 * losing the one underneath. It slides in, the backdrop fades, and both respect
 * `prefers-reduced-motion` through Motion's own handling.
 */
export function Sheet(props: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const { open, onClose } = props

  useEffect(() => {
    if (!open) {
      return
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  return (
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
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />

          <motion.div
            role="dialog"
            aria-modal
            className="relative flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-line bg-surface-overlay shadow-float"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
          >
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
              <h2 className="text-lg font-semibold">{props.title}</h2>
              <IconButton label={fr.common.close} onClick={onClose}>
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
    </AnimatePresence>
  )
}
