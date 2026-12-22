import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { ArrowLeft, Download, FileText, TriangleAlert } from 'lucide-react'
import type { RecipeInput } from '../../application/services/recipe-service'
import type { TextRecipe } from '../../domain/services/parse-recipe-text'
import { matchKey } from '../../domain/text'
import { useImportService, useRecipeService } from '../container-context'
import { formatDuration } from '../format/date'
import { fr } from '../i18n/fr'
import { Button } from './button'
import { Sheet } from './sheet'
import { useToast } from './toast'
import { TestId } from '../test-ids'

/**
 * Importing several recipes at once from plain text — pasted, or read from a
 * .txt or .md file. Two steps: the text, then the recipes found in it, each
 * with a checkbox, so nothing is written that you have not seen. A recipe whose
 * name is already in the book starts unticked rather than being doubled.
 */

enum Step {
  Text = 'text',
  Review = 'review',
}

interface Candidate {
  readonly recipe: TextRecipe
  readonly isDuplicate: boolean
}

export function BulkImportSheet(props: {
  open: boolean
  onClose: () => void
  existingNames: readonly string[]
}) {
  const imports = useImportService()
  const recipeBook = useRecipeService()
  const toast = useToast()

  const [step, setStep] = useState<Step>(Step.Text)
  const [text, setText] = useState('')
  const [candidates, setCandidates] = useState<readonly Candidate[]>([])
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const close = () => {
    setStep(Step.Text)
    setText('')
    setCandidates([])
    setError(null)
    props.onClose()
  }

  const readFile = async (file: File) => {
    setError(null)

    try {
      setText(await file.text())
    } catch (cause) {
      console.error(cause)
      setError(fr.bulkImport.fileError)
    }
  }

  const analyse = () => {
    const existing = new Set(props.existingNames.map(matchKey))
    const seen = new Set<string>()

    const found = imports.readRecipesFromText(text).map((recipe) => {
      const key = matchKey(recipe.name)
      const isDuplicate = existing.has(key) || seen.has(key)
      seen.add(key)
      return { recipe, isDuplicate }
    })

    if (found.length === 0) {
      setError(fr.bulkImport.nothingFound)
      return
    }

    setError(null)
    setCandidates(found)
    setSelected(new Set(found.flatMap((candidate, at) => (candidate.isDuplicate ? [] : [at]))))
    setStep(Step.Review)
  }

  const toggle = (index: number) => {
    setSelected((current) => {
      const next = new Set(current)

      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }

      return next
    })
  }

  const save = async () => {
    const inputs = candidates
      .filter((_, at) => selected.has(at))
      .map(({ recipe }): RecipeInput => toInput(recipe))

    setBusy(true)

    try {
      await recipeBook.saveMany(inputs)
      toast({ message: fr.bulkImport.done(inputs.length) })
      close()
    } catch (cause) {
      console.error(cause)
      setError(fr.common.error)
    } finally {
      setBusy(false)
    }
  }

  const isText = step === Step.Text

  return (
    <Sheet
      open={props.open}
      title={fr.bulkImport.title}
      onClose={close}
      footer={
        isText ? (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={analyse}
            data-testid={TestId.BulkImportAnalyse}
            disabled={text.trim() === ''}
          >
            {fr.bulkImport.analyse}
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              icon={<ArrowLeft size={17} />}
              onClick={() => setStep(Step.Text)}
            >
              {fr.bulkImport.back}
            </Button>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              icon={<Download size={17} />}
              onClick={() => void save()}
              data-testid={TestId.BulkImportSave}
              disabled={busy || selected.size === 0}
            >
              {fr.bulkImport.save(selected.size)}
            </Button>
          </div>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {isText ? (
          <motion.div
            key="text"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.16 }}
          >
            <p className="text-sm text-ink-muted">{fr.bulkImport.explain}</p>

            <details className="mt-3 rounded-xl bg-surface-sunken px-3 py-2 text-sm">
              <summary className="min-h-9 cursor-pointer content-center font-medium">
                {fr.bulkImport.exampleTitle}
              </summary>
              <pre className="mt-2 overflow-x-auto pb-2 font-mono text-xs leading-relaxed whitespace-pre text-ink-muted">
                {fr.bulkImport.example}
              </pre>
            </details>

            <textarea
              value={text}
              data-testid={TestId.BulkImportText}
              onChange={(event) => setText(event.target.value)}
              placeholder={fr.bulkImport.placeholder}
              aria-label={fr.bulkImport.title}
              rows={10}
              className="mt-3 w-full rounded-xl border border-line bg-surface-raised p-3 text-base outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
            />

            <label className="mt-2 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised font-medium hover:border-line-strong hover:bg-surface-sunken">
              <FileText size={17} />
              {fr.bulkImport.pickFile}
              <input
                type="file"
                accept=".txt,.md,.markdown,text/plain,text/markdown"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]

                  // Cleared, so the same file can be picked again after an edit.
                  event.target.value = ''

                  if (file) {
                    void readFile(file)
                  }
                }}
              />
            </label>
          </motion.div>
        ) : (
          <motion.div
            key="review"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.16 }}
          >
            <p className="text-sm text-ink-muted">{fr.bulkImport.found(candidates.length)}</p>

            <ul className="mt-3 space-y-2">
              {candidates.map(({ recipe, isDuplicate }, index) => (
                <li key={`${recipe.name}-${index}`} data-testid={TestId.BulkImportCandidate}>
                  <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface-raised p-3 has-checked:border-accent">
                    <input
                      type="checkbox"
                      data-testid={TestId.BulkImportCandidateToggle}
                      checked={selected.has(index)}
                      onChange={() => toggle(index)}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{recipe.name}</span>
                      <span className="block text-sm text-ink-muted">{summary(recipe)}</span>

                      {isDuplicate ? (
                        <span className="mt-1 flex items-center gap-1.5 text-sm text-danger">
                          <TriangleAlert size={14} />
                          {fr.bulkImport.duplicate}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
    </Sheet>
  )
}

function toInput(recipe: TextRecipe): RecipeInput {
  return {
    name: recipe.name,
    ingredientText: recipe.ingredientLines.join('\n'),
    steps: recipe.steps,
    durationMinutes: recipe.durationMinutes,
    ...(recipe.servings === null ? {} : { servings: recipe.servings }),
  }
}

function summary(recipe: TextRecipe): string {
  const parts = [
    fr.bulkImport.ingredientCount(recipe.ingredientLines.length),
    fr.bulkImport.stepCount(recipe.steps.length),
  ]

  if (recipe.servings !== null) {
    parts.push(fr.bulkImport.servings(recipe.servings))
  }

  if (recipe.durationMinutes !== null) {
    parts.push(formatDuration(recipe.durationMinutes))
  }

  return parts.join(' · ')
}
