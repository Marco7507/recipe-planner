import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHarness, type Harness } from './harness'

const HERE = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string) => readFileSync(resolve(HERE, '../fixtures', name), 'utf8')

describe('import-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  it('parses pasted HTML into a draft and writes nothing', async () => {
    const result = await harness.imports.importFromHtml(fixture('marmiton-gratin-dauphinois.html'))

    expect(result.ok && result.draft.name).toBe('Gratin dauphinois')
    expect(await harness.repositories.recipes.findAll()).toEqual([])
    expect(await harness.repositories.ingredients.findAll()).toEqual([])
  })

  it('resolves the ingredients it can against the catalogue', async () => {
    await harness.shoppingList.addFreeItem('lait')
    const result = await harness.imports.importFromHtml(fixture('marmiton-gratin-dauphinois.html'))

    const milk = result.ok ? result.draft.lines.find((line) => line.name === 'lait') : undefined
    expect(milk?.ingredient).not.toBeNull()
  })

  it('reports a page it cannot read', async () => {
    expect(await harness.imports.importFromHtml(fixture('no-json-ld.html'))).toEqual({
      ok: false,
      reason: 'no-json-ld',
    })
  })

  it('fetches through the proxy and keeps the source url', async () => {
    const fetchHtml = vi.fn().mockResolvedValue({
      ok: true,
      html: fixture('blog-pates-citron.html'),
    })
    const withProxy = await createHarness({ fetchHtml })

    const result = await withProxy.imports.importFromUrl('https://blog.example/pates')

    expect(fetchHtml).toHaveBeenCalledWith('https://blog.example/pates')
    expect(result.ok && result.draft.sourceUrl).toBe('https://blog.example/pates')
  })

  it('passes a fetch failure straight through', async () => {
    expect(await harness.imports.importFromUrl('https://x.test')).toEqual({
      ok: false,
      reason: 'no-proxy-configured',
    })
  })

  it('knows whether the URL import can be offered at all', async () => {
    expect(await harness.imports.isUrlImportAvailable()).toBe(false)
    await harness.catalog.updateSettings({ importProxyUrl: 'https://proxy.test' })
    expect(await harness.imports.isUrlImportAvailable()).toBe(true)
    await harness.catalog.updateSettings({ importProxyUrl: '   ' })
    expect(await harness.imports.isUrlImportAvailable()).toBe(false)
  })
})
