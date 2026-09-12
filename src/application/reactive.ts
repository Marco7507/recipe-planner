import type { Observer, Subscribable, Subscription } from './ports'

/**
 * The two helpers needed to build read models out of several repositories.
 *
 * Deliberately not RxJS, and deliberately small: there is no completion, no
 * error recovery, no scheduler, because nothing here needs them. Hand-rolled
 * reactive code is where subtle bugs live, so the surface stays at what the
 * services actually call — and every emission rule below is tested.
 */

export function mapSubscribable<T, R>(
  source: Subscribable<T>,
  project: (value: T) => R,
): Subscribable<R> {
  return {
    subscribe(observer: Observer<R>): Subscription {
      return source.subscribe({
        next: (value) => {
          try {
            observer.next(project(value))
          } catch (cause) {
            observer.error?.(cause)
          }
        },
        error: (cause) => observer.error?.(cause),
      })
    },
  }
}

type Values<Sources extends readonly Subscribable<unknown>[]> = {
  [Index in keyof Sources]: Sources[Index] extends Subscribable<infer Value> ? Value : never
}

/**
 * Emits an array of the latest value of every source, once they have all
 * emitted at least once, then on every subsequent change. The waiting matters:
 * a read model must never be handed a half-built tuple.
 */
export function combineLatest<Sources extends readonly Subscribable<unknown>[]>(
  sources: readonly [...Sources],
): Subscribable<Values<Sources>> {
  return {
    subscribe(observer: Observer<Values<Sources>>): Subscription {
      const latest = new Array<unknown>(sources.length)
      const seen = new Array<boolean>(sources.length).fill(false)
      let pending = sources.length
      let closed = false

      // No source means nothing to wait for: emit the empty tuple at once
      // rather than never emitting at all.
      if (sources.length === 0) {
        observer.next([] as unknown as Values<Sources>)
      }

      const subscriptions = sources.map((source, index) =>
        source.subscribe({
          next: (value) => {
            if (closed) {
              return
            }

            latest[index] = value
            if (!seen[index]) {
              seen[index] = true
              pending -= 1
            }
            if (pending === 0) {
              observer.next([...latest] as Values<Sources>)
            }
          },
          error: (cause) => {
            if (closed) {
              return
            }

            observer.error?.(cause)
          },
        }),
      )

      return {
        unsubscribe: () => {
          closed = true
          for (const subscription of subscriptions) subscription.unsubscribe()
        },
      }
    },
  }
}
