import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * The step timer of SPEC.md §8.4: a visible countdown, a sound and a vibration
 * when it is done. Both signals are best-effort — a phone on silent, or a
 * browser without the vibration API, simply shows the countdown reaching zero.
 */

export interface Timer {
  readonly remainingSeconds: number | null
  readonly isDone: boolean
  start(seconds: number): void
  stop(): void
}

function beep(): void {
  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) {
      return
    }

    const context = new AudioContextClass()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = 880
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    gain.gain.setValueAtTime(0.2, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.2)
    oscillator.stop(context.currentTime + 1.2)
    setTimeout(() => void context.close(), 1500)
  } catch {
    // No audio available. The countdown is still on screen.
  }
}

export function useTimer(): Timer {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [isDone, setIsDone] = useState(false)
  const signalled = useRef(false)

  useEffect(() => {
    if (endsAt === null) {
      return
    }

    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setRemainingSeconds(left)
      if (left === 0 && !signalled.current) {
        signalled.current = true
        setIsDone(true)
        beep()
        navigator.vibrate?.([200, 100, 200])
      }
    }
    tick()
    const interval = setInterval(tick, 250)
    return () => clearInterval(interval)
  }, [endsAt])

  const start = useCallback((seconds: number) => {
    signalled.current = false
    setIsDone(false)
    setEndsAt(Date.now() + seconds * 1000)
  }, [])

  const stop = useCallback(() => {
    signalled.current = false
    setIsDone(false)
    setEndsAt(null)
    setRemainingSeconds(null)
  }, [])

  return { remainingSeconds, isDone, start, stop }
}

/** "laisser cuire 20 minutes" → 20. The first duration in the step wins. */
export function readStepDuration(step: string): number | null {
  const match = /(\d+)\s*(h(?:eures?)?|min(?:utes?)?)\b/i.exec(step)
  if (!match?.[1]) {
    return null
  }

  const value = Number(match[1])
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }

  return match[2]?.toLowerCase().startsWith('h') ? value * 60 : value
}

export function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}
