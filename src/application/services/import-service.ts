import { parseRecipeDocument, type RecipeDraft } from '../../domain/services/parse-recipe-document'
import { parseRecipeText, type TextRecipe } from '../../domain/services/parse-recipe-text'
import type { DocumentFetcher, IngredientRepository, SettingsRepository } from '../ports'

/**
 * The two import paths of SPEC.md §7. Both return a *draft* and never write:
 * a parsed recipe pre-fills the edit form so you can glance at it first.
 */

/**
 * The reason is a code, not a sentence: it may come from the parser
 * (`no-json-ld`) or from the fetcher (`no-proxy-configured`), and saying it in
 * French is the UI's job.
 */
export type ImportResult =
  | { readonly ok: true; readonly draft: RecipeDraft }
  | { readonly ok: false; readonly reason: string }

export interface ImportServiceDeps {
  readonly fetcher: DocumentFetcher
  readonly ingredients: IngredientRepository
  readonly settings: SettingsRepository
}

export function createImportService(deps: ImportServiceDeps) {
  const { fetcher, ingredients, settings } = deps

  /** Path B: paste the page's HTML. Works offline, needs no infrastructure. */
  const importFromHtml = async (html: string, sourceUrl?: string): Promise<ImportResult> =>
    parseRecipeDocument(html, {
      ingredients: await ingredients.findAll(),
      ...(sourceUrl === undefined ? {} : { sourceUrl }),
    })

  return {
    importFromHtml,

    /**
     * Several recipes written as plain text (pasted, or read from a .txt or .md
     * file). Like the other paths it only reads: the drafts are shown for review
     * and saved by the recipe book.
     */
    readRecipesFromText(text: string): readonly TextRecipe[] {
      return parseRecipeText(text)
    },

    /** Path A: through the configured proxy, because CORS forbids the direct call. */
    async importFromUrl(url: string): Promise<ImportResult> {
      const fetched = await fetcher.fetchHtml(url)
      if (!fetched.ok) {
        return { ok: false, reason: fetched.reason }
      }

      return importFromHtml(fetched.html, url)
    },

    /** The URL import stays disabled until a proxy is configured (§7). */
    async isUrlImportAvailable(): Promise<boolean> {
      const configured = (await settings.get())?.importProxyUrl
      return typeof configured === 'string' && configured.trim() !== ''
    },
  }
}

export type ImportService = ReturnType<typeof createImportService>
