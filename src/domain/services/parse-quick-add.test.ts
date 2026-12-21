import { describe, expect, it } from 'vitest'
import type { Ingredient } from '../model/ingredient'
import { parseQuickAdd, resolveIngredient } from './parse-quick-add'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'

const ingredient = (id: string, name: string, overrides: Partial<Ingredient> = {}): Ingredient => ({
  id,
  name,
  aliases: [],
  aisle: Aisle.Other,
  defaultUnit: Unit.Piece,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
  ...overrides,
})

const catalogue: readonly Ingredient[] = [
  ingredient('i-potato', 'pommes de terre', { aisle: Aisle.Produce, defaultUnit: Unit.Kilogram }),
  ingredient('i-flour', 'farine', { aisle: Aisle.SavoryGrocery, defaultUnit: Unit.Gram }),
  ingredient('i-milk', 'lait', { aisle: Aisle.Dairy, defaultUnit: Unit.Litre }),
  ingredient('i-garlic', 'ail', { aisle: Aisle.Produce, defaultUnit: Unit.Clove }),
  ingredient('i-salt', 'sel', { aisle: Aisle.CondimentsSpices, isPantryStaple: true }),
  ingredient('i-tomato', 'tomates', { aisle: Aisle.Produce, aliases: ['tomate fraîche'] }),
]

describe('parseQuickAdd — the §5.7 table', () => {
  it.each([
    ['2 kg pommes de terre', 2, Unit.Kilogram, 'pommes de terre'],
    ['200g farine', 200, Unit.Gram, 'farine'],
    ['1,5 L lait', 1.5, Unit.Litre, 'lait'],
    ["3 gousses d'ail", 3, Unit.Clove, 'ail'],
    ['sel', null, null, 'sel'],
    ['2 boîtes de tomates pelées', 2, Unit.Can, 'tomates pelées'],
    ['une botte de radis', 1, Unit.Bunch, 'radis'],
    ['500 ml de crème', 500, Unit.Millilitre, 'crème'],
    ['papier toilette', null, null, 'papier toilette'],
  ])('parses "%s"', (input, quantity, unit, name) => {
    const parsed = parseQuickAdd(input, catalogue)
    expect(parsed.quantity).toBe(quantity)
    expect(parsed.unit).toBe(unit)
    expect(parsed.name).toBe(name)
  })
})

describe('parseQuickAdd — quantities', () => {
  it('accepts a decimal written with a comma or a point', () => {
    expect(parseQuickAdd('0,25 l lait').quantity).toBe(0.25)
    expect(parseQuickAdd('0.25 l lait').quantity).toBe(0.25)
  })

  it('accepts French number words up to twelve', () => {
    expect(parseQuickAdd('deux citrons').quantity).toBe(2)
    expect(parseQuickAdd('douze oeufs').quantity).toBe(12)
    // Thirteen is beyond the vocabulary, so it stays part of the name.
    expect(parseQuickAdd('treize oeufs')).toMatchObject({ quantity: null, name: 'treize oeufs' })
  })

  it('accepts fractions', () => {
    expect(parseQuickAdd('1/2 citron').quantity).toBe(0.5)
    expect(parseQuickAdd('½ citron').quantity).toBe(0.5)
    expect(parseQuickAdd('¾ l de lait').quantity).toBe(0.75)
  })

  it('reads a whole number followed by a fraction glyph as one quantity', () => {
    expect(parseQuickAdd('1 ½ c. à s. huile')).toMatchObject({
      quantity: 1.5,
      unit: Unit.Tablespoon,
      name: 'huile',
    })
    expect(parseQuickAdd('2½ citrons')).toMatchObject({ quantity: 2.5, name: 'citrons' })
    expect(parseQuickAdd('1\u00a0¼ l de lait')).toMatchObject({ quantity: 1.25, unit: Unit.Litre })
  })

  it('reads thousands grouped with a space, a no-break space or a narrow one', () => {
    expect(parseQuickAdd('1 500 g farine')).toMatchObject({
      quantity: 1500,
      unit: Unit.Gram,
      name: 'farine',
    })
    expect(parseQuickAdd('1\u202f500 g farine')).toMatchObject({ quantity: 1500, unit: Unit.Gram })
    expect(parseQuickAdd('1\u00a0000\u00a0000 grains de riz')).toMatchObject({
      quantity: 1_000_000,
      name: 'grains de riz',
    })
    expect(parseQuickAdd('2 500,5 g farine')).toMatchObject({ quantity: 2500.5, unit: Unit.Gram })
    expect(parseQuickAdd('1 500g farine')).toMatchObject({ quantity: 1500, unit: Unit.Gram })
  })

  it('does not merge numbers that are not thousands groups', () => {
    expect(parseQuickAdd('2 50 g beurre')).toMatchObject({ quantity: 2, name: '50 g beurre' })
    expect(parseQuickAdd('1500 3 tomates').quantity).toBe(1500)
  })

  it('reads a unit glued to the digits', () => {
    expect(parseQuickAdd('200g farine')).toMatchObject({ quantity: 200, unit: Unit.Gram })
    expect(parseQuickAdd('1,5l lait')).toMatchObject({ quantity: 1.5, unit: Unit.Litre })
  })

  it('maps French unit spellings to unit codes', () => {
    expect(parseQuickAdd("2 cuillères à soupe d'huile").unit).toBe(Unit.Tablespoon)
    expect(parseQuickAdd('1 c. à c. de sucre').unit).toBe(Unit.Teaspoon)
    expect(parseQuickAdd('2 cs de miel').unit).toBe(Unit.Tablespoon)
    expect(parseQuickAdd('1 pincée de sel').unit).toBe(Unit.Pinch)
    expect(parseQuickAdd('3 tranches de pain').unit).toBe(Unit.Slice)
    expect(parseQuickAdd('1 sachet de levure').unit).toBe(Unit.Packet)
    expect(parseQuickAdd('2 brins de thym').unit).toBe(Unit.Sprig)
    expect(parseQuickAdd('1 tête d’ail').unit).toBe(Unit.Head)
  })

  it('falls back to the catalogue default unit, then to piece', () => {
    expect(parseQuickAdd('3 tomates', catalogue)).toMatchObject({ quantity: 3, unit: Unit.Piece })
    expect(parseQuickAdd('200 farine', catalogue)).toMatchObject({ quantity: 200, unit: Unit.Gram })
    expect(parseQuickAdd('4 aubergines', catalogue)).toMatchObject({
      quantity: 4,
      unit: Unit.Piece,
    })
  })

  it('keeps an unknown unit word in the name rather than failing', () => {
    expect(parseQuickAdd('2 zorglubs de farine')).toMatchObject({
      quantity: 2,
      unit: Unit.Piece,
      name: 'zorglubs de farine',
    })
  })
})

describe('parseQuickAdd — professional and imported notations', () => {
  it.each([
    ['2càs huile', 2, Unit.Tablespoon, 'huile'],
    ['2c.a.s. jus de citron', 2, Unit.Tablespoon, 'jus de citron'],
    ['2 cuil. à soupe persil', 2, Unit.Tablespoon, 'persil'],
    ['2 cuil. à café fond de veau', 2, Unit.Teaspoon, 'fond de veau'],
    ['6pincées sel', 6, Unit.Pinch, 'sel'],
    ['1,5bottes persil', 1.5, Unit.Bunch, 'persil'],
    ['1tête ail', 1, Unit.Head, 'ail'],
    ['½l lait', 0.5, Unit.Litre, 'lait'],
    ['½botte coriandre', 0.5, Unit.Bunch, 'coriandre'],
    ['1/2pc chou pointu', 0.5, Unit.Piece, 'chou pointu'],
    ['200 pcs coques', 200, Unit.Piece, 'coques'],
    ['1/3 de botte ciboulette', 1 / 3, Unit.Bunch, 'ciboulette'],
  ])('reads "%s"', (input, quantity, unit, name) => {
    expect(parseQuickAdd(input)).toMatchObject({ quantity, unit, name })
  })

  it.each([
    ['1 demi Yaourt nature', 0.5, Unit.Piece, 'Yaourt nature'],
    ['1 demi-botte Persil plat', 0.5, Unit.Bunch, 'Persil plat'],
    ['une demi botte de persil', 0.5, Unit.Bunch, 'persil'],
    ['un demi citron', 0.5, Unit.Piece, 'citron'],
    ['Demi-baguette pré-cuite', 0.5, Unit.Piece, 'baguette pré-cuite'],
    ['3 demi-poivrons', 1.5, Unit.Piece, 'poivrons'],
  ])('reads a half said in words: "%s"', (input, quantity, unit, name) => {
    expect(parseQuickAdd(input)).toMatchObject({ quantity, unit, name })
  })

  it('leaves "demi" alone when it describes the ingredient', () => {
    expect(parseQuickAdd('demi-sel')).toMatchObject({ quantity: null, name: 'demi-sel' })
    expect(parseQuickAdd('125 g beurre demi-sel')).toMatchObject({
      quantity: 125,
      name: 'beurre demi-sel',
    })
    expect(parseQuickAdd('lait demi-écrémé')).toMatchObject({ name: 'lait demi-écrémé' })
    expect(parseQuickAdd('30cl - Bouillon demi-glace')).toMatchObject({
      quantity: 30,
      name: 'Bouillon demi-glace',
    })
  })

  it('reads a range at its upper bound, so the list buys enough', () => {
    expect(parseQuickAdd('15-20g piment')).toMatchObject({ quantity: 20, unit: Unit.Gram })
    expect(parseQuickAdd('80 à 100g sucre')).toMatchObject({
      quantity: 100,
      unit: Unit.Gram,
      name: 'sucre',
    })
    expect(parseQuickAdd('2 à 3 gousses d’ail')).toMatchObject({
      quantity: 3,
      unit: Unit.Clove,
      name: 'ail',
    })
  })

  it('drops the dash some sites put between the quantity and the name', () => {
    expect(parseQuickAdd('2càs - Chocolat en poudre').name).toBe('Chocolat en poudre')
  })

  it('reads a quantity written after the name when a unit or a dash marks it', () => {
    expect(parseQuickAdd('Filet de canard 400g', catalogue)).toMatchObject({
      quantity: 400,
      unit: Unit.Gram,
      name: 'Filet de canard',
    })
    expect(parseQuickAdd('Mayonnaise au miel - 1 càs')).toMatchObject({
      quantity: 1,
      unit: Unit.Tablespoon,
      name: 'Mayonnaise au miel',
    })
    expect(parseQuickAdd('Pain brioché - 2', catalogue)).toMatchObject({
      quantity: 2,
      unit: Unit.Piece,
      name: 'Pain brioché',
    })
    expect(parseQuickAdd('lait 1 l', catalogue)).toMatchObject({
      quantity: 1,
      unit: Unit.Litre,
      ingredient: { id: 'i-milk' },
    })
  })

  it('keeps a trailing number that nothing marks as a quantity in the name', () => {
    expect(parseQuickAdd('pizza 4 fromages')).toMatchObject({
      quantity: null,
      name: 'pizza 4 fromages',
    })
    expect(parseQuickAdd('yaourt 0%')).toMatchObject({ quantity: null, name: 'yaourt 0%' })
  })

  it.each([
    ['PM Sel fin', 'Sel fin'],
    ['QS - Pinces de langoustine', 'Pinces de langoustine'],
    ['Quelques gouttes de vinaigre', 'vinaigre'],
  ])('treats "%s" as unquantified', (input, name) => {
    expect(parseQuickAdd(input)).toMatchObject({ quantity: null, name, isVague: true })
  })
})

describe('parseQuickAdd — permissive input', () => {
  it('returns an empty parse for an empty input', () => {
    expect(parseQuickAdd('')).toMatchObject({ quantity: null, unit: null, name: '' })
    expect(parseQuickAdd('   ')).toMatchObject({ quantity: null, unit: null, name: '' })
  })

  it('returns no item for digits alone', () => {
    expect(parseQuickAdd('12')).toMatchObject({ quantity: null, unit: null, name: '' })
    expect(parseQuickAdd('500 g')).toMatchObject({ quantity: null, unit: null, name: '' })
  })

  it.each([
    ['un peu de basilic', 'basilic'],
    ['quelques feuilles de basilic', 'basilic'],
    ['une poignée de noisettes', 'noisettes'],
    ['un filet de citron', 'citron'],
  ])('treats "%s" as an unquantified %s', (input, name) => {
    expect(parseQuickAdd(input)).toMatchObject({
      quantity: null,
      unit: null,
      name,
      isVague: true,
    })
  })

  it('keeps the name exactly as typed, apostrophes and accents included', () => {
    expect(parseQuickAdd("2 boîtes d'Épinards à la crème").name).toBe('Épinards à la crème')
    expect(parseQuickAdd("huile d'olive").name).toBe("huile d'olive")
  })

  it('does not read a unit when there is no quantity to qualify', () => {
    expect(parseQuickAdd('feuilles de laurier')).toMatchObject({
      quantity: null,
      unit: null,
      name: 'feuilles de laurier',
    })
  })
})

describe('parseQuickAdd — catalogue resolution', () => {
  it('resolves by exact name', () => {
    expect(parseQuickAdd('2 kg pommes de terre', catalogue).ingredient?.id).toBe('i-potato')
  })

  it('resolves by alias', () => {
    expect(parseQuickAdd('tomate fraîche', catalogue).ingredient?.id).toBe('i-tomato')
  })

  it('resolves through accents, casing and plurals', () => {
    expect(parseQuickAdd('POMME DE TERRE', catalogue).ingredient?.id).toBe('i-potato')
    expect(parseQuickAdd('Ail', catalogue).ingredient?.id).toBe('i-garlic')
  })

  it('leaves an unknown name unresolved', () => {
    expect(parseQuickAdd('papier toilette', catalogue).ingredient).toBeNull()
  })

  it('refuses a partial match, which would silently merge two products', () => {
    expect(parseQuickAdd('filet de saumon', catalogue).ingredient).toBeNull()
    expect(parseQuickAdd('sauce tomate', catalogue).ingredient).toBeNull()
  })
})

describe('resolveIngredient', () => {
  it('returns null for a blank name', () => {
    expect(resolveIngredient('  ', catalogue)).toBeNull()
  })

  it('prefers an exact name over an alias of another ingredient', () => {
    const shadowed = [ingredient('i-a', 'tomates', { aliases: [] }), ...catalogue]
    expect(resolveIngredient('tomates', shadowed)?.id).toBe('i-a')
  })
})
