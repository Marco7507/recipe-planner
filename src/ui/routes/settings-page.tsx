import { useEffect, useState, type ReactNode } from 'react'
import {
  ChefHat,
  ChevronRight,
  Database,
  History,
  Link2,
  ListOrdered,
  Package,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { useCatalogService } from '../container-context'
import { Button } from '../components/button'
import { Screen } from '../components/layout'
import { AislesSheet } from '../components/settings/aisles-sheet'
import { BackupSheet } from '../components/settings/backup-sheet'
import { CatalogSheet } from '../components/settings/catalog-sheet'
import { CookableSheet } from '../components/settings/cookable-sheet'
import { HistorySheet } from '../components/settings/history-sheet'
import { PantrySheet } from '../components/settings/pantry-sheet'
import { TidySheet } from '../components/settings/tidy-sheet'
import { Stepper } from '../components/stepper'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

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
          <p className="rounded-2xl border border-danger/50 bg-danger-soft p-4 text-sm text-danger">
            {fr.settings.storageWarning}
          </p>
        ) : null}

        {pendingTidy > 0 && !tidyDismissed ? (
          <div className="rounded-2xl border border-accent/50 bg-accent-soft/40 p-4">
            <p className="font-medium">{fr.settings.tidyCount(pendingTidy)}</p>
            <p className="mt-1 text-sm text-ink-muted">{fr.settings.tidyExplain}</p>
            <div className="mt-3 flex gap-2">
              <Button
                variant="primary"
                icon={<Sparkles size={16} />}
                className="flex-1"
                onClick={() => setOpen('tidy')}
              >
                {fr.settings.tidy}
              </Button>

              <Button variant="ghost" onClick={() => setTidyDismissed(true)}>
                {fr.settings.tidyDismiss}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-line bg-surface-raised">
          <Row
            icon={<ListOrdered size={18} />}
            label={fr.settings.aisles}
            onClick={() => setOpen('aisles')}
          />
          <Row
            icon={<Package size={18} />}
            label={fr.settings.pantry}
            onClick={() => setOpen('pantry')}
          />
          <Row
            icon={<Database size={18} />}
            label={fr.settings.catalog}
            detail={fr.settings.catalogCount(ingredients.data?.length ?? 0)}
            onClick={() => setOpen('catalog')}
          />
          <Row
            icon={<Wand2 size={18} />}
            label={fr.settings.tidy}
            onClick={() => setOpen('tidy')}
          />
          <Row
            icon={<ChefHat size={18} />}
            label={fr.settings.cookable}
            onClick={() => setOpen('cookable')}
          />
          <Row
            icon={<History size={18} />}
            label={fr.settings.history}
            testId={TestId.SettingsHistory}
            onClick={() => setOpen('history')}
          />
          <Row
            icon={<Database size={18} />}
            label={fr.settings.backup}
            testId={TestId.SettingsBackup}
            onClick={() => setOpen('backup')}
            last
          />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-line bg-surface-raised px-4 py-3">
          <span>{fr.settings.defaultServings}</span>
          <Stepper
            value={settings.data?.defaultServings ?? 2}
            label={fr.settings.defaultServings}
            onChange={(value) => void catalog.updateSettings({ defaultServings: value })}
          />
        </div>

        <label className="block rounded-2xl border border-line bg-surface-raised p-4">
          <span className="flex items-center gap-2 font-medium">
            <Link2 size={17} className="text-ink-faint" />
            {fr.settings.proxy}
          </span>
          <input
            value={proxyValue}
            onChange={(event) => setProxy(event.target.value)}
            onBlur={() => {
              void catalog.updateSettings({
                importProxyUrl: proxyValue.trim() === '' ? null : proxyValue.trim(),
              })

              // Back to the stored value, so a later restore shows through.
              setProxy(null)
            }}
            placeholder={fr.settings.proxyPlaceholder}
            inputMode="url"
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
          />
          <span className="mt-1 block text-sm text-ink-muted">{fr.settings.proxyHint}</span>
        </label>
      </div>

      <AislesSheet open={open === 'aisles'} onClose={() => setOpen(null)} />
      <PantrySheet open={open === 'pantry'} onClose={() => setOpen(null)} />
      <CatalogSheet open={open === 'catalog'} onClose={() => setOpen(null)} />
      <TidySheet open={open === 'tidy'} onClose={() => setOpen(null)} />
      <CookableSheet open={open === 'cookable'} onClose={() => setOpen(null)} />
      <HistorySheet open={open === 'history'} onClose={() => setOpen(null)} />
      <BackupSheet open={open === 'backup'} onClose={() => setOpen(null)} />
    </Screen>
  )
}

function Row(props: {
  icon: ReactNode
  label: string
  detail?: string
  last?: boolean
  testId?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      data-testid={props.testId}
      className={`flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-surface-sunken ${
        props.last ? '' : 'border-b border-line'
      }`}
    >
      <span className="text-ink-faint">{props.icon}</span>
      <span className="flex-1">{props.label}</span>
      {props.detail ? <span className="text-sm text-ink-muted">{props.detail}</span> : null}
      <ChevronRight size={17} className="text-ink-faint" />
    </button>
  )
}
