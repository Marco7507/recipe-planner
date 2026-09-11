/**
 * Plain string aliases rather than branded types. See SPEC.md §5.2: branding
 * would buy compile-time protection against mixing ids at the cost of a cast at
 * every literal and every boundary, which does not pay for itself here.
 */

export type IngredientId = string
export type RecipeId = string
export type ShoppingListId = string
export type FreeItemId = string
export type CookLogId = string
export type PhotoId = string
