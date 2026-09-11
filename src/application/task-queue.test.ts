import { describe, expect, it } from 'vitest'
import { createTaskQueue } from './task-queue'

describe('createTaskQueue', () => {
  it('runs tasks one after another, never overlapping', async () => {
    const queue = createTaskQueue()
    const events: string[] = []

    const task = (name: string) => async () => {
      events.push(`${name}:start`)
      await new Promise((resolve) => setTimeout(resolve, 5))
      events.push(`${name}:end`)
    }

    await Promise.all([queue.run(task('a')), queue.run(task('b')), queue.run(task('c'))])

    expect(events).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end'])
  })

  it('returns each task’s own result', async () => {
    const queue = createTaskQueue()
    expect(await Promise.all([queue.run(async () => 1), queue.run(async () => 2)])).toEqual([1, 2])
  })

  it('keeps running after a task fails', async () => {
    const queue = createTaskQueue()
    const failed = queue.run(async () => {
      throw new Error('boom')
    })

    await expect(failed).rejects.toThrow('boom')
    await expect(queue.run(async () => 'still here')).resolves.toBe('still here')
  })
})
