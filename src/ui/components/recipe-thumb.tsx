import { useEffect, useState } from 'react'
import { useContainer } from '../container-context'
import type { Recipe } from '../../domain/model/recipe'

/**
 * A recipe's picture, or — since the seed ships none (§9) — a gradient derived
 * from its name, so a photo-less book still looks like a book.
 */

/**
 * A hue from the name, kept in the fresh half of the wheel — greens, teals,
 * blues — so photo-less cards sit with the emerald palette instead of
 * scattering oranges and reds across the book.
 */
function hueOf(name: string): number {
  let hash = 0

  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360
  }

  return FRESH_HUES_START + (hash % FRESH_HUES_SPAN)
}

const FRESH_HUES_START = 125
const FRESH_HUES_SPAN = 120

export function RecipeThumb(props: { recipe: Recipe; size?: number; className?: string }) {
  const container = useContainer()
  const photoId = props.recipe.photoId

  // Tagged with the photo it shows, so a stale picture never outlives a change
  // of photo — including to one whose blob is missing.
  const [loaded, setLoaded] = useState<{ photoId: string; url: string } | null>(null)
  const url = photoId !== undefined && loaded?.photoId === photoId ? loaded.url : null

  useEffect(() => {
    if (!photoId) {
      return
    }

    let cancelled = false
    let objectUrl: string | null = null

    container.photos
      .get(photoId)
      .then((blob) => {
        // Cleaned up while reading: creating the URL now would leak it.
        if (cancelled || !blob) {
          return
        }

        objectUrl = URL.createObjectURL(blob)
        setLoaded({ photoId, url: objectUrl })
      })
      .catch(() => {
        // An unreadable photo falls back to the gradient.
      })

    return () => {
      cancelled = true

      if (objectUrl) {
        const revoked = objectUrl
        URL.revokeObjectURL(revoked)
        // Never left pointing at a revoked URL, should this photo come back.
        setLoaded((current) => (current?.url === revoked ? null : current))
      }
    }
  }, [container, photoId])

  const size = props.size
  const style = size === undefined ? undefined : { width: size, height: size }

  if (url) {
    return (
      <img
        src={url}
        alt=""
        style={style}
        className={`shrink-0 rounded-xl object-cover ring-1 ring-black/5 ring-inset ${props.className ?? ''}`}
      />
    )
  }

  // No photo: a gradient derived from the name, with the app's own soft ring so
  // a book of photo-less cards still looks deliberate rather than unfinished.
  return <NameTile name={props.recipe.name} size={size} className={props.className} />
}

/**
 * The photo-less picture on its own, for recipes that have no photo to look
 * for — the chef catalogue ships none (§5.11). With `initial`, the first
 * letter of the name sits on it, so a page of tiles is easier to scan.
 */
export function NameTile(props: {
  name: string
  size?: number | undefined
  className?: string | undefined
  initial?: boolean
}) {
  const hue = hueOf(props.name)
  const size = props.size

  return (
    <div
      aria-hidden
      style={{
        ...(size === undefined ? {} : { width: size, height: size }),
        background: `linear-gradient(140deg, oklch(78% 0.1 ${hue}), oklch(60% 0.12 ${hue + 35}))`,
      }}
      className={`flex shrink-0 items-center justify-center rounded-xl ring-1 ring-black/5 ring-inset ${props.className ?? ''}`}
    >
      {props.initial ? (
        <span className="font-display text-2xl font-semibold text-white/95 [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]">
          {props.name.trim().charAt(0).toUpperCase()}
        </span>
      ) : null}
    </div>
  )
}
