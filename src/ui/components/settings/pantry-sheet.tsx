import { useRef, useState } from 'react'
import { useCatalogService } from '../../container-context'
import type { Ingredient } from '../../../domain/model/ingredient'
import { matchKey } from '../../../domain/text'
import { Plus, X } from 'lucide-react'
import { Button, IconButton } from '../button'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import { useToast } from '../toast'
import type { SettingsSheetProps } from './sheet-props'

/** Pantry staples: what you always have, and whether to hide it (§8.6). */
export function PantrySheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const toast = useToast()
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const all = ingredients.data ?? []
  const staples = all.filter((item) => item.isPantryStaple)
  const needle = matchKey(search)
  const matching = needle === '' ? [] : all.filter((item) => matchKey(item.name).includes(needle))
  const exact = matching.filter((item) => matchKey(item.name) === needle)
  const matches = matching.filter((item) => !item.isPantryStaple).slice(0, 20)
  // Prefer an exact name, including staples, so pressing Enter on an ingredient
  // already in the pantry cannot add a different, partially matching one.
  const candidates = exact.length > 0 ? exact : matches
  const target = candidates.length === 1 ? candidates[0] : undefined
  const canAdd = target !== undefined && !target.isPantryStaple
  const status = target?.isPantryStaple
    ? fr.settings.pantryAlreadyAdded
    : matches.length === 0
      ? fr.settings.pantryNoMatches
      : fr.settings.pantryChooseMatch

  const add = async (item: Ingredient) => {
    setAdding(true)

    try {
      await catalog.setPantryStaple(item.id, true)
      setSearch('')
      input.current?.focus()
      toast({ message: fr.settings.pantryAdded(item.name) })
    } catch {
      toast({ message: fr.common.error })
    } finally {
      setAdding(false)
    }
  }

  return (
    <Sheet open={props.open} title={fr.settings.pantry} onClose={props.onClose}>
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span>{fr.settings.pantryHide}</span>
        <input
          type="checkbox"
          checked={settings.data?.hidePantryStaples ?? true}
          className="size-6 accent-[var(--color-accent)]"
          onChange={(event) =>
            void catalog.updateSettings({ hidePantryStaples: event.target.checked })
          }
        />
      </label>
      <p className="text-sm text-ink-muted">{fr.settings.pantryHint}</p>

      <form
        className="mt-4 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()

          if (canAdd && !adding) {
            void add(target)
          }
        }}
      >
        <input
          ref={input}
          type="search"
          value={search}
          readOnly={adding}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={fr.settings.pantrySearch}
          aria-label={fr.settings.pantrySearch}
          enterKeyHint="done"
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
        />
        <Button
          type="submit"
          variant="primary"
          icon={<Plus size={17} aria-hidden />}
          aria-label={fr.settings.pantryAdd}
          disabled={!canAdd || adding}
          className="min-h-12 shrink-0"
        >
          {fr.common.add}
        </Button>
      </form>

      {needle !== '' && !ingredients.isLoading && !canAdd ? (
        <p role="status" className="mt-2 text-sm text-ink-muted">
          {status}
        </p>
      ) : null}

      {matches.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {matches.map((item) => (
            <li key={item.id}>
              <Button
                fullWidth
                className="text-left"
                aria-label={fr.settings.pantryAddItem(item.name)}
                disabled={adding}
                onClick={() => void add(item)}
              >
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="flex shrink-0 items-center gap-1 text-accent">
                  <Plus size={16} aria-hidden />
                  {fr.common.add}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="mt-4 space-y-1">
        {staples.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-2xl bg-surface-sunken px-3">
            <span className="flex-1 truncate py-2">{item.name}</span>

            <IconButton
              label={`${fr.common.delete} ${item.name}`}
              className="text-ink-faint hover:bg-danger-soft hover:text-danger"
              onClick={() => void catalog.setPantryStaple(item.id, false)}
            >
              <X size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
