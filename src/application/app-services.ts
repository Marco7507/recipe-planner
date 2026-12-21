import type { Clock, PhotoStore } from './ports'
import type { BackupService } from './services/backup-service'
import type { CatalogService } from './services/catalog-service'
import type { DiscoverService } from './services/discover-service'
import type { ImportService } from './services/import-service'
import type { RecipeService } from './services/recipe-service'
import type { ShoppingListService } from './services/shopping-list-service'
import type { StatisticsService } from './services/statistics-service'

/**
 * What the UI is allowed to know about the application: the services, and the
 * two capabilities that are deliberately not ports (§2.3). The composition root
 * builds a value of this shape; the UI receives one through React context and
 * never learns which adapters are behind it.
 */
export interface AppServices {
  readonly shoppingList: ShoppingListService
  readonly recipeBook: RecipeService
  readonly catalog: CatalogService
  readonly imports: ImportService
  readonly discover: DiscoverService
  readonly statistics: StatisticsService
  readonly backup: BackupService
  readonly photos: PhotoStore
  readonly compressImage: (source: Blob, options?: { maxWidth?: number }) => Promise<Blob>
  readonly clock: Clock
}
