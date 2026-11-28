import { describe, expect, it } from 'vitest'
import { parseRecipeText } from './parse-recipe-text'

describe('parseRecipeText', () => {
  it('splits several recipes on # headings, with servings, time, ingredients and steps', () => {
    const recipes = parseRecipeText(`
Mes recettes de la semaine

# Gratin dauphinois
4 personnes · 1 h 20
- 1 kg pommes de terre
- 50 cl crème
- 1 gousse d'ail

## Étapes
1. Éplucher et trancher les pommes de terre.
2. Cuire 1 h à 160 °C.

# Crêpes
250 g farine
4 œufs
50 cl lait
`)

    expect(recipes).toEqual([
      {
        name: 'Gratin dauphinois',
        servings: 4,
        durationMinutes: 80,
        ingredientLines: ['1 kg pommes de terre', '50 cl crème', "1 gousse d'ail"],
        steps: ['Éplucher et trancher les pommes de terre.', 'Cuire 1 h à 160 °C.'],
      },
      {
        name: 'Crêpes',
        servings: null,
        durationMinutes: null,
        ingredientLines: ['250 g farine', '4 œufs', '50 cl lait'],
        steps: [],
      },
    ])
  })

  it('takes the first paragraph as ingredients and the rest as steps when there are no headings', () => {
    const [recipe] = parseRecipeText(`# Salade
2 tomates
1 concombre

Couper les légumes.
Assaisonner.`)

    expect(recipe?.ingredientLines).toEqual(['2 tomates', '1 concombre'])
    expect(recipe?.steps).toEqual(['Couper les légumes.', 'Assaisonner.'])
  })

  it('reads "Ingrédients :" and "Préparation :" headings, whatever their case', () => {
    const [recipe] = parseRecipeText(`# Soupe
Pour 6
INGRÉDIENTS :
1 potiron

2 oignons
Préparation :
Cuire 30 min.`)

    expect(recipe).toMatchObject({
      servings: 6,
      ingredientLines: ['1 potiron', '2 oignons'],
      steps: ['Cuire 30 min.'],
    })
  })

  it('treats a whole text without # as one recipe named by its first line', () => {
    expect(parseRecipeText('Pâtes au pesto\n200 g pâtes\n2 c. à s. pesto')).toEqual([
      {
        name: 'Pâtes au pesto',
        servings: null,
        durationMinutes: null,
        ingredientLines: ['200 g pâtes', '2 c. à s. pesto'],
        steps: [],
      },
    ])
  })

  it('does not mistake an ingredient or a step for a servings or time line', () => {
    const [recipe] = parseRecipeText(`# Chili
4 haricots
Cuire 20 min à feu doux en remuant`)

    expect(recipe?.servings).toBeNull()
    expect(recipe?.durationMinutes).toBeNull()
    expect(recipe?.ingredientLines).toEqual(['4 haricots', 'Cuire 20 min à feu doux en remuant'])
  })

  it('reads the usual ways of writing a duration', () => {
    const timeOf = (meta: string) => parseRecipeText(`# X\n${meta}\nsel`)[0]?.durationMinutes

    expect(timeOf('45 min')).toBe(45)
    expect(timeOf('1h30')).toBe(90)
    expect(timeOf('1 heure 15')).toBe(75)
    expect(timeOf('Temps : 2 h')).toBe(120)
  })

  it('returns nothing for empty text, or a heading with no name', () => {
    expect(parseRecipeText('   \n\n')).toEqual([])
    expect(parseRecipeText('#\n---')).toEqual([])
  })
})
