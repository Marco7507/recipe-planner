import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { IngredientUse } from '../../../application/services/catalog-service'
import { IngredientInUseError, IngredientNameTakenError } from '../../../domain/errors'
import type { Ingredient } from '../../../domain/model/ingredient'
import { findSimilarIngredients } from '../../../domain/services/find-similar-ingredients'
import { useCatalogService } from '../../container-context'
import { useSubscribable } from '../../hooks/use-subscribable'
import { fr } from '../../i18n/fr'
import { Button } from '../button'
import { Field, TextInput } from '../form-field'

const MAX_SUGGESTIONS = 3

/**
 * Corrects the name of an ingredient, or replaces it by the one it duplicates
 * (SPEC.md §8.6). Shown in place of the screen it was opened from — the aisles
 * of the tidy-up, the fields of the catalogue — so both stay uncluttered.
 */
export function IngredientNameForm(props: {
  ingredient: Ingredient
  /** For a screen that has no delete button of its own. */
  canDelete?: boolean
  onClose: () => void
  /** The ingredient no longer exists: deleted, or replaced by another. */
  onGone: () => void
}) {
  const { ingredient } = props
  const catalog = useCatalogService()
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const others = (ingredients.data ?? []).filter((item) => item.id !== ingredient.id)

  const [name, setName] = useState(ingredient.name)
  const [mergeInto, setMergeInto] = useState<Ingredient | null>(null)
  const [deleting, setDeleting] = useState<IngredientUse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const similar = findSimilarIngredients(name, others, MAX_SUGGESTIONS)

  const run = async (command: () => Promise<void>) => {
    setError('')
    setBusy(true)

    try {
      await command()
    } catch (cause) {
      setError(
        cause instanceof IngredientInUseError
          ? fr.settings.ingredientInUse(cause.recipeNames)
          : fr.common.error,
      )
    } finally {
      setBusy(false)
    }
  }

  const rename = () =>
    run(async () => {
      try {
        await catalog.renameIngredient(ingredient.id, name)
        props.onClose()
      } catch (cause) {
        const existing =
          cause instanceof IngredientNameTakenError
            ? others.find((item) => item.id === cause.existingId)
            : undefined

        if (!existing) {
          throw cause
        }

        setMergeInto(existing)
      }
    })

  // Most ingredients to tidy came with a recipe: say so at the first tap
  // instead of asking to confirm something that will be refused.
  const askToDelete = () =>
    run(async () => {
      const use = await catalog.findIngredientUse(ingredient.id)

      if (use.recipeNames.length > 0) {
        throw new IngredientInUseError(use.recipeNames)
      }

      setDeleting(use)
    })

  const backToForm = () => {
    setMergeInto(null)
    setDeleting(null)
    setError('')
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void rename()
  }

  const alert = error ? (
    <p role="alert" className="text-sm">
      {error}
    </p>
  ) : null

  if (mergeInto) {
    return (
      <div className="space-y-4">
        <Question
          title={fr.settings.ingredientMergeConfirm(ingredient.name, mergeInto.name)}
          detail={fr.settings.ingredientMergeExplain(mergeInto.name)}
        />
        {alert}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={backToForm}>
            {fr.common.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await catalog.mergeIngredient(ingredient.id, mergeInto.id)
                props.onGone()
              })
            }
          >
            {fr.settings.ingredientMerge}
          </Button>
        </div>
      </div>
    )
  }

  if (deleting) {
    return (
      <div className="space-y-4">
        <Question
          title={fr.settings.ingredientDeleteConfirm(ingredient.name)}
          detail={deleting.isOnList ? fr.settings.ingredientDeleteFromList : null}
        />
        {alert}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={backToForm}>
            {fr.common.cancel}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await catalog.discardIngredient(ingredient.id)
                props.onGone()
              })
            }
          >
            {fr.common.delete}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label={fr.settings.ingredientName}>
        <TextInput
          required
          value={name}
          disabled={busy}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value)
            setError('')
          }}
          className="mt-1 w-full"
        />
      </Field>

      {similar.length > 0 ? (
        <div>
          <p className="text-sm font-medium">{fr.settings.ingredientSimilar}</p>
          <p className="text-sm text-ink-muted">{fr.settings.ingredientSimilarHint}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {similar.map((item) => (
              <li key={item.id} className="max-w-full">
                <Button
                  variant="soft"
                  className="max-w-full py-2 text-left wrap-anywhere"
                  disabled={busy}
                  onClick={() => {
                    setError('')
                    setMergeInto(item)
                  }}
                >
                  {item.name}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {alert}

      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={props.onClose}>
          {fr.common.cancel}
        </Button>
        <Button type="submit" variant="primary" disabled={busy || name.trim() === ''}>
          {fr.common.save}
        </Button>
      </div>
      {props.canDelete ? (
        <Button
          variant="danger"
          fullWidth
          icon={<Trash2 size={17} />}
          disabled={busy}
          onClick={() => void askToDelete()}
        >
          {fr.settings.ingredientDelete}
        </Button>
      ) : null}
    </form>
  )
}

function Question(props: { title: string; detail: string | null }) {
  return (
    <div>
      <p className="font-medium wrap-break-word">{props.title}</p>
      {props.detail ? <p className="mt-1 text-sm text-ink-muted">{props.detail}</p> : null}
    </div>
  )
}
