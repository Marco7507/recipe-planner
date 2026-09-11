import { Tag, TagFamily } from '../../domain/model/tag'

const LABELS: Record<Tag, string> = {
  [Tag.TypeStarter]: 'Entrée',
  [Tag.TypeMain]: 'Plat',
  [Tag.TypeDessert]: 'Dessert',
  [Tag.DietVegetarian]: 'Végétarien',
  [Tag.DietVegan]: 'Végétalien',
  [Tag.DietFish]: 'Poisson',
  [Tag.DietMeat]: 'Viande',
  [Tag.FamilyPasta]: 'Pâtes',
  [Tag.FamilyRice]: 'Riz',
  [Tag.FamilyLegumes]: 'Légumineuses',
  [Tag.FamilyPotatoes]: 'Pommes de terre',
  [Tag.FamilySoup]: 'Soupe',
  [Tag.FamilySalad]: 'Salade',
  [Tag.FamilyOven]: 'Au four',
  [Tag.FamilyPan]: 'À la poêle',
  [Tag.FamilySandwich]: 'Sandwich',
  [Tag.OccasionQuick]: 'Rapide',
  [Tag.OccasionBatchCooking]: 'Batch cooking',
  [Tag.OccasionGuests]: 'Invités',
}

const FAMILY_LABELS: Record<TagFamily, string> = {
  [TagFamily.Type]: 'Type',
  [TagFamily.Diet]: 'Régime',
  [TagFamily.Family]: 'Famille',
  [TagFamily.Occasion]: 'Occasion',
}

export function formatTag(tag: Tag): string {
  return LABELS[tag]
}

export function formatTagFamily(family: TagFamily): string {
  return FAMILY_LABELS[family]
}
