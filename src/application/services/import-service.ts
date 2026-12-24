import { parseRecipeDocument, type RecipeDraft } from '../../domain/services/parse-recipe-document'
import { parseRecipeText, type TextRecipe } from '../../domain/services/parse-recipe-text'
import type { IngredientRepository } from '../ports'

/**
 * Importing recipes (SPEC.md §7). It returns *drafts* and never writes: a parsed
 * recipe pre-fills the edit form so you can glance at it first.
 */

/**
 * The reason is the parser's code (`no-json-ld`), not a sentence: saying it in
 * French is the UI's job.
 */
export type ImportResult =
  | { readonly ok: true; readonly draft: RecipeDraft }
  | { readonly ok: false; readonly reason: string }

export interface ImportServiceDeps {
  readonly ingredients: IngredientRepository
}

export function createImportService(deps: ImportServiceDeps) {
  const { ingredients } = deps

  return {
    /** The pasted source of a recipe page. Works offline, needs no infrastructure. */
    async importFromHtml(html: string): Promise<ImportResult> {
      return parseRecipeDocument(html, { ingredients: await ingredients.findAll() })
    },

    /**
     * Several recipes written as plain text (pasted, or read from a .txt or .md
     * file). It only reads too: the drafts are shown for review and saved by the
     * recipe book.
     */
    readRecipesFromText(text: string): readonly TextRecipe[] {
      return parseRecipeText(text)
    },
  }
}

export type ImportService = ReturnType<typeof createImportService>
