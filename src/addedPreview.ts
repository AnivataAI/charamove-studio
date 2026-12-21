// The pieces a draft adds, as the player previews them (`Anime25DEditPreview.added`): each kept
// picture's pixels fetched once (decoded by the shell, so exactly the pixels a save puts on the
// canvas), and each piece one object for as long as it is unchanged, so the stage keeps its layers
// while nothing about them changes.

import type { Anime25DEditAddition } from '@myriad-you/figure-player/workbench'
import type { Added } from './edits'
import type { StudioHost } from './host'
import { useEffect, useMemo, useRef, useState } from 'react'

type Pixels = Anime25DEditAddition['image']

/**
 * The additions to preview for `added`; a piece whose picture is not here yet is left out until it
 * is, and one that cannot be read is told once.
 */
export function useAddedPreview(host: StudioHost, added: readonly Added[] | undefined, onError: (error: unknown) => void): Anime25DEditAddition[] {
  const [decoded, setDecoded] = useState<ReadonlyMap<string, Pixels>>(new Map())
  const asked = useRef(new Set<string>())
  const made = useRef(new Map<string, Anime25DEditAddition>())
  const latest = useRef(onError)
  latest.current = onError

  useEffect(() => {
    const wanted = new Set((added ?? []).map(piece => piece.image))
    // Pictures no piece shows any more are let go (one can be large).
    setDecoded(old => ([...old.keys()].every(hash => wanted.has(hash)) ? old : new Map([...old].filter(([hash]) => wanted.has(hash)))))
    for (const hash of [...asked.current]) if (!wanted.has(hash)) asked.current.delete(hash)
    for (const hash of wanted) {
      if (asked.current.has(hash)) continue
      asked.current.add(hash)
      host.imagePixels(hash).then(
        pixels => { if (asked.current.has(hash)) setDecoded(old => new Map(old).set(hash, pixels)) },
        error => latest.current(error),
      )
    }
  }, [host, added])

  return useMemo(() => {
    const kept = new Map<string, Anime25DEditAddition>()
    const additions: Anime25DEditAddition[] = []
    for (const piece of added ?? []) {
      const image = decoded.get(piece.image)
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
