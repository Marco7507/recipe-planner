/**
 * Resizes a picked photo before it is stored. Deliberately not a port (§2.3):
 * it is a browser-only concern with nothing to swap. The container hands it to
 * the UI, which may not import infrastructure directly (§2.1).
 */

export interface CompressImageOptions {
  readonly maxWidth?: number
  readonly quality?: number
  readonly type?: string
}

const DEFAULTS = { maxWidth: 1200, quality: 0.8, type: 'image/webp' } as const

function targetSize(width: number, height: number, maxWidth: number) {
  if (width <= maxWidth) {
    return { width, height }
  }

  return { width: maxWidth, height: Math.round((height * maxWidth) / width) }
}

async function toBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type, quality })
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas produced no image'))),
      type,
      quality,
    )
  })
}

export async function compressImage(
  source: Blob,
  options: CompressImageOptions = {},
): Promise<Blob> {
  const maxWidth = options.maxWidth ?? DEFAULTS.maxWidth
  const quality = options.quality ?? DEFAULTS.quality
  const type = options.type ?? DEFAULTS.type

  const bitmap = await createImageBitmap(source)
  try {
    const size = targetSize(bitmap.width, bitmap.height, maxWidth)
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(size.width, size.height)
        : Object.assign(document.createElement('canvas'), size)

    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('No 2d canvas context available')
    }

    ;(context as CanvasRenderingContext2D).drawImage(bitmap, 0, 0, size.width, size.height)

    const compressed = await toBlob(canvas, type, quality)
    // A format the browser refused to encode comes back as PNG and can be
    // larger than the original; keeping the smaller of the two is free.
    return compressed.size < source.size ? compressed : source
  } finally {
    bitmap.close()
  }
}
