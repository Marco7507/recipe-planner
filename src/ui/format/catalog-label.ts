import type { CatalogRecipe } from '../../domain/model/catalog-recipe'
import { fr } from '../i18n/fr'
import { formatDuration } from './date'

/** The short line under a catalogue recipe's name: time, servings, difficulty. */
export function formatCatalogMeta(recipe: CatalogRecipe): string {
  return [
    formatDuration(recipe.durationMinutes),
    recipe.servings === null ? '' : fr.discover.servings(recipe.servings),
    recipe.difficulty === null ? '' : fr.discover.difficulties[recipe.difficulty],
  ]
    .filter(Boolean)
    .join(' · ')
}

export function formatCatalogCategory(recipe: CatalogRecipe): string {
  return fr.discover.categories[recipe.category]
}
