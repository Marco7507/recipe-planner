import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useImportService } from '../container-context'
import type { RecipeDraft } from '../../domain/services/parse-recipe-document'
import { Wand2 } from 'lucide-react'
import { Button } from './button'
import { fr } from '../i18n/fr'
import { Sheet } from './sheet'

/**
 * « Coller une recette » (SPEC.md §7). It ends on the edit screen, pre-filled: a
 * parsed recipe is never written straight to the database.
 */

export interface ImportedDraftState {
  readonly draft: RecipeDraft
}

export function ImportSheet(props: { open: boolean; onClose: () => void }) {
  const imports = useImportService()
  const navigate = useNavigate()

  const [html, setHtml] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await imports.importFromHtml(html)

      if (!result.ok) {
        setError(fr.import.failures[result.reason] ?? fr.common.error)
        return
      }
      props.onClose()
      setHtml('')
      void navigate('/recipes/new', { state: { draft: result.draft } satisfies ImportedDraftState })
    } catch (cause) {
      console.error(cause)
      setError(fr.common.error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={props.open}
      title={fr.import.pasteTitle}
      onClose={props.onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Wand2 size={17} />}
          onClick={() => void run()}
          disabled={busy || html.trim() === ''}
        >
          {fr.import.pasteAction}
        </Button>
      }
    >
      <textarea
        value={html}
        onChange={(event) => setHtml(event.target.value)}
        placeholder={fr.import.pastePlaceholder}
        aria-label={fr.import.pasteTitle}
        rows={8}
        className="w-full rounded-xl border border-line bg-surface-raised p-3 font-mono text-xs outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
      />
      <p className="mt-1 text-xs text-ink-muted">{fr.import.pasteHint}</p>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
    </Sheet>
  )
}
