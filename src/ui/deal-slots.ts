/**
 * Puts newly drawn dishes in a menu around the ones that stay.
 *
 * A dish that stays keeps its place: locking the third one and drawing again
 * used to bring it to the top, so the card you had just locked moved under your
 * finger. It moves only when the menu has become too short to hold its place.
 */
export function dealSlots<T>(
  current: readonly T[],
  stays: (slot: T, index: number) => boolean,
  drawn: readonly T[],
): readonly T[] {
  const staying = current.filter(stays)
  const waiting = [...drawn]
  const dealt: T[] = []

  for (let index = 0; index < staying.length + drawn.length; index += 1) {
    const inPlace = current[index]
    const canStay = inPlace !== undefined && staying.includes(inPlace) && !dealt.includes(inPlace)

    const next = canStay
      ? inPlace
      : (waiting.shift() ?? staying.find((slot) => !dealt.includes(slot)))

    if (next !== undefined) {
      dealt.push(next)
    }
  }

  return dealt
}
