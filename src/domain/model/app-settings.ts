import { DEFAULT_AISLE_ORDER, type AisleId } from './aisle'

/** Single-row settings document. See SPEC.md §5.2. */
export interface AppSettings {
  readonly aisleOrder: readonly AisleId[]
  /** Omitted in older settings and until the first custom name is saved. */
  readonly aisleNames?: Readonly<Partial<Record<AisleId, string>>>
  readonly defaultServings: number
  readonly hidePantryStaples: boolean
  readonly importProxyUrl: string | null
  readonly seedVersion: number
  readonly updatedAt: number
}

/** The version of `seed-data/` currently shipped. Bumping it re-seeds. */
export const CURRENT_SEED_VERSION = 1

export function defaultAppSettings(at: number): AppSettings {
  return {
    aisleOrder: DEFAULT_AISLE_ORDER,
    defaultServings: 2,
    hidePantryStaples: true,
    importProxyUrl: null,
    seedVersion: 0,
    updatedAt: at,
  }
}
