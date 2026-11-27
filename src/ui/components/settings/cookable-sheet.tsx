import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useRecipeService } from '../../container-context'
import type { CookableRecipe } from '../../../domain/services/find-cookable-recipes'
import { Button } from '../button'
import { fr } from '../../i18n/fr'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'

/** "Qu'est-ce que je peux cuisiner ?" — the three sections of §5.9. */
export function CookableSheet(props: SettingsSheetProps) {
  const recipeBook = useRecipeService()
  const [results, setResults] = useState<readonly CookableRecipe[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // Each opening starts afresh: the list may have changed since the last one.
  useEffect(() => {
    if (!props.open) {
      setResults(null)
      setFailed(false)
    }
  }, [props.open])

  const run = async () => {
    setBusy(true)
    setFailed(false)

    try {
      setResults(await recipeBook.findCookableRecipes())
    } catch (cause) {
      console.error(cause)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const sections = useMemo(
    () =>
      [
        [fr.settings.cookableReady, (results ?? []).filter((entry) => entry.missingCount === 0)],
        [
          fr.settings.cookableMissingOne,
          (results ?? []).filter((entry) => entry.missingCount === 1),
        ],
        [
          fr.settings.cookableMissingTwo,
          (results ?? []).filter((entry) => entry.missingCount === 2),
        ],
      ] as const,
    [results],
  )

  return (
    <Sheet open={props.open} title={fr.settings.cookable} onClose={props.onClose}>
      <Button variant="secondary" size="lg" fullWidth onClick={() => void run()} disabled={busy}>
        {fr.settings.cookableFromList}
      </Button>

      {failed ? <p className="mt-3 text-sm text-danger">{fr.common.error}</p> : null}

      {results !== null && results.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">{fr.settings.cookableEmpty}</p>
      ) : null}

      {sections.map(([title, entries]) =>
        entries.length === 0 ? null : (
          <section key={title} className="mt-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
              {title}
            </h3>
            <ul className="mt-2 space-y-1">
              {entries.map((entry) => (
                <li key={entry.recipe.id}>
                  <Link
                    to={`/recipes/${entry.recipe.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised px-3 hover:border-accent"
                    onClick={props.onClose}
                  >
                    <span className="truncate">{entry.recipe.name}</span>
                    <span className="shrink-0 text-sm text-ink-muted">
                      {entry.missing.map((item) => item.name).join(', ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </Sheet>
  )
}
