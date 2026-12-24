/** Short vibrations, on phones that have them. Only ever from a tap: browsers refuse the rest. */

export function buzzTick(): void {
  navigator.vibrate?.(12)
}

export function buzzDone(): void {
  navigator.vibrate?.([20, 60, 20])
}
