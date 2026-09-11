import type { SettingsRepository } from '../../application/ports'
import type { AppSettings } from '../../domain/model/app-settings'
import { observeQuery, SETTINGS_KEY, type RecipePlannerDatabase } from './database'

export function createDexieSettingsRepository(db: RecipePlannerDatabase): SettingsRepository {
  const get = async (): Promise<AppSettings | null> => (await db.settings.get(SETTINGS_KEY)) ?? null

  return {
    get,

    async save(settings: AppSettings): Promise<void> {
      await db.settings.put(settings, SETTINGS_KEY)
    },

    observe() {
      return observeQuery(get)
    },
  }
}
