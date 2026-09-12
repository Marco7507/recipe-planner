import type { ReactNode } from 'react'

/** Every settings sheet is opened and closed by the Réglages index. */
export interface SettingsSheetProps {
  readonly open: boolean
  readonly onClose: () => void
}

export function SheetHint(props: { children: ReactNode }) {
  return <p className="mb-3 text-sm text-ink-muted">{props.children}</p>
}
