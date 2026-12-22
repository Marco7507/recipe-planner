import { useState } from 'react'
import { useBackupService } from '../../container-context'
import type { BackupSummary } from '../../../application/services/backup-service'
import { Download, Upload } from 'lucide-react'
import { Button } from '../button'
import { fr } from '../../i18n/fr'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'
import { useToast } from '../toast'
import { TestId } from '../../test-ids'

/** Export and restore — the only safety net while the app is local-only (§8.6). */
export function BackupSheet(props: SettingsSheetProps) {
  const backup = useBackupService()
  const toast = useToast()
  const [pending, setPending] = useState<{ json: string; summary: BackupSummary } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)

  const download = async () => {
    try {
      const json = await backup.exportToJson()
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `popote-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()

      // Revoking at once cancels the download in Safari, and so on an iPhone.
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (cause) {
      console.error(cause)
      setError(fr.common.error)
    }
  }

  const pick = async (file: File) => {
    setError(null)

    try {
      const json = await file.text()
      setPending({ json, summary: await backup.summarize(json) })
    } catch {
      setError(fr.settings.backupInvalid)
    }
  }

  const restore = async () => {
    if (!pending || restoring) {
      return
    }

    setRestoring(true)

    try {
      await backup.importFromJson(pending.json)
      setPending(null)
      props.onClose()
      toast({ message: fr.settings.backupDone })
    } catch (cause) {
      console.error(cause)
      setPending(null)
      setError(fr.settings.backupInvalid)
    } finally {
      setRestoring(false)
    }
  }

  return (
    <Sheet open={props.open} title={fr.settings.backup} onClose={props.onClose}>
      <Button
        variant="secondary"
        size="lg"
        fullWidth
        icon={<Download size={17} />}
        onClick={() => void download()}
        data-testid={TestId.BackupExport}
      >
        {fr.settings.backupExport}
      </Button>

      <label className="mt-2 flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised font-medium hover:border-line-strong hover:bg-surface-sunken">
        <Upload size={17} />
        {fr.settings.backupImport}
        <input
          type="file"
          data-testid={TestId.BackupImport}
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]

            // Cleared, so picking the same file again — after cancelling the
            // confirmation, say — still triggers a change.
            event.target.value = ''

            if (file) {
              void pick(file)
            }
          }}
        />
      </label>

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}

      <Sheet
        open={pending !== null}
        title={fr.settings.backupImportConfirm}
        onClose={() => setPending(null)}
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="bg-danger"
            disabled={restoring}
            onClick={() => void restore()}
            data-testid={TestId.BackupImportConfirm}
          >
            {fr.common.confirm}
          </Button>
        }
      >
        {pending ? (
          <>
            <p className="text-sm">
              {fr.settings.backupImportExplain(
                `${pending.summary.recipes} recettes, ${pending.summary.ingredients} ingrédients, ${pending.summary.shoppingLists} listes, ${pending.summary.cookLogs} repas cuisinés, ${pending.summary.photos} photos`,
              )}
            </p>
            <p className="mt-3 text-sm text-danger">{fr.settings.backupImportWarning}</p>
          </>
        ) : null}
      </Sheet>
    </Sheet>
  )
}
