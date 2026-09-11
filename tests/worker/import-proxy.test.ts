import { describe, expect, it } from 'vitest'
import { isForbiddenHost, validateTarget } from '../../worker/src/index'

/**
 * The proxy fetches a URL a caller supplied, which is server-side request
 * forgery unless these hold. The Worker is not deployed by the build (§7), but
 * its guard is still the part worth getting right.
 */

describe('isForbiddenHost', () => {
  it.each([
    'localhost',
    'app.localhost',
    'printer.local',
    'db.internal',
    '127.0.0.1',
    '127.1.2.3',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fc00::1',
    'fe80::1',
    '239.255.255.250',
  ])('refuses %s', (host) => {
    expect(isForbiddenHost(host)).toBe(true)
  })

  it.each(['www.marmiton.org', 'example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1'])(
    'allows %s',
    (host) => {
      expect(isForbiddenHost(host)).toBe(false)
    },
  )

  it('ignores casing and IPv6 brackets', () => {
    expect(isForbiddenHost('LOCALHOST')).toBe(true)
    expect(isForbiddenHost('[::1]')).toBe(true)
  })
})

describe('validateTarget', () => {
  it('accepts an https page', () => {
    const result = validateTarget('https://www.marmiton.org/recettes/recette_x.aspx')
    expect(result.ok).toBe(true)
  })

  it.each([
    ['http://www.marmiton.org', 'https-only'],
    ['file:///etc/passwd', 'https-only'],
    ['https://127.0.0.1/admin', 'forbidden-host'],
    ['not a url', 'invalid-url'],
  ])('refuses %s with %s', (raw, reason) => {
    const result = validateTarget(raw)
    expect(result.ok).toBe(false)
    expect(result.ok ? null : result.reason).toBe(reason)
  })
})
