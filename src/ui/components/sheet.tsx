import { useEffect, type ReactNode } from 'react'
import { fr } from '../i18n/fr'

/**
 * A bottom sheet: the phone-shaped way to show a secondary screen without
 * losing the one underneath. Nothing here depends on hover (§8).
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
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!props.open) return null

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label={fr.common.close}
        className="absolute inset-0 bg-black/40"
        onClick={props.onClose}
      />
      <div
        role="dialog"
        aria-modal
        className="relative flex max-h-[88dvh] flex-col rounded-t-2xl border-t border-line bg-surface"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">{props.title}</h2>
          <button
            type="button"
            onClick={props.onClose}
            className="min-h-11 min-w-11 rounded-full text-xl text-ink-muted"
            aria-label={fr.common.close}
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">{props.children}</div>
        {props.footer ? <div className="border-t border-line p-4">{props.footer}</div> : null}
      </div>
    </div>
  )
}
