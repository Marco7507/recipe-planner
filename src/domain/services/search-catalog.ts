import { catalogRecipeTags, type CatalogRecipe } from '../model/catalog-recipe'
import { matchesTagFilter, type Tag } from '../model/tag'
import { matchKey } from '../text'

/**
 * Searching the bundled catalogue (SPEC.md §5.11) with the same filters as the
 * recipe book (§8.2), so « Découvrir » and « Mes recettes » behave alike: a
 * name or an ingredient, tags OR within a family and AND across, and a time
 * limit that leaves out recipes with no time (unknown is not quick).
 */

export interface CatalogCriteria {
  readonly search: string
  readonly tags: readonly Tag[]
  readonly maxDuration: number | null
}

export function searchCatalog(
  recipes: readonly CatalogRecipe[],
  criteria: CatalogCriteria,
): readonly CatalogRecipe[] {
  const needle = matchKey(criteria.search)

  const matches = recipes.filter((recipe) => {
    if (!matchesTagFilter(catalogRecipeTags(recipe), criteria.tags)) {
      return false
    }

    const { maxDuration } = criteria
    if (
      maxDuration !== null &&
      (recipe.durationMinutes === null || recipe.durationMinutes > maxDuration)
    ) {
      return false
    }

    if (needle === '') {
      return true
    }

    return matchesName(recipe, needle) || matchesIngredient(recipe, needle)
  })

  // A name match is what the search was most likely for; ingredient matches
  // follow, each group keeping the catalogue's order.
  if (needle === '') {
    return matches
  }

  return [
    ...matches.filter((recipe) => matchesName(recipe, needle)),
    ...matches.filter((recipe) => !matchesName(recipe, needle)),
  ]
}

function matchesName(recipe: CatalogRecipe, needle: string): boolean {
  return matchKey(recipe.name).includes(needle)
}

function matchesIngredient(recipe: CatalogRecipe, needle: string): boolean {
  return recipe.ingredients.some((line) => matchKey(line.text).includes(needle))
}
