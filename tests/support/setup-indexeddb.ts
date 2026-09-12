/**
 * Dexie reads the `indexedDB` global when its module is evaluated, so the fake
 * has to be installed before any import chain reaches it. A setup file is the
 * only place that is reliably true — doing it per test file makes the result
 * depend on the order of that file's imports.
 */
import 'fake-indexeddb/auto'
