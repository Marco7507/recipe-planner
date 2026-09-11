import { useRegisterSW } from 'virtual:pwa-register/react'
import { fr } from '../i18n/fr'

/**
 * "Nouvelle version disponible — Recharger" (SPEC.md §10). The worker updates
 * itself; this only tells you, so a reload never happens mid-shop.
 */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) {
    return null
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-surface shadow-lg"
      style={{ top: 'calc(16px + env(safe-area-inset-top))' }}
    >
      <span className="text-sm">{fr.pwa.updateAvailable}</span>
      <button
        type="button"
        className="min-h-11 shrink-0 font-semibold text-accent"
        onClick={() => void updateServiceWorker(true)}
      >
        {fr.pwa.reload}
      </button>
    </div>
  )
}
