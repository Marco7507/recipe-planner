import { Tag } from './tag'

/**
 * A recipe from a bundled, openly licensed catalogue. See SPEC.md §5.11.
 *
 * It is not a `Recipe`: it lives in a read-only file shipped with the app, its
 * ingredient lines are still text, and nothing about it is in the database
 * until the user adds it to their book — at which point it becomes an ordinary
 * recipe, parsed like any other import.
 */

/** The categories of the METRO chef catalogue, by their slug in the source. */
export enum CatalogCategory {
  Dessert = 'dessert',
  Seafood = 'mer',
  Meat = 'viande',
  Cocktail = 'cocktail',
  Asian = 'asie',
  Snacking = 'snacking',
  Italian = 'italie',
  DishOfTheDay = 'plat-du-jour',
  Pizza = 'pizza',
  Winter = 'plat-hiver',
  Sauce = 'sauce',
  Plant = 'vegetale',
  Cheese = 'fromage',
  Platter = 'planche',
  Reception = 'reception',
  Burger = 'burger',
  Sustainable = 'durable',
}

export enum CatalogDifficulty {
  Easy = 'easy',
  Medium = 'medium',
  Hard = 'hard',
}

export interface CatalogIngredientLine {
  /** The sub-preparation it belongs to ("Pour la ganache"), when the source says. */
  readonly section: string | null
  /** The line as written in the source, brand names removed. */
  readonly text: string
}

export interface CatalogRecipe {
  readonly id: string
  readonly name: string
  readonly category: CatalogCategory
  readonly chef: string | null
  readonly intro: string | null
  readonly servings: number | null
  readonly durationMinutes: number | null
  readonly difficulty: CatalogDifficulty | null
  readonly ingredients: readonly CatalogIngredientLine[]
  readonly steps: readonly string[]
  readonly sourceUrl: string
}

/** Where a catalogue comes from, shown wherever one of its recipes is (licence terms). */
export interface CatalogSource {
  readonly name: string
  readonly url: string
  readonly licence: string
}

/**
 * The book's tags a category implies. Only what the category states for sure:
 * "Viandes" is a main dish with meat, while "Cuisine asiatique" says nothing
 * about either, so it gets no tag rather than a guessed one.
 */
const CATEGORY_TAGS: Readonly<Record<CatalogCategory, readonly Tag[]>> = {
  [CatalogCategory.Dessert]: [Tag.TypeDessert],
  [CatalogCategory.Seafood]: [Tag.TypeMain, Tag.DietFish],
  [CatalogCategory.Meat]: [Tag.TypeMain, Tag.DietMeat],
  [CatalogCategory.Cocktail]: [],
  [CatalogCategory.Asian]: [],
  [CatalogCategory.Snacking]: [],
  [CatalogCategory.Italian]: [],
  [CatalogCategory.DishOfTheDay]: [Tag.TypeMain],
  [CatalogCategory.Pizza]: [Tag.TypeMain, Tag.FamilyOven],
  [CatalogCategory.Winter]: [Tag.TypeMain],
  [CatalogCategory.Sauce]: [],
  [CatalogCategory.Plant]: [Tag.DietVegetarian],
  [CatalogCategory.Cheese]: [],
  [CatalogCategory.Platter]: [],
  [CatalogCategory.Reception]: [Tag.OccasionGuests],
  [CatalogCategory.Burger]: [Tag.TypeMain, Tag.FamilySandwich],
  [CatalogCategory.Sustainable]: [],
}

export function catalogRecipeTags(recipe: CatalogRecipe): readonly Tag[] {
  return CATEGORY_TAGS[recipe.category]
}

/** Narrows a string read from the catalogue file. */
export function isCatalogCategory(value: string): value is CatalogCategory {
  return (Object.values(CatalogCategory) as string[]).includes(value)
}

export function isCatalogDifficulty(value: string): value is CatalogDifficulty {
  return (Object.values(CatalogDifficulty) as string[]).includes(value)
}
