import { afterEach, describe, expect, it, vi } from 'vitest'
import { createProxyDocumentFetcher } from './proxy-document-fetcher'

const respond = (body: string, init: ResponseInit = {}) =>
  vi.fn().mockResolvedValue(new Response(body, init))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createProxyDocumentFetcher', () => {
  it('asks the configured proxy for the page', async () => {
    const fetchMock = respond('<html>ok</html>')
    vi.stubGlobal('fetch', fetchMock)

    const result = await createProxyDocumentFetcher(async () => 'https://proxy.test/get').fetchHtml(
      'https://marmiton.org/recette',
    )

    expect(result).toEqual({ ok: true, html: '<html>ok</html>' })
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://proxy.test/get?url=https%3A%2F%2Fmarmiton.org%2Frecette',
    )
  })

  it('refuses to try when no proxy is configured', async () => {
    const fetchMock = respond('')
    vi.stubGlobal('fetch', fetchMock)

    expect(await createProxyDocumentFetcher(async () => null).fetchHtml('https://x.test')).toEqual({
      ok: false,
      reason: 'no-proxy-configured',
    })
    expect(await createProxyDocumentFetcher(async () => '  ').fetchHtml('https://x.test')).toEqual({
      ok: false,
      reason: 'no-proxy-configured',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports an unusable url', async () => {
    vi.stubGlobal('fetch', respond(''))
    const fetcher = createProxyDocumentFetcher(async () => 'https://proxy.test')
    expect(await fetcher.fetchHtml('not a url')).toEqual({ ok: false, reason: 'invalid-url' })
  })

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    const fetcher = createProxyDocumentFetcher(async () => 'https://proxy.test')
    expect(await fetcher.fetchHtml('https://x.test')).toEqual({
      ok: false,
      reason: 'network-error',
    })
  })

  it('reports an error status', async () => {
    vi.stubGlobal('fetch', respond('nope', { status: 502 }))
    const fetcher = createProxyDocumentFetcher(async () => 'https://proxy.test')
    expect(await fetcher.fetchHtml('https://x.test')).toEqual({ ok: false, reason: 'http-error' })
  })

  it('reports an empty page rather than handing the parser nothing', async () => {
    vi.stubGlobal('fetch', respond('   '))
    const fetcher = createProxyDocumentFetcher(async () => 'https://proxy.test')
    expect(await fetcher.fetchHtml('https://x.test')).toEqual({
      ok: false,
      reason: 'empty-response',
    })
  })
})
