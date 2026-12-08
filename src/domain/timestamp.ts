// ECMAScript Date clips epoch milliseconds outside this range.
const MAX_DATE_TIMESTAMP = 8.64e15

export function isTimestamp(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_DATE_TIMESTAMP
  )
}
