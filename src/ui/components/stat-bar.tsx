/**
 * One row of a ranked list: the label, the value in words, and a bar that
 * reinforces the comparison. The bar is decoration — every value is written
 * out, so nothing here is encoded in colour alone.
 */
export function StatBar(props: { label: string; value: string; ratio: number; muted?: boolean }) {
  return (
    <li className="py-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm">{props.label}</span>
        <span className="shrink-0 text-sm tabular-nums text-ink-muted">{props.value}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-line" aria-hidden>
        <div
          className={`h-full rounded-full ${props.muted ? 'bg-ink-muted' : 'bg-accent'}`}
          style={{ width: `${Math.max(2, Math.round(props.ratio * 100))}%` }}
        />
      </div>
    </li>
  )
}

export function StatSection(props: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="py-4">
      <h2 className="font-semibold">{props.title}</h2>
      {props.hint ? <p className="text-sm text-ink-muted">{props.hint}</p> : null}
      <div className="mt-2">{props.children}</div>
    </section>
  )
}
