import { formatNumber } from '../format/quantity'

/**
 * Servings go in half steps and never below a half portion (§14.4).
 */
export function Stepper(props: {
  value: number
  onChange: (value: number) => void
  label: string
  step?: number
  min?: number
  max?: number
  suffix?: string
}) {
  const step = props.step ?? 0.5
  const min = props.min ?? 0.5
  const max = props.max ?? 99
  const set = (value: number) => props.onChange(Math.min(max, Math.max(min, value)))

  return (
    <div className="flex items-center gap-1" role="group" aria-label={props.label}>
      <button
        type="button"
        className="min-h-11 min-w-11 rounded-full border border-line text-lg disabled:opacity-40"
        onClick={() => set(props.value - step)}
        disabled={props.value <= min}
        aria-label={`${props.label} −`}
      >
        −
      </button>
      <span className="min-w-12 text-center tabular-nums">
        {formatNumber(props.value)}
        {props.suffix ? ` ${props.suffix}` : ''}
      </span>
      <button
        type="button"
        className="min-h-11 min-w-11 rounded-full border border-line text-lg disabled:opacity-40"
        onClick={() => set(props.value + step)}
        disabled={props.value >= max}
        aria-label={`${props.label} +`}
      >
        +
      </button>
    </div>
  )
}
