import { useState } from 'react'
import { archiveDate, type ShoppingList } from '../../../domain/model/shopping-list'
import { useShoppingListService } from '../../container-context'
import { Button } from '../button'
import { formatDate } from '../../format/date'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'
import { useToast } from '../toast'
import { TestId } from '../../test-ids'

function dateLabel(list: ShoppingList): string {
  const date = archiveDate(list)
  return date === null ? fr.settings.historyDateUnknown : formatDate(date)
}

/** Archived lists, with "Refaire cette liste" (§8.6). */
export function HistorySheet(props: SettingsSheetProps) {
  const shoppingList = useShoppingListService()
  const toast = useToast()
  const [restoring, setRestoring] = useState<string | null>(null)

  const restore = async (listId: string) => {
    setRestoring(listId)

    try {
      const added = await shoppingList.restoreArchivedList(listId)
      toast({ message: added > 0 ? fr.settings.historyRestored : fr.settings.historyNothingToAdd })
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
    } finally {
      setRestoring(null)
    }
  }
  const archived = useSubscribable(() => shoppingList.observeArchivedLists(30), [shoppingList])
  const lists = archived.data ?? []

  return (
    <Sheet open={props.open} title={fr.settings.history} onClose={props.onClose}>
      {lists.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">{fr.settings.historyEmpty}</p>
      ) : null}
      <ul className="space-y-2">
        {lists.map((list) => (
          <li
            key={list.id}
            data-testid={TestId.HistoryEntry}
            className="flex items-center gap-3 rounded-2xl border border-line bg-surface-raised p-3"
          >
            <span className="min-w-0 flex-1 truncate text-sm">
              {fr.settings.historyEntry(
                dateLabel(list),
                list.recipeEntries.length + list.freeItems.length,
              )}
            </span>
            <Button
              variant="secondary"
              disabled={restoring !== null}
              onClick={() => void restore(list.id)}
            >
              {fr.settings.historyRestore}
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
