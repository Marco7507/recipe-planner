/**
 * Serialises writes. Every command in this layer is a read-modify-write on a
 * whole aggregate, so two of them overlapping lose one of the two changes —
 * typing two items into the quick-add field quickly enough is all it takes.
 *
 * One queue is shared by every service that writes, because they write to the
 * same aggregates: adding a free item and committing a generated menu both
 * rewrite the active list.
 */

export interface TaskQueue {
  run<T>(task: () => Promise<T>): Promise<T>
}

export function createTaskQueue(): TaskQueue {
  let tail: Promise<unknown> = Promise.resolve()

  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      // The queue survives a failing task: `tail` is always a settled-to-void
      // promise, so one rejected command cannot wedge every later one.
      const result = tail.then(task, task)
      tail = result.then(
        () => undefined,
        () => undefined,
      )
      return result
    },
  }
}
