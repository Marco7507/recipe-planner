// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Observer, Subscribable, Subscription } from '../../src/application/ports'
import { useSubscribable } from '../../src/ui/hooks/use-subscribable'

/**
 * The single bridge between the reactive contract and React. If it leaks a
 * subscription or keeps rendering after unmount, every screen leaks.
 */

afterEach(cleanup)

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
      act(() => {
        for (const observer of observers) {
          observer.next(value)
        }
      })
    },
    fail(cause: unknown) {
      act(() => {
        for (const observer of observers) {
          observer.error?.(cause)
        }
      })
    },
    get observerCount() {
      return observers.size
    },
    get unsubscribeCount() {
      return unsubscribes
    },
  }
}

function Probe(props: { source: Subscribable<string>; token?: number }) {
  const { data, error, isLoading } = useSubscribable(() => props.source, [props.token])

  return (
    <dl>
      <dt>data</dt>
      <dd>{data ?? '—'}</dd>
      <dt>loading</dt>
      <dd>{String(isLoading)}</dd>
      <dt>error</dt>
      <dd>{error ? String(error) : '—'}</dd>
    </dl>
  )
}

const readData = () => screen.getAllByRole('definition')[0]?.textContent
const readLoading = () => screen.getAllByRole('definition')[1]?.textContent
const readError = () => screen.getAllByRole('definition')[2]?.textContent

describe('useSubscribable', () => {
  it('reports loading until the first value arrives', () => {
    const source = createSource<string>()
    render(<Probe source={source.subscribable} />)

    expect(readLoading()).toBe('true')
    expect(readData()).toBe('—')

    source.emit('first')

    expect(readLoading()).toBe('false')
    expect(readData()).toBe('first')
  })

  it('takes the value a source emits on subscription', () => {
    const source = createSource('immediate')
    render(<Probe source={source.subscribable} />)

    expect(readData()).toBe('immediate')
    expect(readLoading()).toBe('false')
  })

  it('re-renders on every later emission', () => {
    const source = createSource('one')
    render(<Probe source={source.subscribable} />)

    source.emit('two')
    expect(readData()).toBe('two')

    source.emit('three')
    expect(readData()).toBe('three')
  })

  it('surfaces an error without losing the value it already had', () => {
    const source = createSource('value')
    render(<Probe source={source.subscribable} />)

    source.fail(new Error('database gone'))

    expect(readError()).toContain('database gone')
    expect(readData()).toBe('value')
    expect(readLoading()).toBe('false')
  })

  it('unsubscribes when the component goes away', () => {
    const source = createSource('value')
    const view = render(<Probe source={source.subscribable} />)

    expect(source.observerCount).toBe(1)

    view.unmount()

    expect(source.observerCount).toBe(0)
    expect(source.unsubscribeCount).toBe(1)
  })

  it('ignores a value that arrives after unmount', () => {
    const source = createSource('value')
    const view = render(<Probe source={source.subscribable} />)

    view.unmount()

    // Emitting into a torn-down subscriber must not warn or throw.
    expect(() => source.emit('too late')).not.toThrow()
  })

  it('resubscribes when its dependencies change, and only then', () => {
    const source = createSource('value')
    const view = render(<Probe source={source.subscribable} token={1} />)

    view.rerender(<Probe source={source.subscribable} token={1} />)
    expect(source.unsubscribeCount).toBe(0)

    view.rerender(<Probe source={source.subscribable} token={2} />)
    expect(source.unsubscribeCount).toBe(1)
    expect(source.observerCount).toBe(1)
  })
})
