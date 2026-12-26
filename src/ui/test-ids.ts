/**
 * The `data-testid` values the end-to-end tests find the interface by. They are
 * declared once and imported by both sides, so renaming one cannot leave a test
 * looking for an element that no longer exists.
 *
 * Repeated elements (a recipe card, a shopping line) share one id; a test
 * narrows it down by the text the element shows.
 */
export enum TestId {
  // Shell
  TabList = 'tab-list',
  TabListBadge = 'tab-list-badge',
  TabRecipes = 'tab-recipes',
  TabStats = 'tab-stats',
  TabSettings = 'tab-settings',
  ScreenTitle = 'screen-title',
  SheetClose = 'sheet-close',
  SheetHandle = 'sheet-handle',
  StepperIncrease = 'stepper-increase',
  StepperValue = 'stepper-value',

  // Liste
  QuickAddInput = 'quick-add-input',
  QuickAddPreview = 'quick-add-preview',
  AisleSection = 'aisle-section',
  ShoppingLine = 'shopping-line',
  ShoppingLineToggle = 'shopping-line-toggle',
  ShoppingCounter = 'shopping-counter',
  DishesToggle = 'dishes-toggle',
  DishRow = 'dish-row',
  GenerateDishes = 'generate-dishes',
  AddRecipeLink = 'add-recipe-link',
  CompleteShopping = 'complete-shopping',
  CompleteShoppingConfirm = 'complete-shopping-confirm',

  // Generation sheet
  GeneratedDish = 'generated-dish',
  GeneratedDishLock = 'generated-dish-lock',
  GenerationRerollAll = 'generation-reroll-all',
  GenerationCommit = 'generation-commit',

  // Recettes
  RecipeSearch = 'recipe-search',
  RecipeCard = 'recipe-card',
  RecipeCardLink = 'recipe-card-link',
  RecipeCardAdd = 'recipe-card-add',
  RecipeMenuToggle = 'recipe-menu-toggle',
  RecipeMenuNew = 'recipe-menu-new',
  RecipeMenuImportMany = 'recipe-menu-import-many',
  FiltersOpen = 'filters-open',
  FiltersApply = 'filters-apply',
  FiltersClear = 'filters-clear',
  FilterDuration = 'filter-duration',
  FilterTag = 'filter-tag',
  RecentShopping = 'recent-shopping',
  RecentShoppingToggle = 'recent-shopping-toggle',
  RecentShoppingRecipe = 'recent-shopping-recipe',

  // Several recipes from text
  BulkImportText = 'bulk-import-text',
  BulkImportAnalyse = 'bulk-import-analyse',
  BulkImportCandidate = 'bulk-import-candidate',
  BulkImportCandidateToggle = 'bulk-import-candidate-toggle',
  BulkImportSave = 'bulk-import-save',

  // Recipe form
  RecipeFormName = 'recipe-form-name',
  RecipeFormIngredients = 'recipe-form-ingredients',
  RecipeFormSteps = 'recipe-form-steps',
  RecipeFormMore = 'recipe-form-more',
  RecipeFormDuration = 'recipe-form-duration',
  RecipeFormTag = 'recipe-form-tag',
  RecipeFormSave = 'recipe-form-save',

  // Recipe page
  RecipeSummary = 'recipe-summary',
  RecipeIngredient = 'recipe-ingredient',
  RecipeStep = 'recipe-step',
  RecipeTag = 'recipe-tag',
  RecipeAddToList = 'recipe-add-to-list',
  RecipeEdit = 'recipe-edit',
  RecipeCook = 'recipe-cook',
  RecipeLogCooking = 'recipe-log-cooking',
  RecipeRating = 'recipe-rating',
  RecipeDelete = 'recipe-delete',
  RecipeDeleteConfirm = 'recipe-delete-confirm',

  // Cook mode
  CookProgress = 'cook-progress',
  CookStep = 'cook-step',
  CookPrevious = 'cook-previous',
  CookNext = 'cook-next',
  CookFinish = 'cook-finish',

  // Stats
  StatsTopSelected = 'stats-top-selected',
  StatsLastCooked = 'stats-last-cooked',

  // Réglages
  SettingsHistory = 'settings-history',
  SettingsBackup = 'settings-backup',
  HistoryEntry = 'history-entry',
  BackupExport = 'backup-export',
  BackupImport = 'backup-import',
  BackupImportConfirm = 'backup-import-confirm',
}
