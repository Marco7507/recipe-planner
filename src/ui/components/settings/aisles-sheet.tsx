import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { Reorder, useDragControls } from 'motion/react'
import { useEffect, useState, type FormEvent } from 'react'
import { AisleError } from '../../../domain/errors'
import {
  Aisle,
  DEFAULT_AISLE_ORDER,
  MAX_AISLE_NAME_LENGTH,
  type AisleId,
} from '../../../domain/model/aisle'
import { useCatalogService } from '../../container-context'
import { formatAisle } from '../../format/aisle-label'
import { useSubscribable } from '../../hooks/use-subscribable'
import { fr } from '../../i18n/fr'
import { Button, IconButton } from '../button'
import { Sheet } from '../sheet'
import { useToast } from '../toast'
import type { SettingsSheetProps } from './sheet-props'

export function AislesSheet(props: SettingsSheetProps) {
  return (
    <Sheet open={props.open} title={fr.settings.aisles} onClose={props.onClose}>
      <AisleManager />
    </Sheet>
  )
}

function AisleManager() {
  const catalog = useCatalogService()
  const toast = useToast()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const saved = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER
  const [order, setOrder] = useState<readonly AisleId[]>(saved)
  const [ordering, setOrdering] = useState(false)
  const [editor, setEditor] = useState<{ id?: AisleId; name: string } | null>(null)
  const savedKey = saved.join(',')

  useEffect(() => {
    setOrder(saved)
  }, [savedKey])

  const reorder = async (next: readonly AisleId[]) => {
    if (next.join(',') === savedKey) {
      return
    }

    setOrdering(true)
    try {
      await catalog.reorderAisles(next)
    } catch {
      setOrder(saved)
      toast({ message: fr.common.error })
    } finally {
      setOrdering(false)
    }
  }

  const move = (from: number, to: number) => {
    const moved = order[from]
    if (moved === undefined || to < 0 || to >= order.length) {
      return
    }

    const next = [...order]
    next.splice(from, 1)
    next.splice(to, 0, moved)
    setOrder(next)
    void reorder(next)
  }

  if (editor) {
    return <AisleEditor {...editor} onClose={() => setEditor(null)} />
  }

  if (!settings.data) {
    return settings.isLoading ? null : <p role="alert">{fr.common.error}</p>
  }

  return (
    <>
      <Button
        variant="primary"
        fullWidth
        icon={<Plus size={17} />}
        disabled={ordering}
        onClick={() => setEditor({ name: '' })}
      >
        {fr.settings.aisleAdd}
      </Button>
      <p className="mt-4 mb-3 text-sm text-ink-muted">{fr.settings.aisleOrderHint}</p>
      <Reorder.Group axis="y" values={[...order]} onReorder={setOrder} className="space-y-1">
        {order.map((aisle, index) => {
          const label = formatAisle(aisle, settings.data)

          return (
            <AisleRow
              key={aisle}
              aisle={aisle}
              label={label}
              disabled={ordering}
              isFirst={index === 0}
              isLast={index === order.length - 1}
              onUp={() => move(index, index - 1)}
              onDown={() => move(index, index + 1)}
              onDrop={() => void reorder(order)}
              onEdit={() => setEditor({ id: aisle, name: label })}
            />
          )
        })}
      </Reorder.Group>
    </>
  )
}

function AisleRow(props: {
  aisle: AisleId
  label: string
  disabled: boolean
  isFirst: boolean
  isLast: boolean
  onUp: () => void
  onDown: () => void
  onDrop: () => void
  onEdit: () => void
}) {
  const controls = useDragControls()

  return (
    <Reorder.Item
      value={props.aisle}
      dragListener={false}
      dragControls={controls}
      onDragEnd={props.onDrop}
      className="flex items-center rounded-2xl border border-line bg-surface-raised px-1"
    >
      <span
        aria-hidden
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-ink-faint active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!props.disabled) {
            controls.start(event)
          }
        }}
      >
        <GripVertical size={18} />
      </span>
      <button
        type="button"
        aria-label={fr.settings.aisleEditLabel(props.label)}
        disabled={props.disabled}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg pr-1 text-left hover:bg-surface-sunken disabled:opacity-45"
        onClick={props.onEdit}
      >
        <span className="min-w-0 flex-1 wrap-break-word py-2">{props.label}</span>
        <Pencil size={15} className="shrink-0 text-ink-muted" aria-hidden />
      </button>
      <IconButton
        label={`${props.label} ↑`}
        disabled={props.isFirst || props.disabled}
        onClick={props.onUp}
      >
        <ArrowUp size={17} />
      </IconButton>
      <IconButton
        label={`${props.label} ↓`}
        disabled={props.isLast || props.disabled}
        onClick={props.onDown}
      >
        <ArrowDown size={17} />
      </IconButton>
    </Reorder.Item>
  )
}

function AisleEditor(props: { id?: AisleId; name: string; onClose: () => void }) {
  const catalog = useCatalogService()
  const [name, setName] = useState(props.name)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const id = props.id

  const submit = async (command: () => Promise<void>) => {
    setError('')
    setSaving(true)

    try {
      await command()
      props.onClose()
    } catch (cause) {
      setError(cause instanceof AisleError ? fr.settings.aisleError[cause.reason] : fr.common.error)
      setSaving(false)
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submit(() => catalog.saveAisle(name, id))
  }

  return (
    <div className="space-y-4">
      {confirming && id !== undefined ? (
        <>
          <p className="font-medium">{fr.settings.aisleDeleteConfirm(props.name)}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              disabled={saving}
              onClick={() => {
                setConfirming(false)
                setError('')
              }}
            >
              {fr.common.cancel}
            </Button>
            <Button
              variant="danger"
              disabled={saving}
              onClick={() => void submit(() => catalog.deleteAisle(id))}
            >
              {fr.common.delete}
            </Button>
          </div>
        </>
      ) : (
        <form className="space-y-4" onSubmit={save}>
          <h3 className="font-medium">
            {id === undefined ? fr.settings.aisleAdd : fr.settings.aisleEdit}
          </h3>
          <label className="block">
            <span className="text-sm font-medium">{fr.settings.aisleName}</span>
            <input
              required
              value={name}
              maxLength={MAX_AISLE_NAME_LENGTH}
              disabled={saving}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent"
            />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button disabled={saving} onClick={props.onClose}>
              {fr.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={saving || name.trim() === ''}>
              {fr.common.save}
            </Button>
          </div>
          {id !== undefined && id !== Aisle.Other ? (
            <Button
              variant="danger"
              fullWidth
              icon={<Trash2 size={17} />}
              disabled={saving}
              onClick={() => {
                setConfirming(true)
                setError('')
              }}
            >
              {fr.settings.aisleDelete}
            </Button>
          ) : null}
        </form>
      )}
      {error ? (
        <p role="alert" className="text-sm">
          {error}
        </p>
      ) : null}
    </div>
  )
}
