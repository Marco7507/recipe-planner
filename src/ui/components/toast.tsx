import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { fr } from '../i18n/fr'

/**
 * One toast at a time, optionally carrying an undo action — which is what makes
 * a destructive tap safe (§8.1).
 */

interface Toast {
  readonly message: string
  readonly actionLabel?: string
  readonly onAction?: () => void
}

const ToastContext = createContext<((toast: Toast) => void) | null>(null)

const VISIBLE_MS = 4500

export function ToastProvider(props: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null)

  useEffect(() => {
    if (!toast) {
      return
    }

    const timer = setTimeout(() => setToast(null), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast])

  const show = useCallback((next: Toast) => setToast({ ...next, id: Date.now() }), [])

  // Commands are fired with `void service.command()` all over the UI. When one
  // fails — storage full, a locked database — the rejection used to go nowhere
  // and the tap simply seemed to do nothing. One listener says so instead.
  useEffect(() => {
    const onFailure = (event: PromiseRejectionEvent) => {
      console.error(event.reason)
      show({ message: fr.common.error })
    }

    window.addEventListener('unhandledrejection', onFailure)
    return () => window.removeEventListener('unhandledrejection', onFailure)
  }, [show])

  return (
    <ToastContext.Provider value={show}>
      {props.children}

      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="fixed inset-x-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-surface shadow-float"
            style={{ bottom: 'calc(88px + env(safe-area-inset-bottom))' }}
          >
            <span className="text-sm">{toast.message}</span>

            {toast.actionLabel ? (
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-lg px-2 font-semibold text-accent-inverse"
                onClick={() => {
                  toast.onAction?.()
                  setToast(null)
                }}
              >
                {toast.actionLabel}
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const show = useContext(ToastContext)

  if (!show) {
    throw new Error('useToast must be used inside a ToastProvider')
  }

  return show
}
