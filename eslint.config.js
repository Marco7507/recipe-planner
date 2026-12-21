import js from '@eslint/js'
import tseslint from 'typescript-eslint'

/**
 * ESLint enforces the technology bans, where matching by package name is exact
 * and reliable. The path-based layer rules live in
 * tests/architecture/layer-dependencies.test.ts, which resolves relative
 * specifiers properly instead of guessing with globs. See SPEC.md §2.2.
 */
const BANNED_TECHNOLOGY = ['dexie', 'dexie-react-hooks']
const BANNED_UI_FRAMEWORK = ['react', 'react-dom', 'react-router']

const banPackages = (names, message) => ({
  'no-restricted-imports': ['error', { paths: names.map((name) => ({ name, message })) }],
})

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Build scripts run in Node.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: banPackages(
      [...BANNED_TECHNOLOGY, ...BANNED_UI_FRAMEWORK],
      'The domain layer depends on nothing. Take the value as an argument instead. See SPEC.md §2.1.',
    ),
  },
  {
    files: ['src/application/**/*.ts'],
    rules: banPackages(
      [...BANNED_TECHNOLOGY, ...BANNED_UI_FRAMEWORK],
      'The application layer depends on ports only, never on a technology. See SPEC.md §2.1.',
    ),
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: banPackages(
      BANNED_TECHNOLOGY,
      'The UI must never know Dexie exists. Subscribe through a port instead. See SPEC.md §5.4.',
    ),
  },
)
