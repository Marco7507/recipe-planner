import { useEffect, useId, useState, type ReactNode } from 'react'
import {
  Carrot,
  ChefHat,
  ChevronRight,
  Database,
  History,
  ListOrdered,
  Package,
  Users,
  Wand2,
} from 'lucide-react'
import { useCatalogService } from '../container-context'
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

  return (
    <Screen title={fr.settings.title}>
      <div className="space-y-6 py-4">
        {storageIsTight ? (
          <p className="rounded-2xl border border-danger/50 bg-danger-soft p-4 text-sm text-danger">
            {fr.settings.storageWarning}
          </p>
        ) : null}

        <Group title={fr.settings.groupDaily}>
          <Row
            icon={<ChefHat size={18} />}
            label={fr.settings.cookable}
            hint={fr.settings.cookableHint}
            onClick={() => setOpen('cookable')}
          />
          <Row
            icon={<History size={18} />}
            label={fr.settings.history}
            hint={fr.settings.historyHint}
            testId={TestId.SettingsHistory}
            onClick={() => setOpen('history')}
          />
        </Group>

        <Group title={fr.settings.groupIngredients}>
          <Row
            icon={<Wand2 size={18} />}
            label={fr.settings.tidy}
            hint={pendingTidy > 0 ? fr.settings.tidyCount(pendingTidy) : fr.settings.tidyDone}
            highlighted={pendingTidy > 0}
            onClick={() => setOpen('tidy')}
          />
          <Row
            icon={<Carrot size={18} />}
            label={fr.settings.catalog}
            hint={fr.settings.catalogCount(ingredients.data?.length ?? 0)}
            onClick={() => setOpen('catalog')}
          />
          <Row
            icon={<Package size={18} />}
            label={fr.settings.pantry}
            hint={fr.settings.pantryRowHint}
            onClick={() => setOpen('pantry')}
          />
          <Row
            icon={<ListOrdered size={18} />}
            label={fr.settings.aisles}
            hint={fr.settings.aislesHint}
            onClick={() => setOpen('aisles')}
          />
        </Group>

        <Group title={fr.settings.groupPreferences}>
          <div className="flex min-h-16 items-center gap-3 py-2 pr-2 pl-4">
            <Users size={18} className="shrink-0 text-ink-faint" />
            <span className="min-w-0 flex-1">{fr.settings.defaultServings}</span>
            <Stepper
              value={settings.data?.defaultServings ?? 2}
              label={fr.settings.defaultServings}
              onChange={(value) => void catalog.updateSettings({ defaultServings: value })}
            />
          </div>
        </Group>

        <Group title={fr.settings.groupData}>
          <Row
            icon={<Database size={18} />}
            label={fr.settings.backup}
            hint={fr.settings.backupHint}
            testId={TestId.SettingsBackup}
            onClick={() => setOpen('backup')}
          />
        </Group>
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

function Group(props: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-semibold text-ink-muted">{props.title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-raised">
        {props.children}
      </div>
    </section>
  )
}

function Row(props: {
  icon: ReactNode
  label: string
  /** What is behind the row, or how many things wait there. */
  hint: string
  /** Something waits behind this row. */
  highlighted?: boolean
  testId?: string
  onClick: () => void
}) {
  const id = useId()

  // The hint describes the button rather than naming it, so a screen reader
  // announces « Placard », then what it is for.
  return (
    <button
      type="button"
      onClick={props.onClick}
      data-testid={props.testId}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-hint`}
      className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-sunken"
    >
      <span className="shrink-0 text-ink-faint">{props.icon}</span>
      <span className="min-w-0 flex-1">
        <span id={`${id}-label`} className="block">
          {props.label}
        </span>
        <span
          id={`${id}-hint`}
          className={`block text-sm ${props.highlighted ? 'font-medium text-accent' : 'text-ink-muted'}`}
        >
          {props.hint}
        </span>
      </span>
      <ChevronRight size={17} className="shrink-0 text-ink-faint" />
    </button>
  )
}
