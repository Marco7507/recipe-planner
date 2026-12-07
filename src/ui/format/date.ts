/**
 * Dates and durations in French. `now` is always passed in, so a relative date
 * is as testable as anything else.
 */

const DAY = 24 * 60 * 60 * 1000

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const NUMERIC_DATE = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const DATE_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** Whole days between two instants, counted from midnight to midnight. */
function daysBetween(from: number, to: number): number {
  const startOf = (at: number) => {
    const date = new Date(at)
    date.setHours(0, 0, 0, 0)
    return date.getTime()
  }
  return Math.round((startOf(to) - startOf(from)) / DAY)
}

export function formatDate(at: number): string {
  return DATE.format(at)
}

export function formatNumericDate(at: number): string {
  return NUMERIC_DATE.format(at)
}

export function formatDateTime(at: number): string {
  return DATE_TIME.format(at)
}

/** "aujourd'hui", "hier", "il y a 3 jours", then a plain date. */
export function formatRelativeDate(at: number, now: number): string {
  const days = daysBetween(at, now)
  if (days <= 0) {
    return "aujourd'hui"
  }
  if (days === 1) {
    return 'hier'
  }
  if (days < 7) {
    return `il y a ${days} jours`
  }
  if (days < 14) {
    return 'la semaine dernière'
  }
  if (days < 60) {
    return `il y a ${Math.round(days / 7)} semaines`
  }
  if (days < 365) {
    return `il y a ${Math.round(days / 30)} mois`
  }

  return formatDate(at)
}

/** "25 min", "1 h", "1 h 30". */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes <= 0) {
    return ''
  }
  if (minutes < 60) {
    return `${minutes} min`
  }

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`
}

/** `YYYY-MM` as it comes out of the statistics, rendered as "sept. 2026". */
export function formatMonth(month: string): string {
  const [year, index] = month.split('-')
  if (!year || !index) {
    return month
  }

  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' }).format(
    new Date(Number(year), Number(index) - 1, 1),
  )
}
