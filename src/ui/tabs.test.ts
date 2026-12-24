import { describe, expect, it } from 'vitest'
import { isTabPath, tabIndexOf } from './tabs'

describe('tabs', () => {
  it.each([
    ['/', 0],
    ['/recipes', 1],
    ['/recipes/', 1],
    ['/recipes/new', 1],
    ['/recipes/abc/cook', 1],
    ['/stats', 2],
    ['/settings', 3],
  ])('puts %s under tab %i', (pathname, index) => {
    expect(tabIndexOf(pathname)).toBe(index)
  })

  it('tells a tab from the screens opened from it', () => {
    expect(isTabPath('/')).toBe(true)
    expect(isTabPath('/recipes/')).toBe(true)
    expect(isTabPath('/recipes/abc')).toBe(false)
  })
})
