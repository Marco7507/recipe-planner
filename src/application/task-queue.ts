/**
 * Serialises writes, one queue per group of data rather than one for the whole
 * app.
 *
 * Every command in this layer is a read-modify-write of a whole aggregate, so
 * two overlapping commands each read before the other wrote and one of the two
 * changes vanished — typing two items into the quick-add field quickly enough
 * was all it took.
 *
 * A single global queue fixed that but made every write wait behind every other
 * one, including writes that could not possibly collide. Locks are taken per
 * group instead: saving a recipe no longer blocks ticking a line.
 */

export enum DataLock {
  ShoppingLists = 'shopping-lists',
  Recipes = 'recipes',
  Ingredients = 'ingredients',
  CookLogs = 'cook-logs',
  Settings = 'settings',
}

export interface TaskQueue {
  /** Runs `task` once every lock it names is free, holding them until it settles. */
  run<T>(locks: readonly DataLock[], task: () => Promise<T>): Promise<T>
}

export const EVERY_LOCK: readonly DataLock[] = Object.values(DataLock)

export function createTaskQueue(): TaskQueue {
  const tails = new Map<DataLock, Promise<unknown>>()

  return {
    run<T>(locks: readonly DataLock[], task: () => Promise<T>): Promise<T> {
      const held = locks.map((lock) => tails.get(lock) ?? Promise.resolve())

      // Reading the tails and publishing the new ones happens in one
      // uninterrupted step, so two multi-lock commands can never each hold half
      // of what the other is waiting for.
      const result = Promise.allSettled(held).then(task)

      // A rejected task must not wedge its locks: the tail always settles.
      const released = result.then(
        () => undefined,
        () => undefined,
      )

      for (const lock of locks) {
        tails.set(lock, released)
      }

      return result
    },
  }
}
