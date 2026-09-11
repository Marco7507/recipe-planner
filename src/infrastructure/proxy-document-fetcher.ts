import type { DocumentFetcher } from '../application/ports'

/**
 * Path A of SPEC.md §7: a static PWA cannot fetch a third-party page because of
 * CORS, so the request goes through the Cloudflare Worker in `worker/`. The
 * Worker URL lives in settings and can change at any time, hence the getter
 * rather than a value captured at construction.
 *
 * Path B — pasting the HTML by hand — never touches this adapter, which is why
 * the import feature works with no infrastructure at all.
 */

export type FetchFailure =
  'no-proxy-configured' | 'invalid-url' | 'network-error' | 'http-error' | 'empty-response'

export function createProxyDocumentFetcher(
  getProxyUrl: () => Promise<string | null>,
): DocumentFetcher {
  return {
    async fetchHtml(url: string) {
      const proxyUrl = await getProxyUrl()
      if (proxyUrl === null || proxyUrl.trim() === '') {
        return { ok: false as const, reason: 'no-proxy-configured' satisfies FetchFailure }
      }

      let target: URL
      try {
        target = new URL(proxyUrl)
        target.searchParams.set('url', new URL(url).toString())
      } catch {
        return { ok: false as const, reason: 'invalid-url' satisfies FetchFailure }
      }

      let response: Response
      try {
        response = await fetch(target.toString(), { headers: { accept: 'text/html' } })
      } catch {
        return { ok: false as const, reason: 'network-error' satisfies FetchFailure }
      }

      if (!response.ok) {
        return { ok: false as const, reason: 'http-error' satisfies FetchFailure }
      }

      const html = await response.text()
      if (html.trim() === '') {
        return { ok: false as const, reason: 'empty-response' satisfies FetchFailure }
      }

      return { ok: true as const, html }
    },
  }
}
