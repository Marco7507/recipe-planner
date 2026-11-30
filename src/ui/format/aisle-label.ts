import { Aisle, availableAisle, isAisle, type AisleId } from '../../domain/model/aisle'
import type { AppSettings } from '../../domain/model/app-settings'
import { fr } from '../i18n/fr'

export function formatAisle(aisle: AisleId, settings?: AppSettings): string {
  const id = availableAisle(aisle, settings?.aisleOrder)
  return settings?.aisleNames?.[id] ?? fr.aisleNames[isAisle(id) ? id : Aisle.Other]
}
