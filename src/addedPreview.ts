// The pieces a draft adds, as the player previews them (`Anime25DEditPreview.added`): each kept
// picture's pixels fetched once (decoded by the shell, so exactly the pixels a save puts on the
// canvas), and each piece one object for as long as it is unchanged, so the stage keeps its layers
// while nothing about them changes.

import type { Anime25DEditAddition } from '@myriad-you/figure-player/workbench'
import type { Added } from './edits'
import type { StudioHost } from './host'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pixelsIn, shaped, shapeOf } from './shape'
import { wantOf } from './useFinish'

type Pixels = Anime25DEditAddition['image']

/**
 * The additions to preview for `added`; a piece whose picture is not here yet is left out until it
 * is, and one that cannot be read is told once. One that asks for another shape is
 * shown in it at once.
 */
export function useAddedPreview(host: StudioHost, added: readonly Added[] | undefined, onError: (error: unknown) => void): Anime25DEditAddition[] {
  const [decoded, setDecoded] = useState<ReadonlyMap<string, Pixels>>(new Map())
  const reading = useRef(new Set<string>())
  /** The pictures drawn to be shown until they are kept, by piece. */
  const drawn = useRef(new Map<string, { of: string, image: Pixels }>())
  const made = useRef(new Map<string, Anime25DEditAddition>())
  const latest = useRef(onError)
  latest.current = onError

  useEffect(() => {
    // What it was drawn from too: to be turned at once when it is put on another part of an arm.
    const wanted = new Set((added ?? []).flatMap(piece => [piece.image, shapeOf(piece).image]))
    // Pictures no piece shows any more are let go (one can be large).
    setDecoded(old => ([...old.keys()].every(hash => wanted.has(hash)) ? old : new Map([...old].filter(([hash]) => wanted.has(hash)))))
    for (const hash of [...reading.current]) if (!wanted.has(hash)) reading.current.delete(hash)
    for (const hash of wanted) {
      if (reading.current.has(hash)) continue
      reading.current.add(hash)
      host.imagePixels(hash).then(
        pixels => { if (reading.current.has(hash)) setDecoded(old => new Map(old).set(hash, pixels)) },
        error => latest.current(error),
      )
    }
  }, [host, added])

  return useMemo(() => {
    const kept = new Map<string, Anime25DEditAddition>()
    const additions: Anime25DEditAddition[] = []
    /** `piece` as it will be once it is drawn, when it asks for that. */
    const turned = (piece: Added): { piece: Added, image: Pixels } | null => {
      const of = wantOf(piece)
      const shape = piece.asks?.shape
      const source = shape && decoded.get(shape.image)
      if (!source || !of) return null
      const before = drawn.current.get(piece.target)
      const image = before?.of === of ? before.image : pixelsIn(source, shape)
      drawn.current.set(piece.target, { of, image })
      const { width, height } = image
      return { piece: shaped(piece, { shape: { ...shape, width: source.width, height: source.height }, image: { hash: of, width, height }, middle: [width / 2, height / 2] }), image }
    }
    for (const target of [...drawn.current.keys()]) if (!added?.some(piece => piece.target === target && piece.asks)) drawn.current.delete(target)
    for (const as of added ?? []) {
      const live = turned(as)
      const piece = live?.piece ?? as
      const image = live?.image ?? decoded.get(piece.image)
      if (!image) {
        // Its picture was drawn again (./shape.ts): as it was, until the new one is read.
        const before = [...made.current].find(([, addition]) => addition.name === piece.target)
        if (before) {
          kept.set(...before)
          additions.push(before[1])
        }
        continue
      }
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
