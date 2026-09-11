import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * One toast at a time, optionally carrying an undo action — which is what makes
 * a swipe-to-delete safe (§8.1).
 */

interface Toast {
  readonly message: string
  readonly actionLabel?: string
  readonly onAction?: () => void
}

const ToastContext = createContext<((toast: Toast) => void) | null>(null)

const VISIBLE_MS = 5000

export function ToastProvider(props: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast])

  const show = useCallback((next: Toast) => setToast(next), [])

  return (
    <ToastContext.Provider value={show}>
      {props.children}
      {toast ? (
        <div
          role="status"
          className="fixed inset-x-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-surface shadow-lg"
          style={{ bottom: 'calc(80px + env(safe-area-inset-bottom))' }}
        >
          <span className="text-sm">{toast.message}</span>
          {toast.actionLabel ? (
            <button
              type="button"
              className="min-h-11 shrink-0 font-semibold text-accent"
              onClick={() => {
                toast.onAction?.()
                setToast(null)
              }}
            >
              {toast.actionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast must be used inside a ToastProvider')
  return show
}
