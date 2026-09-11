/**
 * Tag vocabulary. See SPEC.md §5.3. Tags are prefixed strings: within a family
 * the filter is OR, across families it is AND.
 *
 * One enum rather than four unions, with the four families expressed as types
 * over its members — so `familyTagsOf` still cannot return a diet tag.
 */

export enum Tag {
  TypeStarter = 'type:starter',
  TypeMain = 'type:main',
  TypeDessert = 'type:dessert',

  DietVegetarian = 'diet:vegetarian',
  DietVegan = 'diet:vegan',
  DietFish = 'diet:fish',
  DietMeat = 'diet:meat',

  FamilyPasta = 'family:pasta',
  FamilyRice = 'family:rice',
  FamilyLegumes = 'family:legumes',
  FamilyPotatoes = 'family:potatoes',
  FamilySoup = 'family:soup',
  FamilySalad = 'family:salad',
  FamilyOven = 'family:oven',
  FamilyPan = 'family:pan',
  FamilySandwich = 'family:sandwich',

  OccasionQuick = 'occasion:quick',
  OccasionBatchCooking = 'occasion:batch-cooking',
  OccasionGuests = 'occasion:guests',
}

export enum TagFamily {
  Type = 'type',
  Diet = 'diet',
  Family = 'family',
  Occasion = 'occasion',
}

export type TypeTag = Tag.TypeStarter | Tag.TypeMain | Tag.TypeDessert

export type DietTag = Tag.DietVegetarian | Tag.DietVegan | Tag.DietFish | Tag.DietMeat

export type FamilyTag =
  | Tag.FamilyPasta
  | Tag.FamilyRice
  | Tag.FamilyLegumes
  | Tag.FamilyPotatoes
  | Tag.FamilySoup
  | Tag.FamilySalad
  | Tag.FamilyOven
  | Tag.FamilyPan
  | Tag.FamilySandwich

export type OccasionTag = Tag.OccasionQuick | Tag.OccasionBatchCooking | Tag.OccasionGuests

export const TYPE_TAGS: readonly TypeTag[] = [Tag.TypeStarter, Tag.TypeMain, Tag.TypeDessert]

export const DIET_TAGS: readonly DietTag[] = [
  Tag.DietVegetarian,
  Tag.DietVegan,
  Tag.DietFish,
  Tag.DietMeat,
]

export const FAMILY_TAGS: readonly FamilyTag[] = [
  Tag.FamilyPasta,
  Tag.FamilyRice,
  Tag.FamilyLegumes,
  Tag.FamilyPotatoes,
  Tag.FamilySoup,
  Tag.FamilySalad,
  Tag.FamilyOven,
  Tag.FamilyPan,
  Tag.FamilySandwich,
]

export const OCCASION_TAGS: readonly OccasionTag[] = [
  Tag.OccasionQuick,
  Tag.OccasionBatchCooking,
  Tag.OccasionGuests,
]

export const ALL_TAGS: readonly Tag[] = [
  ...TYPE_TAGS,
  ...DIET_TAGS,
  ...FAMILY_TAGS,
  ...OCCASION_TAGS,
]

/** Narrows a string read from storage or from the seed files. */
export function isTag(value: string): value is Tag {
  return (Object.values(Tag) as string[]).includes(value)
}

/** The part before the colon. */
export function tagFamilyOf(tag: Tag): TagFamily {
  return tag.slice(0, tag.indexOf(':')) as TagFamily
}

/** The `family:*` tags of a recipe, which drive the generator's diversity rule. */
export function familyTagsOf(tags: readonly Tag[]): readonly FamilyTag[] {
  return tags.filter((tag): tag is FamilyTag => tagFamilyOf(tag) === TagFamily.Family)
}

export function dietTagOf(tags: readonly Tag[]): DietTag | null {
  const diet = tags.find((tag): tag is DietTag => tagFamilyOf(tag) === TagFamily.Diet)
  return diet ?? null
}

/**
 * Tag filters are OR within a family and AND across families, so a recipe
 * matches when, for every family present in the filter, it carries at least one
 * of the requested tags.
 */
export function matchesTagFilter(recipeTags: readonly Tag[], filter: readonly Tag[]): boolean {
  const wantedByFamily = new Map<TagFamily, Tag[]>()

  for (const tag of filter) {
    const family = tagFamilyOf(tag)
    const bucket = wantedByFamily.get(family)

    if (bucket) {
      bucket.push(tag)
    } else {
      wantedByFamily.set(family, [tag])
    }
  }

  for (const wanted of wantedByFamily.values()) {
    const matchesFamily = wanted.some((tag) => recipeTags.includes(tag))

    if (!matchesFamily) {
      return false
    }
  }

  return true
}
