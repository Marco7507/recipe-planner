import { describe, expect, it, vi } from 'vitest'
import type { Observer, Subscribable, Subscription } from './ports'
import { combineLatest, mapSubscribable, subscribableOf } from './reactive'

/** A hand-rolled source, so the tests drive emissions rather than a database. */
function createSource<T>(initial?: T) {
  const observers = new Set<Observer<T>>()
  let unsubscribes = 0
  let current: { value: T } | null = initial === undefined ? null : { value: initial }

  const subscribable: Subscribable<T> = {
    subscribe(observer: Observer<T>): Subscription {
      observers.add(observer)
      if (current) {
        observer.next(current.value)
      }

      return {
        unsubscribe: () => {
          observers.delete(observer)
          unsubscribes += 1
        },
      }
    },
  }

  return {
    subscribable,
    emit(value: T) {
      current = { value }
      for (const observer of observers) observer.next(value)
    },
    fail(cause: unknown) {
      for (const observer of observers) observer.error?.(cause)
    },
    get observerCount() {
      return observers.size
    },
    get unsubscribeCount() {
      return unsubscribes
    },
  }
}

describe('subscribableOf', () => {
  it('emits its value on subscription', () => {
    const next = vi.fn()
    subscribableOf(42).subscribe({ next })
    expect(next).toHaveBeenCalledWith(42)
  })
})

describe('mapSubscribable', () => {
  it('projects every emission', () => {
    const source = createSource<number>(1)
    const seen: string[] = []
    mapSubscribable(source.subscribable, (value) => `#${value}`).subscribe({
      next: (value) => seen.push(value),
    })
    source.emit(2)
    expect(seen).toEqual(['#1', '#2'])
  })

  it('reports a failing projection as an error rather than throwing', () => {
    const source = createSource<number>(1)
    const error = vi.fn()
    mapSubscribable(source.subscribable, () => {
      throw new Error('boom')
    }).subscribe({ next: vi.fn(), error })
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'boom' }))
  })

  it('unsubscribes from the source', () => {
    const source = createSource<number>(1)
    mapSubscribable(source.subscribable, (value) => value)
      .subscribe({ next: vi.fn() })
      .unsubscribe()
    expect(source.observerCount).toBe(0)
  })
})

describe('combineLatest', () => {
  it('waits for every source before emitting', () => {
    const a = createSource<number>()
    const b = createSource<string>()
    const next = vi.fn()
    combineLatest([a.subscribable, b.subscribable]).subscribe({ next })

    a.emit(1)
    expect(next).not.toHaveBeenCalled()
    b.emit('x')
    expect(next).toHaveBeenCalledExactlyOnceWith([1, 'x'])
  })

  it('re-emits on every subsequent change, in order', () => {
    const a = createSource<number>(1)
    const b = createSource<number>(10)
    const seen: number[][] = []
    combineLatest([a.subscribable, b.subscribable]).subscribe({
      next: (value) => seen.push([...value]),
    })

    a.emit(2)
    b.emit(20)
    expect(seen).toEqual([
      [1, 10],
      [2, 10],
      [2, 20],
    ])
  })

  it('gives a late subscriber the current values straight away', () => {
    const a = createSource<number>(1)
    const b = createSource<number>(2)
    const combined = combineLatest([a.subscribable, b.subscribable])
    combined.subscribe({ next: vi.fn() })
    a.emit(5)

    const next = vi.fn()
    combined.subscribe({ next })
    expect(next).toHaveBeenCalledExactlyOnceWith([5, 2])
  })

  it('emits a copy, so a consumer holding onto it sees a stable value', () => {
    const a = createSource<number>(1)
    const seen: number[][] = []
    combineLatest([a.subscribable]).subscribe({ next: (value) => seen.push(value) })
    a.emit(2)
    expect(seen[0]).toEqual([1])
    expect(seen[1]).toEqual([2])
  })

  it('unsubscribes from every source exactly once', () => {
    const a = createSource<number>(1)
    const b = createSource<number>(2)
    const subscription = combineLatest([a.subscribable, b.subscribable]).subscribe({
      next: vi.fn(),
    })

    subscription.unsubscribe()
    expect(a.unsubscribeCount).toBe(1)
    expect(b.unsubscribeCount).toBe(1)
  })

  it('stops emitting once unsubscribed', () => {
    const a = createSource<number>(1)
    const b = createSource<number>(2)
    const next = vi.fn()
    const subscription = combineLatest([a.subscribable, b.subscribable]).subscribe({ next })

    subscription.unsubscribe()
    a.emit(9)
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('propagates an error from any source', () => {
    const a = createSource<number>(1)
    const b = createSource<number>(2)
    const error = vi.fn()
    combineLatest([a.subscribable, b.subscribable]).subscribe({ next: vi.fn(), error })

    b.fail(new Error('database gone'))
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'database gone' }))
  })

  it('emits immediately for an empty list of sources', () => {
    const next = vi.fn()
    combineLatest([]).subscribe({ next })
    expect(next).toHaveBeenCalledExactlyOnceWith([])
  })
})
