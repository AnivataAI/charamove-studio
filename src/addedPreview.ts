// The pieces a draft adds, as the player previews them (`Anime25DEditPreview.added`): each kept
// picture decoded once to straight RGBA, and each piece one object for as long as it is unchanged,
// so the stage keeps its layers while nothing about them changes.

import type { Anime25DEditAddition } from '@myriad-you/figure-player/workbench'
import type { Added } from './edits'
import type { StudioHost } from './host'
import { useEffect, useMemo, useRef, useState } from 'react'

type Pixels = Anime25DEditAddition['image']

/** Decodes a PNG to straight (not premultiplied) 8-bit RGBA. */
async function decode(url: string): Promise<Pixels> {
  const blob = await (await fetch(url)).blob()
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height, { colorSpace: 'srgb' })
    return { width: bitmap.width, height: bitmap.height, pixels: data }
  } finally {
    bitmap.close()
  }
}

/** The additions to preview for `added`; a piece whose picture is not decoded yet is left out until it is. */
export function useAddedPreview(host: StudioHost, added: readonly Added[] | undefined): Anime25DEditAddition[] {
  const [decoded, setDecoded] = useState<ReadonlyMap<string, Pixels>>(new Map())
  const asked = useRef(new Set<string>())
  const made = useRef(new Map<string, Anime25DEditAddition>())

  useEffect(() => {
    for (const piece of added ?? []) {
      const hash = piece.image
      if (asked.current.has(hash)) continue
      asked.current.add(hash)
      host.imageUrl(hash)
        .then(async url => {
          try {
            return await decode(url)
          } finally {
            URL.revokeObjectURL(url)
          }
        })
        .then(pixels => setDecoded(old => new Map(old).set(hash, pixels)), () => asked.current.delete(hash))
    }
  }, [host, added])

  return useMemo(() => {
    const kept = new Map<string, Anime25DEditAddition>()
    const additions: Anime25DEditAddition[] = []
    for (const piece of added ?? []) {
      const image = decoded.get(piece.image)
      if (!image) continue
      const key = JSON.stringify([piece.target, piece.image, piece.x, piece.y, piece.mount, piece.place])
      const addition = made.current.get(key) ?? {
        name: piece.target,
        image,
        x: piece.x,
        y: piece.y,
        mount: piece.mount,
        ...piece.place,
      }
      kept.set(key, addition)
      additions.push(addition)
    }
    made.current = kept
    return additions
  }, [added, decoded])
}
