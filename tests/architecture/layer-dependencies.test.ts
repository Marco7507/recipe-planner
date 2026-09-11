import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The executable form of SPEC.md §2. Nothing outside the infrastructure and
 * composition layers may know how data is stored, so that swapping Dexie for an
 * authenticated synced backend stays an infrastructure-only change.
 *
 * This suite must keep passing. If a change makes it fail, the change is wrong,
 * not the test.
 */

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SRC = resolve(ROOT, 'src')

const LAYERS = ['domain', 'application', 'infrastructure', 'ui', 'composition'] as const
type Layer = (typeof LAYERS)[number]

/** Which layers each layer may import from. Dependencies point inwards only. */
const ALLOWED_IMPORTS: Record<Layer, readonly Layer[]> = {
  domain: ['domain'],
  application: ['application', 'domain'],
  infrastructure: ['infrastructure', 'application', 'domain'],
  ui: ['ui', 'application', 'domain'],
  composition: ['composition', 'infrastructure', 'application', 'domain', 'ui'],
}

/** Ambient state that would make the domain non-deterministic. Inject a port instead. */
const FORBIDDEN_IN_DOMAIN = [
  'Date.now',
  'Math.random',
  'crypto.',
  'window.',
  'document.',
  'navigator.',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch(',
] as const

/** Bare specifiers a test file may use despite its layer's ban. */
const TEST_ONLY_PACKAGES = new Set(['vitest', 'fake-indexeddb', 'fake-indexeddb/auto'])

interface SourceFile {
  readonly path: string
  readonly relativePath: string
  readonly layer: Layer
  readonly isTest: boolean
  readonly text: string
}

function listFiles(directory: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(directory)) {
    const full = resolve(directory, entry)
    if (statSync(full).isDirectory()) {
      found.push(...listFiles(full))
    } else if (/\.tsx?$/.test(entry)) {
      found.push(full)
    }
  }
  return found
}

function layerOf(absolutePath: string): Layer | null {
  const segments = relative(SRC, absolutePath).split(sep)
  // A file sitting directly in src/ (main.tsx) is part of the composition root.
  if (segments.length === 1) {
    return 'composition'
  }

  const first = segments[0]
  return LAYERS.find((layer) => layer === first) ?? null
}

/** Strips comments so that a path mentioned in prose is not read as an import. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function importsOf(text: string): string[] {
  const body = stripComments(text)
  const specifiers: string[] = []
  const staticImports = /(?:^|[\s;}])(?:import|export)[\s\S]*?from\s*['"]([^'"]+)['"]/g
  const sideEffectImports = /(?:^|[\s;}])import\s*['"]([^'"]+)['"]/g
  const dynamicImports = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  for (const pattern of [staticImports, sideEffectImports, dynamicImports]) {
    for (const match of body.matchAll(pattern)) {
      if (match[1]) {
        specifiers.push(match[1])
      }
    }
  }
  return specifiers
}

const sourceFiles: readonly SourceFile[] = listFiles(SRC).flatMap((path) => {
  const layer = layerOf(path)
  if (!layer) {
    return []
  }

  return [
    {
      path,
      relativePath: relative(ROOT, path),
      layer,
      isTest: /\.test\.tsx?$/.test(path),
      text: readFileSync(path, 'utf8'),
    },
  ]
})

const filesIn = (layer: Layer) => sourceFiles.filter((file) => file.layer === layer)

describe('the scan itself', () => {
  // Guards against this whole suite passing vacuously because it found nothing.
  it('finds source files to inspect', () => {
    expect(sourceFiles.length).toBeGreaterThan(0)
  })

  it('finds domain files, the layer with the strictest rules', () => {
    expect(filesIn('domain').length).toBeGreaterThan(0)
  })

  it('assigns every file under src/ to a known layer', () => {
    const unassigned = listFiles(SRC).filter((path) => layerOf(path) === null)
    expect(unassigned.map((path) => relative(ROOT, path))).toEqual([])
  })
})

describe('layer dependencies point inwards only', () => {
  it.each(LAYERS)('%s imports only from layers it is allowed to see', (layer) => {
    const violations: string[] = []

    for (const file of filesIn(layer)) {
      for (const specifier of importsOf(file.text)) {
        if (!specifier.startsWith('.')) {
          continue
        }

        const target = resolve(dirname(file.path), specifier)
        const targetLayer = layerOf(target)
        if (!targetLayer) {
          continue
        }
        if (!ALLOWED_IMPORTS[layer].includes(targetLayer)) {
          violations.push(`${file.relativePath} imports ${targetLayer} ("${specifier}")`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})

describe('the inner layers depend on no technology', () => {
  it.each(['domain', 'application'] as const)('%s imports no external package', (layer) => {
    const violations: string[] = []

    for (const file of filesIn(layer)) {
      for (const specifier of importsOf(file.text)) {
        if (specifier.startsWith('.')) {
          continue
        }
        if (file.isTest && TEST_ONLY_PACKAGES.has(specifier)) {
          continue
        }

        violations.push(`${file.relativePath} imports "${specifier}"`)
      }
    }

    expect(violations).toEqual([])
  })
})

describe('only the composition root reaches infrastructure', () => {
  it('no file outside src/composition/ and src/main.tsx imports infrastructure', () => {
    const violations: string[] = []

    for (const file of sourceFiles) {
      if (file.layer === 'composition' || file.layer === 'infrastructure') {
        continue
      }

      for (const specifier of importsOf(file.text)) {
        const resolved = specifier.startsWith('.')
          ? layerOf(resolve(dirname(file.path), specifier))
          : null
        if (resolved === 'infrastructure') {
          violations.push(`${file.relativePath} imports infrastructure ("${specifier}")`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})

describe('the domain is deterministic', () => {
  it('reads no ambient time, randomness or browser state', () => {
    const violations: string[] = []

    for (const file of filesIn('domain')) {
      const body = stripComments(file.text)
      for (const forbidden of FORBIDDEN_IN_DOMAIN) {
        if (body.includes(forbidden)) {
          violations.push(`${file.relativePath} uses "${forbidden}"`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})
