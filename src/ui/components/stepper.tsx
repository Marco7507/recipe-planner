import { Minus, Plus } from 'lucide-react'
import { formatNumber } from '../format/quantity'
import { TestId } from '../test-ids'
import { RollingNumber } from './rolling-number'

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
    <div
      className="inline-flex items-center rounded-full bg-surface-sunken p-0.5"
      role="group"
      aria-label={props.label}
    >
      <button
        type="button"
        className="flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface-raised hover:text-ink active:scale-90 disabled:opacity-30"
        onClick={() => set(props.value - step)}
        disabled={props.value <= min}
        aria-label={`${props.label} −`}
      >
        <Minus size={16} strokeWidth={2.5} />
      </button>

      <span
        data-testid={TestId.StepperValue}
        className="min-w-8 text-center text-sm font-semibold tabular-nums"
      >
        <RollingNumber value={props.value}>
          {formatNumber(props.value)}
          {props.suffix ? ` ${props.suffix}` : ''}
        </RollingNumber>
      </span>

      <button
        type="button"
        className="flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface-raised hover:text-ink active:scale-90 disabled:opacity-30"
        onClick={() => set(props.value + step)}
        disabled={props.value >= max}
        aria-label={`${props.label} +`}
        data-testid={TestId.StepperIncrease}
      >
        <Plus size={16} strokeWidth={2.5} />
      </button>
    </div>
  )
}
