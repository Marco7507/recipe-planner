import { useEffect, useState } from 'react'
import { useCatalogService } from '../container-context'
import { Screen } from '../components/layout'
import {
  AisleOrderSheet,
  BackupSheet,
  CatalogSheet,
  CookableSheet,
  HistorySheet,
  PantrySheet,
  TidySheet,
} from '../components/settings-sheets'
import { Stepper } from '../components/stepper'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Réglages (SPEC.md §8.6). */

type OpenSheet = 'aisles' | 'pantry' | 'catalog' | 'tidy' | 'cookable' | 'history' | 'backup' | null

export function SettingsPage() {
  const catalog = useCatalogService()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const toTidy = useSubscribable(() => catalog.observeIngredientsToTidy(), [catalog])

  const [open, setOpen] = useState<OpenSheet>(null)
  const [tidyDismissed, setTidyDismissed] = useState(false)
  const [proxy, setProxy] = useState<string | null>(null)
  const [storageIsTight, setStorageIsTight] = useState(false)

  // IndexedDB is the only copy of the data, so a full quota is worth saying out
  // loud — with the export button right underneath it (§14.6).
  useEffect(() => {
    void navigator.storage
      ?.estimate?.()
      .then(({ usage = 0, quota = 0 }) => setStorageIsTight(quota > 0 && usage / quota > 0.8))
      .catch(() => undefined)
  }, [])

  const pendingTidy = toTidy.data?.length ?? 0
  const proxyValue = proxy ?? settings.data?.importProxyUrl ?? ''

  return (
    <Screen title={fr.settings.title}>
      <div className="space-y-3 py-4">
        {storageIsTight ? (
          <p className="rounded-xl border border-danger p-3 text-sm text-danger">
            {fr.settings.storageWarning}
          </p>
        ) : null}

        {pendingTidy > 0 && !tidyDismissed ? (
          <div className="rounded-xl border border-accent bg-surface-raised p-3">
            <p className="font-medium">{fr.settings.tidyCount(pendingTidy)}</p>
            <p className="mt-1 text-sm text-ink-muted">{fr.settings.tidyExplain}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl bg-accent px-3 font-semibold text-accent-ink"
                onClick={() => setOpen('tidy')}
              >
                {fr.settings.tidy}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 text-ink-muted"
                onClick={() => setTidyDismissed(true)}
              >
                {fr.settings.tidyDismiss}
              </button>
            </div>
          </div>
        ) : null}

        <Row label={fr.settings.aisleOrder} onClick={() => setOpen('aisles')} />
        <Row label={fr.settings.pantry} onClick={() => setOpen('pantry')} />
        <Row
          label={fr.settings.catalog}
          detail={fr.settings.catalogCount(ingredients.data?.length ?? 0)}
          onClick={() => setOpen('catalog')}
        />
        <Row label={fr.settings.tidy} onClick={() => setOpen('tidy')} />
        <Row label={fr.settings.cookable} onClick={() => setOpen('cookable')} />
        <Row label={fr.settings.history} onClick={() => setOpen('history')} />
        <Row label={fr.settings.backup} onClick={() => setOpen('backup')} />

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface-raised px-3 py-2">
          <span>{fr.settings.defaultServings}</span>
          <Stepper
            value={settings.data?.defaultServings ?? 2}
            label={fr.settings.defaultServings}
            onChange={(value) => void catalog.updateSettings({ defaultServings: value })}
          />
        </div>

        <label className="block rounded-xl border border-line bg-surface-raised p-3">
          <span className="font-medium">{fr.settings.proxy}</span>
          <input
            value={proxyValue}
            onChange={(event) => setProxy(event.target.value)}
            onBlur={() =>
              void catalog.updateSettings({
                importProxyUrl: proxyValue.trim() === '' ? null : proxyValue.trim(),
              })
            }
            placeholder={fr.settings.proxyPlaceholder}
            inputMode="url"
            className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-3"
          />
          <span className="mt-1 block text-sm text-ink-muted">{fr.settings.proxyHint}</span>
        </label>
      </div>

      <AisleOrderSheet open={open === 'aisles'} onClose={() => setOpen(null)} />
      <PantrySheet open={open === 'pantry'} onClose={() => setOpen(null)} />
      <CatalogSheet open={open === 'catalog'} onClose={() => setOpen(null)} />
      <TidySheet open={open === 'tidy'} onClose={() => setOpen(null)} />
      <CookableSheet open={open === 'cookable'} onClose={() => setOpen(null)} />
      <HistorySheet open={open === 'history'} onClose={() => setOpen(null)} />
      <BackupSheet open={open === 'backup'} onClose={() => setOpen(null)} />
    </Screen>
  )
}

function Row(props: { label: string; detail?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised px-3 text-left"
    >
      <span>{props.label}</span>
      <span className="shrink-0 text-sm text-ink-muted">{props.detail ?? '›'}</span>
    </button>
  )
}
