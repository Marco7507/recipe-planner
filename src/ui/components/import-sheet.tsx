import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useImportService } from '../container-context'
import type { RecipeDraft } from '../../domain/services/parse-recipe-document'
import { Wand2 } from 'lucide-react'
import { Button } from './button'
import { fr } from '../i18n/fr'
import { Sheet } from './sheet'

/**
 * The two import paths of SPEC.md §7. Both end the same way: on the edit
 * screen, pre-filled. A parsed recipe is never written straight to the database.
 */

export interface ImportedDraftState {
  readonly draft: RecipeDraft
}

export function ImportSheet(props: { mode: 'url' | 'paste' | null; onClose: () => void }) {
  const imports = useImportService()
  const navigate = useNavigate()

  const [url, setUrl] = useState('')
  const [html, setHtml] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const result =
        props.mode === 'url'
          ? await imports.importFromUrl(url.trim())
          : await imports.importFromHtml(html)

      if (!result.ok) {
        setError(fr.import.failures[result.reason] ?? fr.common.error)
        return
      }
      props.onClose()
      setUrl('')
      setHtml('')
      void navigate('/recipes/new', { state: { draft: result.draft } satisfies ImportedDraftState })
    } catch (cause) {
      console.error(cause)
      setError(fr.common.error)
    } finally {
      setBusy(false)
    }
  }

  const isUrl = props.mode === 'url'

  return (
    <Sheet
      open={props.mode !== null}
      title={isUrl ? fr.import.urlTitle : fr.import.pasteTitle}
      onClose={props.onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Wand2 size={17} />}
          onClick={() => void run()}
          disabled={busy || (isUrl ? url.trim() === '' : html.trim() === '')}
        >
          {isUrl ? fr.import.urlAction : fr.import.pasteAction}
        </Button>
      }
    >
      {isUrl ? (
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder={fr.import.urlPlaceholder}
          aria-label={fr.import.urlTitle}
          inputMode="url"
          className="min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
        />
      ) : (
        <>
          <textarea
            value={html}
            onChange={(event) => setHtml(event.target.value)}
            placeholder={fr.import.pastePlaceholder}
            aria-label={fr.import.pasteTitle}
            rows={8}
            className="w-full rounded-xl border border-line bg-surface-raised p-3 font-mono text-xs outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
          />
          <p className="mt-1 text-xs text-ink-muted">{fr.import.pasteHint}</p>
        </>
      )}
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
    </Sheet>
  )
}
