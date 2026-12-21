import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { AddToLibraryResult } from '../../application/services/discover-service'
import { useContainer } from '../container-context'
import { useToast } from '../components/toast'
import { fr } from '../i18n/fr'

/**
 * The heart of « Découvrir » (SPEC.md §5.11): one tap adds a catalogue recipe
 * to the book, and the toast's « Annuler » takes it out again — the same
 * safety as every other one-tap change in the app (§8.1).
 */
export function useAddToLibrary() {
  const { discover, recipeBook } = useContainer()
  const toast = useToast()
  const navigate = useNavigate()
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())

  const settle = (id: string) =>
    setPending((current) => {
      const next = new Set(current)
      next.delete(id)
      return next
    })

  /**
   * Adds the recipe and says so. Resolves to the result, or `null` when the
   * add failed and the toast has already explained why.
   */
  const add = async (
    catalogId: string,
    options: {
      readonly message?: string
      readonly then?: (recipeId: string) => Promise<void>
    } = {},
  ): Promise<AddToLibraryResult | null> => {
    setPending((current) => new Set(current).add(catalogId))

    try {
      const result = await discover.addToLibrary(catalogId)

      if (!result.ok) {
        toast({ message: fr.discover.failures[result.reason] })
        return null
      }

      if (options.then) {
        await options.then(result.recipe.id)
      }

      const recipeId = result.recipe.id

      if (result.alreadyInLibrary) {
        toast({
          message: options.message ?? fr.discover.alreadyInLibrary,
          actionLabel: fr.discover.open,
          onAction: () => void navigate(`/recipes/${recipeId}`),
        })

        return result
      }

      toast({
        message: options.message ?? fr.discover.added,
        actionLabel: fr.common.undo,
        // The recipe book's own delete: it also takes the dish off the list.
        onAction: () => void recipeBook.delete(recipeId),
      })

      return result
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
      return null
    } finally {
      settle(catalogId)
    }
  }

  return { add, pending }
}
