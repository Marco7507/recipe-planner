import { describe, expect, it } from 'vitest'
import { createTaskQueue, DataLock } from './task-queue'

describe('createTaskQueue', () => {
  const recording =
    (events: string[], name: string, delayMs = 5) =>
    async () => {
      events.push(`${name}:start`)
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      events.push(`${name}:end`)
    }

  it('runs commands that share a lock one after another', async () => {
    const queue = createTaskQueue()
    const events: string[] = []

    await Promise.all([
      queue.run([DataLock.ShoppingLists], recording(events, 'a')),
      queue.run([DataLock.ShoppingLists], recording(events, 'b')),
      queue.run([DataLock.ShoppingLists], recording(events, 'c')),
    ])

    expect(events).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end'])
  })

  it('lets commands on different locks overlap', async () => {
    const queue = createTaskQueue()
    const events: string[] = []

    await Promise.all([
      queue.run([DataLock.ShoppingLists], recording(events, 'list')),
      queue.run([DataLock.Recipes], recording(events, 'recipe')),
    ])

    // Both started before either finished: saving a recipe does not wait behind
    // a shopping list write.
    expect(events.slice(0, 2).sort()).toEqual(['list:start', 'recipe:start'])
  })

  it('makes a command wait for every lock it names', async () => {
    const queue = createTaskQueue()
    const events: string[] = []

    const slowList = queue.run([DataLock.ShoppingLists], recording(events, 'list', 20))
    const both = queue.run([DataLock.ShoppingLists, DataLock.CookLogs], recording(events, 'both'))

    await Promise.all([slowList, both])

    expect(events).toEqual(['list:start', 'list:end', 'both:start', 'both:end'])
  })

  it('never lets two multi-lock commands deadlock on each other', async () => {
    const queue = createTaskQueue()
    const events: string[] = []

    await Promise.all([
      queue.run([DataLock.Recipes, DataLock.Ingredients], recording(events, 'a')),
      queue.run([DataLock.Ingredients, DataLock.Recipes], recording(events, 'b')),
    ])

    expect(events).toEqual(['a:start', 'a:end', 'b:start', 'b:end'])
  })

  it('returns the result of each command', async () => {
    const queue = createTaskQueue()

    expect(
      await Promise.all([
        queue.run([DataLock.Recipes], async () => 1),
        queue.run([DataLock.Recipes], async () => 2),
      ]),
    ).toEqual([1, 2])
  })

  it('releases a lock even when the command fails', async () => {
    const queue = createTaskQueue()

    const failed = queue.run([DataLock.Recipes], async () => {
      throw new Error('boom')
    })

    await expect(failed).rejects.toThrow('boom')
    await expect(queue.run([DataLock.Recipes], async () => 'still here')).resolves.toBe(
      'still here',
    )
  })
})
