import type { Tag, TagFamily } from '../../domain/model/tag'

const LABELS: Record<Tag, string> = {
  'type:starter': 'Entrée',
  'type:main': 'Plat',
  'type:dessert': 'Dessert',
  'diet:vegetarian': 'Végétarien',
  'diet:vegan': 'Végétalien',
  'diet:fish': 'Poisson',
  'diet:meat': 'Viande',
  'family:pasta': 'Pâtes',
  'family:rice': 'Riz',
  'family:legumes': 'Légumineuses',
  'family:potatoes': 'Pommes de terre',
  'family:soup': 'Soupe',
  'family:salad': 'Salade',
  'family:oven': 'Au four',
  'family:pan': 'À la poêle',
  'family:sandwich': 'Sandwich',
  'occasion:quick': 'Rapide',
  'occasion:batch-cooking': 'Batch cooking',
  'occasion:guests': 'Invités',
}

const FAMILY_LABELS: Record<TagFamily, string> = {
  type: 'Type',
  diet: 'Régime',
  family: 'Famille',
  occasion: 'Occasion',
}

export function formatTag(tag: Tag): string {
  return LABELS[tag]
}

export function formatTagFamily(family: TagFamily): string {
  return FAMILY_LABELS[family]
}
