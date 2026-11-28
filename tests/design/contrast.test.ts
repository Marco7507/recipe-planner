import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The colour tokens in src/ui/styles.css must stay readable: every text colour
 * reaches WCAG AA (4.5:1) on each surface it is used on, and control borders
 * and icons 3:1 — in light and in dark mode. This reads the tokens straight
 * from the stylesheet, so changing a colour without checking it fails here.
 *
 * When a new pairing appears in the UI (a text colour on a new background),
 * add it to PAIRS.
 */

const PAIRS: readonly (readonly [fg: string, bg: string, min: number, use: string])[] = [
  ['ink', 'surface', 4.5, 'main text'],
  ['ink', 'surface-raised', 4.5, 'text on a card'],
  ['ink', 'surface-sunken', 4.5, 'text on a sunken background'],
  ['ink-muted', 'surface', 4.5, 'secondary text'],
  ['ink-muted', 'surface-raised', 4.5, 'secondary text on a card'],
  ['ink-muted', 'surface-sunken', 4.5, 'secondary text on a sunken background'],
  ['ink-faint', 'surface', 4.5, 'discreet text: aisle titles, hints'],
  ['ink-faint', 'surface-raised', 4.5, 'discreet text on a card, tab labels'],
  ['ink-faint', 'surface-sunken', 4.5, 'discreet text on a sunken background'],
  ['accent-ink', 'accent', 4.5, 'primary button'],
  ['accent', 'surface', 4.5, 'green text, links'],
  ['accent', 'surface-raised', 4.5, 'green text on a card'],
  ['accent-soft-ink', 'accent-soft', 4.5, 'chips, active tab'],
  ['surface', 'ink', 4.5, 'toast'],
  ['accent-inverse', 'ink', 4.5, 'toast action'],
  ['danger', 'surface', 4.5, 'error text'],
  ['danger', 'surface-raised', 4.5, 'error text on a card'],
  ['danger', 'danger-soft', 4.5, 'delete button'],
  ['surface-raised', 'success', 3, 'tick in a checkbox'],
  ['ink-faint', 'surface-raised', 3, 'checkbox border'],
  ['accent', 'surface-raised', 3, 'focused field border'],
]

type Oklch = readonly [lightness: number, chroma: number, hue: number]

const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8')

function tokensIn(block: string): Map<string, Oklch> {
  const tokens = new Map<string, Oklch>()

  for (const match of block.matchAll(/--color-([a-z-]+):\s*oklch\(([^)]+)\)/g)) {
    const [l = '0', c = '0', h = '0'] = (match[2] ?? '').trim().split(/\s+/)
    const lightness = l.endsWith('%') ? Number(l.slice(0, -1)) / 100 : Number(l)
    tokens.set(match[1] ?? '', [lightness, Number(c), Number(h)])
  }

  return tokens
}

const themeStart = css.indexOf('@theme')
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)')
const light = tokensIn(css.slice(themeStart, darkStart))
const dark = new Map([...light, ...tokensIn(css.slice(darkStart, css.indexOf('@layer base')))])

/** OKLCH → relative luminance, through linear sRGB (clamped to the gamut). */
function luminance([lightness, chroma, hue]: Oklch): number {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  const red = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const green = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const blue = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(foreground: Oklch, background: Oklch): number {
  const [high, low] = [luminance(foreground), luminance(background)].sort((x, y) => y - x)
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05)
}

describe.each([
  ['light', light],
  ['dark', dark],
])('colour contrast — %s mode', (_mode, tokens) => {
  it('finds the tokens it checks', () => {
    expect(tokens.size).toBeGreaterThan(10)
  })

  it.each(PAIRS)('%s on %s reaches %s:1 (%s)', (fg, bg, min) => {
    const foreground = tokens.get(fg)
    const background = tokens.get(bg)

    expect(foreground, `--color-${fg}`).toBeDefined()
    expect(background, `--color-${bg}`).toBeDefined()
    expect(contrast(foreground!, background!)).toBeGreaterThanOrEqual(min)
  })
})
