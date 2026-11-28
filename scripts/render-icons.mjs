/**
 * Draws the app icon and renders every size the PWA needs into public/.
 * The drawing below is the source of truth: edit it, then run
 *   node scripts/render-icons.mjs
 * (uses the Chromium that Playwright installs for the e2e tests).
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { chromium } from 'playwright-core'

// variant: 'rounded' (app icon with corners), 'full' (full-bleed, iOS), 'maskable' (full-bleed, motif in the safe zone)
function svg(variant) {
  const scale = variant === 'maskable' ? 0.78 : 1
  const radius = variant === 'rounded' ? 116 : 0
  const t = `translate(${256 - 256 * scale} ${256 - 256 * scale}) scale(${scale})`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#14a877"/>
      <stop offset="1" stop-color="#006247"/>
    </linearGradient>
    <linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6fdf9"/>
      <stop offset="1" stop-color="#dcf5e9"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
  <g transform="${t}">
    <g stroke="#b6efd4" stroke-width="16" stroke-linecap="round" fill="none">
      <path d="M196 206 C180 186 212 166 196 140 C186 124 196 108 204 100"/>
      <path d="M256 206 C240 186 272 166 256 140 C246 124 256 108 264 100"/>
      <path d="M316 206 C300 186 332 166 316 140 C306 124 316 108 324 100"/>
    </g>
    <rect x="98" y="242" width="316" height="30" rx="15" fill="url(#bowl)"/>
    <path d="M122 272 H390 C384 346 328 400 256 400 C184 400 128 346 122 272 Z" fill="url(#bowl)"/>
    <rect x="206" y="394" width="100" height="22" rx="11" fill="#dcf5e9"/>
    <path d="M330 250 C346 214 384 196 424 204 C412 240 376 258 330 250 Z" fill="#7fe0b5"/>
    <path d="M338 246 C360 230 384 220 408 214" stroke="#14a877" stroke-width="5" stroke-linecap="round" fill="none"/>
  </g>
</svg>`
}

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url))

const JOBS = [
  ['pwa-512x512.png', 'rounded', 512],
  ['pwa-192x192.png', 'rounded', 192],
  ['maskable-icon-512x512.png', 'maskable', 512],
  ['apple-touch-icon.png', 'full', 180],
]

writeFileSync(join(PUBLIC, 'favicon.svg'), svg('rounded'))

{
  const browser = await chromium.launch()
  const page = await browser.newPage()

  for (const [name, variant, size] of JOBS) {
    await page.setViewportSize({ width: size, height: size })
    const sized = svg(variant).replace(
      'width="512" height="512"',
      `width="${size}" height="${size}"`,
    )
    await page.setContent(`<html><body style="margin:0">${sized}</body></html>`)
    await page.locator('svg').screenshot({ path: join(PUBLIC, name), omitBackground: true })
  }

  await browser.close()
}
