import { describe, expect, it } from 'vitest'
import type { Quantity } from '../../domain/model/unit'
import { formatNumber, formatQuantities, formatQuantity } from './quantity'

/** Non-breaking spaces would make these assertions unreadable. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ')

describe('formatQuantity — the §8 rendering table', () => {
  it.each([
    [{ value: 1.2, unit: 'kg' }, '1,2 kg'],
    [{ value: 900, unit: 'g' }, '900 g'],
    [{ value: 1.5, unit: 'l' }, '1,5 L'],
    [{ value: 25, unit: 'cl' }, '25 cl'],
    [{ value: 3, unit: 'piece' }, '3'],
    [{ value: 1, unit: 'clove' }, '1 gousse'],
    [{ value: 2, unit: 'clove' }, '2 gousses'],
    [{ value: 0.5, unit: 'tsp' }, '½ c. à c.'],
  ] satisfies readonly (readonly [Quantity, string])[])('renders %o as "%s"', (quantity, text) => {
    expect(plain(formatQuantity(quantity))).toBe(text)
  })
})

describe('formatQuantity', () => {
  it('normalises before rendering, so base units come out readable', () => {
    expect(plain(formatQuantity({ value: 1200, unit: 'g' }))).toBe('1,2 kg')
    expect(plain(formatQuantity({ value: 1500, unit: 'ml' }))).toBe('1,5 L')
    expect(plain(formatQuantity({ value: 250, unit: 'ml' }))).toBe('25 cl')
  })

  it('writes counts as fractions and weights as decimals', () => {
    expect(plain(formatQuantity({ value: 0.25, unit: 'piece' }))).toBe('¼')
    expect(plain(formatQuantity({ value: 1.5, unit: 'piece' }))).toBe('1 ½')
    expect(plain(formatQuantity({ value: 0.75, unit: 'tbsp' }))).toBe('¾ c. à s.')
    expect(plain(formatQuantity({ value: 0.5, unit: 'kg' }))).toBe('500 g')
  })

  it('falls back to a decimal for a count that is not a neat fraction', () => {
    expect(plain(formatQuantity({ value: 1.33, unit: 'piece' }))).toBe('1,33')
  })

  it('pluralises from two, as French does', () => {
    expect(plain(formatQuantity({ value: 1.5, unit: 'clove' }))).toBe('1 ½ gousse')
    expect(plain(formatQuantity({ value: 2, unit: 'slice' }))).toBe('2 tranches')
    expect(plain(formatQuantity({ value: 1, unit: 'packet' }))).toBe('1 paquet')
  })

  it('says nothing about the unit when the unit is just a count', () => {
    expect(plain(formatQuantity({ value: 12, unit: 'piece' }))).toBe('12')
  })
})

describe('formatQuantities', () => {
  it('lists families side by side rather than inventing a conversion', () => {
    expect(
      plain(
        formatQuantities([
          { value: 400, unit: 'g' },
          { value: 2, unit: 'tbsp' },
        ]),
      ),
    ).toBe('400 g + 2 c. à s.')
  })

  it('renders nothing for an unquantified line', () => {
    expect(formatQuantities([])).toBe('')
  })
})

describe('formatNumber', () => {
  it('uses the French decimal comma', () => {
    expect(plain(formatNumber(1.5))).toBe('1,5')
    expect(plain(formatNumber(4))).toBe('4')
  })
})
