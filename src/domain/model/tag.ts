/**
 * Tag vocabulary. See SPEC.md §5.3. Tags are prefixed strings: within a family
 * the filter is OR, across families it is AND.
 */

export const TAG_FAMILIES = ['type', 'diet', 'family', 'occasion'] as const
export type TagFamily = (typeof TAG_FAMILIES)[number]

export type TypeTag = 'type:starter' | 'type:main' | 'type:dessert'

export type DietTag = 'diet:vegetarian' | 'diet:vegan' | 'diet:fish' | 'diet:meat'

export type FamilyTag =
  | 'family:pasta'
  | 'family:rice'
  | 'family:legumes'
  | 'family:potatoes'
  | 'family:soup'
  | 'family:salad'
  | 'family:oven'
  | 'family:pan'
  | 'family:sandwich'

export type OccasionTag = 'occasion:quick' | 'occasion:batch-cooking' | 'occasion:guests'

export type Tag = TypeTag | DietTag | FamilyTag | OccasionTag

export const TYPE_TAGS: readonly TypeTag[] = ['type:starter', 'type:main', 'type:dessert']

export const DIET_TAGS: readonly DietTag[] = [
  'diet:vegetarian',
  'diet:vegan',
  'diet:fish',
  'diet:meat',
]

export const FAMILY_TAGS: readonly FamilyTag[] = [
  'family:pasta',
  'family:rice',
  'family:legumes',
  'family:potatoes',
  'family:soup',
  'family:salad',
  'family:oven',
  'family:pan',
  'family:sandwich',
]

export const OCCASION_TAGS: readonly OccasionTag[] = [
  'occasion:quick',
  'occasion:batch-cooking',
  'occasion:guests',
]

export const ALL_TAGS: readonly Tag[] = [
  ...TYPE_TAGS,
  ...DIET_TAGS,
  ...FAMILY_TAGS,
  ...OCCASION_TAGS,
]

export function isTag(value: string): value is Tag {
  return (ALL_TAGS as readonly string[]).includes(value)
}

/** The part before the colon, or null when the string is not a known tag. */
export function tagFamilyOf(tag: Tag): TagFamily {
  return tag.slice(0, tag.indexOf(':')) as TagFamily
}

/** The `family:*` tags of a recipe, which drive the generator's diversity rule. */
export function familyTagsOf(tags: readonly Tag[]): readonly FamilyTag[] {
  return tags.filter((tag): tag is FamilyTag => tagFamilyOf(tag) === 'family')
}

export function dietTagOf(tags: readonly Tag[]): DietTag | null {
  return tags.find((tag): tag is DietTag => tagFamilyOf(tag) === 'diet') ?? null
}

/**
 * Tag filters are OR within a family and AND across families, so a recipe
 * matches when, for every family present in the filter, it carries at least one
 * of the requested tags.
 */
export function matchesTagFilter(recipeTags: readonly Tag[], filter: readonly Tag[]): boolean {
  const byFamily = new Map<TagFamily, Tag[]>()
  for (const tag of filter) {
    const family = tagFamilyOf(tag)
    const bucket = byFamily.get(family)
    if (bucket) bucket.push(tag)
    else byFamily.set(family, [tag])
  }

  for (const wanted of byFamily.values()) {
    if (!wanted.some((tag) => recipeTags.includes(tag))) return false
  }
  return true
}
