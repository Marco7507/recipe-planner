import { useEffect, useState } from 'react'
import { useContainer } from '../container-context'
import type { Recipe } from '../../domain/model/recipe'

/**
 * A recipe's picture, or — since the seed ships none (§9) — a gradient derived
 * from its name, so a photo-less book still looks like a book.
 */

function hueOf(name: string): number {
  let hash = 0
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360
  }
  return hash
}

export function RecipeThumb(props: { recipe: Recipe; size?: number; className?: string }) {
  const container = useContainer()
  const [url, setUrl] = useState<string | null>(null)
  const photoId = props.recipe.photoId

  useEffect(() => {
    if (!photoId) {
      setUrl(null)
      return
    }
    let objectUrl: string | null = null
    void container.photos.get(photoId).then((blob) => {
      if (!blob) {
        return
      }

      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [container, photoId])

  const hue = hueOf(props.recipe.name)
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
  return (
    <div
      aria-hidden
      style={{
        ...style,
        background: `linear-gradient(140deg, oklch(78% 0.1 ${hue}), oklch(62% 0.13 ${(hue + 45) % 360}))`,
      }}
      className={`shrink-0 rounded-xl ring-1 ring-black/5 ring-inset ${props.className ?? ''}`}
    />
  )
}
