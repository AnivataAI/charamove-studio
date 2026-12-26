// The package a figure is changed on while something is split off her: her base with what the brush moved cut out
// already (`cutRecord`), so that a piece split off is one like the others: seen, coloured, taken off, put in front.

import type { Assigned, Draft } from './edits'
import type { ExportTarget } from './exporting'
import type { StudioHost } from './host'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { cutRecord } from './edits'

/** A package as the page holds it. */
type Loaded = ExportTarget

interface Cut {
  /** The base and the areas it was made of. */
  of: string
  base: string
  ground: Loaded
}

const nameOf = (base: Loaded, assigned: readonly Assigned[]) => JSON.stringify([base.id, assigned.map(({ target, label, from, mask, x, y, mount }) => [target, label, from, mask, x, y, mount])])

/**
 * `base` of figure `key` with what `draft` splits off cut out. While that is made it is the one there was before;
 * `cut` says that it is the one asked for. `settle` waits for it: one that cannot be made is no reason to stop, what is
 * changed of its pieces is in the draft all the same and shows in a trial.
 */
export function useCut(host: StudioHost, load: (host: StudioHost, id: string) => Promise<Loaded>, key: string | undefined, base: Loaded | undefined, draft: Draft): { ground: Loaded | undefined, cut: boolean, settle: (draft: Draft) => Promise<void> } {
  const [made, setMade] = useState<Cut | null>(null)
  const making = useRef<{ of: string, cut: Promise<Cut> } | null>(null)
  const master = base?.manifest.sourceMasterAssetId

  const make = useCallback(({ assigned }: Pick<Draft, 'assigned'>): Promise<Cut> | null => {
    if (!base || key === undefined || !assigned || typeof master !== 'string') return null
    const of = nameOf(base, assigned)
    if (making.current?.of !== of) {
      // One at a time: the next one made takes the place of the last.
      const before = making.current?.cut.catch(() => {})
      const cut = (async () => {
        await before
        // Asked for another meanwhile.
        if (making.current?.of !== of) throw new Error('cut-over')
        return { of, base: base.id, ground: await load(host, await host.layCut(key, cutRecord(assigned, master))) }
      })()
      making.current = { of, cut }
      // Asked for again, one that went wrong is made anew.
      cut.catch(() => { if (making.current?.cut === cut) making.current = null })
    }
    return making.current.cut
  }, [host, load, key, base, master])

  const { assigned } = draft
  const wanted = base && assigned ? nameOf(base, assigned) : null
  const here = made !== null && made.of === wanted

  const take = useCallback((cut: Cut) => {
    if (making.current?.of !== cut.of) return URL.revokeObjectURL(cut.ground.atlasUrl)
    setMade(cut)
  }, [])
  useEffect(() => {
    if (here) return
    make({ assigned })?.then(take, error => { if (String(error) !== 'Error: cut-over') console.error(error) })
  }, [make, take, assigned, here])

  // Its picture goes with it.
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.ground.atlasUrl) }, [made])

  const settle = useCallback(async (draft: Draft) => {
    const cut = await make(draft)?.catch(() => null)
    if (cut) flushSync(() => take(cut))
  }, [make, take])

  return { ground: wanted !== null && made?.base === base?.id ? made?.ground : base, cut: here, settle }
}
