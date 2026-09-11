/**
 * The import proxy of SPEC.md §7, path A.
 *
 * CORS stops a static PWA from fetching a third-party recipe page, so this
 * Worker does it instead. It is deliberately the smallest thing that can work:
 * one route, one method, no state, no dependency.
 *
 * NOT DEPLOYED BY THE BUILD — deployment needs interactive Cloudflare auth.
 * See worker/README.md.
 */

interface Env {
  /** Comma-separated list of allowed origins, or "*" (the default). */
  readonly ALLOWED_ORIGINS?: string
}

/** A page is HTML; anything much larger than this is not a recipe. */
const MAX_BYTES = 2 * 1024 * 1024
const MAX_REDIRECTS = 3
const FETCH_TIMEOUT_MS = 10_000

/**
 * Anything that could reach the private network the Worker sits in. Fetching a
 * URL supplied by a caller is server-side request forgery unless this holds.
 */
export function isForbiddenHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')

  if (host === 'localhost' || host.endsWith('.localhost')) {
    return true
  }
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    return true
  }
  if (host === '::1' || host === '0.0.0.0') {
    return true
  }

  // IPv6 unique-local (fc00::/7) and link-local (fe80::/10).
  if (/^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host)) {
    return true
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!ipv4) {
    return false
  }

  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
  if (a === 10 || a === 127 || a === 0) {
    return true
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true
  }
  if (a === 192 && b === 168) {
    return true
  }
  if (a === 169 && b === 254) {
    return true
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true
  }

  return a >= 224
}

export function validateTarget(
  raw: string,
): { ok: true; url: URL } | { ok: false; reason: string } {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, reason: 'invalid-url' }
  }
  if (url.protocol !== 'https:') {
    return { ok: false, reason: 'https-only' }
  }
  if (isForbiddenHost(url.hostname)) {
    return { ok: false, reason: 'forbidden-host' }
  }

  return { ok: true, url }
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS ?? '*').split(',').map((origin) => origin.trim())
  const origin = request.headers.get('origin')
  const allowOrigin =
    allowed.includes('*') || (origin && allowed.includes(origin))
      ? (origin ?? '*')
      : (allowed[0] ?? '*')

  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  }
}

function fail(reason: string, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify({ ok: false, reason }), {
    status,
    headers: { ...headers, 'content-type': 'application/json; charset=utf-8' },
  })
}

/**
 * Follows redirects by hand, so every hop is validated too: a public URL that
 * redirects to 169.254.169.254 is exactly the attack this guards against.
 */
async function fetchFollowing(start: URL, signal: AbortSignal): Promise<Response | string> {
  let target = start

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(target.toString(), {
      redirect: 'manual',
      signal,
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'user-agent': 'RecipePlannerImportProxy/1.0',
      },
    })

    if (response.status < 300 || response.status >= 400) {
      return response
    }

    const location = response.headers.get('location')
    if (!location) {
      return response
    }

    const next = validateTarget(new URL(location, target).toString())
    if (!next.ok) {
      return next.reason
    }

    target = next.url
  }

  return 'too-many-redirects'
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = corsHeaders(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers })
    }
    if (request.method !== 'GET') {
      return fail('method-not-allowed', 405, headers)
    }

    const raw = new URL(request.url).searchParams.get('url')
    if (!raw) {
      return fail('missing-url', 400, headers)
    }

    const checked = validateTarget(raw)
    if (!checked.ok) {
      return fail(checked.reason, 400, headers)
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    try {
      const result = await fetchFollowing(checked.url, controller.signal)
      if (typeof result === 'string') {
        return fail(result, 400, headers)
      }
      if (!result.ok) {
        return fail('upstream-error', 502, headers)
      }

      const declared = Number(result.headers.get('content-length') ?? '0')
      if (declared > MAX_BYTES) {
        return fail('too-large', 413, headers)
      }

      const body = await result.text()
      // Content-Length is a hint, not a promise; the real length decides.
      if (body.length > MAX_BYTES) {
        return fail('too-large', 413, headers)
      }

      return new Response(body, {
        status: 200,
        headers: { ...headers, 'content-type': 'text/html; charset=utf-8' },
      })
    } catch {
      return fail('fetch-failed', 502, headers)
    } finally {
      clearTimeout(timeout)
    }
  },
}
