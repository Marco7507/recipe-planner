import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Plus, Search } from 'lucide-react'
import type { AppSettings } from '../../domain/model/app-settings'
import type { Ingredient } from '../../domain/model/ingredient'
import { inferAisle } from '../../domain/services/infer-aisle'
import { parseQuickAdd } from '../../domain/services/parse-quick-add'
import { matchKey } from '../../domain/text'
import { formatAisle } from '../format/aisle-label'
import { formatQuantity } from '../format/quantity'
import { fr } from '../i18n/fr'
import { TestId } from '../test-ids'

/**
 * The sticky quick-add field of SPEC.md §8.1, with a live parse preview and
 * suggestions from the catalogue.
 *
 * Everything here is computed locally from the catalogue the screen already
 * subscribes to, so both the chip and the suggestions update on the keystroke
 * rather than a round trip later.
 */

const MAX_SUGGESTIONS = 6

export function QuickAddField(props: {
  ingredients: readonly Ingredient[]
  settings?: AppSettings | undefined
  onSubmit: (text: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [highlighted, setHighlighted] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => {
    if (draft.trim() === '') {
      return null
    }

    const parse = parseQuickAdd(draft, props.ingredients)

    if (parse.name === '') {
      return null
    }

    return { ...parse, aisle: parse.ingredient?.aisle ?? inferAisle(parse.name) }
  }, [draft, props.ingredients])

  /**
   * Suggestions match on the folded name, so accents and plurals do not get in
   * the way. An exact hit is not worth suggesting — it is already what you typed.
   */
  const suggestions = useMemo(() => {
    if (!parsed) {
      return []
    }

    const needle = matchKey(parsed.name)

    if (needle.length < 2) {
      return []
    }

    return props.ingredients
      .filter((ingredient) => {
        const key = matchKey(ingredient.name)
        const aliases = ingredient.aliases.map(matchKey)
        return key !== needle && [key, ...aliases].some((candidate) => candidate.includes(needle))
      })
      .sort((a, b) => {
        // Names that start with what was typed come first.
        const starts = (name: string) => (matchKey(name).startsWith(needle) ? 0 : 1)
        return starts(a.name) - starts(b.name) || a.name.length - b.name.length
      })
      .slice(0, MAX_SUGGESTIONS)
  }, [parsed, props.ingredients])

  /**
   * The text minus the ingredient name — "2 kg " in "2 kg pommes de terre".
   *
   * Measured against the trimmed draft: phone keyboards add a space after a
   * predicted word, the parsed name has none, and slicing the raw draft left a
   * stray letter behind ("tom " + "tomates cerises" → "ttomates cerises").
   */
  const prefix = parsed ? quantityPrefix(draft, parsed.name) : ''

  const submit = (text: string) => {
    if (text.trim() === '') {
      return
    }

    props.onSubmit(text)
    setDraft('')
    setHighlighted(0)
    inputRef.current?.focus()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length === 0) {
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted((current) => (current + 1) % suggestions.length)
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((current) => (current - 1 + suggestions.length) % suggestions.length)
    }
  }

  const onSubmitForm = (event: React.FormEvent) => {
    event.preventDefault()
    const chosen = suggestions[highlighted]

    // Enter takes the highlighted suggestion only once it has been moved to.
    if (chosen && highlighted > 0) {
      submit(prefix + chosen.name)
      return
    }

    submit(draft)
  }

  return (
    <form onSubmit={onSubmitForm} className="px-4 pb-3">
      <div className="relative flex items-center">
        <Search size={18} className="pointer-events-none absolute left-4 text-ink-faint" />

        <input
          ref={inputRef}
          data-testid={TestId.QuickAddInput}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setHighlighted(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={fr.list.quickAddPlaceholder}
          aria-label={fr.list.quickAddPlaceholder}
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          className="min-h-12 w-full rounded-2xl border border-line bg-surface-raised pr-12 pl-11 shadow-sm outline-none placeholder:text-ink-faint focus:border-accent focus:ring-4 focus:ring-accent/12"
        />

        <AnimatePresence>
          {draft.trim() !== '' ? (
            <motion.button
              type="submit"
              aria-label={fr.common.add}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              className="absolute right-1.5 flex size-9 items-center justify-center rounded-xl bg-accent text-accent-ink active:scale-90"
            >
              <Plus size={19} strokeWidth={2.6} />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {parsed ? (
          <motion.div
            key="preview"
            data-testid={TestId.QuickAddPreview}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-2 flex flex-wrap items-center gap-1.5"
          >
            {parsed.quantity !== null && parsed.unit !== null ? (
              <span className="rounded-lg bg-accent-soft px-2 py-1 text-xs font-semibold text-accent-soft-ink tabular-nums">
                {formatQuantity({ value: parsed.quantity, unit: parsed.unit })}
              </span>
            ) : null}

            <span className="truncate text-sm font-medium">
              {parsed.ingredient?.name ?? parsed.name}
            </span>

            <span className="min-w-0 text-xs wrap-break-word text-ink-faint">
              · {formatAisle(parsed.aisle, props.settings)}
            </span>
          </motion.div>
        ) : (
          <motion.p
            key="hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-2 truncate text-xs text-ink-faint"
          >
            {fr.list.quickAddHint}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {suggestions.length > 0 ? (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-card"
            role="listbox"
            aria-label={fr.list.suggestions}
          >
            {suggestions.map((ingredient, index) => (
              <li key={ingredient.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === highlighted}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => submit(prefix + ingredient.name)}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left text-sm ${
                    index === highlighted ? 'bg-surface-sunken' : ''
                  }`}
                >
                  <span className="truncate">{ingredient.name}</span>
                  <span className="flex max-w-[50%] shrink-0 items-center gap-2 text-xs text-ink-faint">
                    <span className="truncate">
                      {formatAisle(ingredient.aisle, props.settings)}
                    </span>
                    {index === highlighted ? (
                      <CornerDownLeft size={13} className="shrink-0" />
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </form>
  )
}

function quantityPrefix(draft: string, name: string): string {
  const trimmed = draft.trimEnd()

  if (!trimmed.toLowerCase().endsWith(name.toLowerCase())) {
    return ''
  }

  return trimmed.slice(0, trimmed.length - name.length)
}
