// What an image service drew, kept on this computer by the figure and the layer it is of: each was paid for,
// whether it was still waited for when it came, and whether it was put on her.

import type { Change, Recolor, Redrawn } from './edits'
import { isShift, withLayer } from './edits.ts'
import { forgetPortraits } from './portraits.ts'

export interface Painting {
  layer: string
  /** The layer's picture it is of, by its fingerprint: on another it does not fit. */
  of: string
  image: string
  words: string
  /** The colour its piece had is in it. With that the piece's layers are `redrawn`, which were `from` before. */
  baked?: { recolor: Recolor, from: Record<string, Redrawn>, redrawn: Record<string, Redrawn> }
}

export const PAINTED = 'studio-painted:'
/** So many of a figure are kept, and so many of one layer. */
const [KEPT, OF_ONE] = [200, 40]
/** Those that could not be written down, for as long as the window is open. */
const unwritten = new Map<string, Painting[]>()

const isPainting = (value: unknown): value is Painting => {
  const { layer, of, image, words } = (value ?? {}) as Painting
  return [layer, of, image, words].every(each => typeof each === 'string')
}

/** All of figure `key`, the latest first. */
export function paintingsOf(key: string): Painting[] {
  if (unwritten.has(key)) return unwritten.get(key)!
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(PAINTED + key) ?? '[]')
    return Array.isArray(kept) ? kept.filter(isPainting) : []
  } catch {
    return []
  }
}

export function keepPainting(key: string, made: Painting): void {
  const others = paintingsOf(key).filter(each => !(each.layer === made.layer && each.of === made.of && each.image === made.image))
  let same = 1
  const all = [made, ...others.filter(({ layer }) => layer !== made.layer || (same += 1) <= OF_ONE)].slice(0, KEPT)
  // Portraits are drawn again; these are not.
  for (const room of [() => {}, forgetPortraits]) {
    try {
      room()
      localStorage.setItem(PAINTED + key, JSON.stringify(all))
      unwritten.delete(key)
      return
    } catch {
      unwritten.set(key, all)
    }
  }
}

export function forgetPaintings(key: string): void {
  unwritten.delete(key)
  localStorage.removeItem(PAINTED + key)
}

/** Whether its piece has the colour still that is in it, and the other layers it had then. */
function asThen(was: Change | undefined, { layer, baked }: Painting): boolean {
  if (!baked || !isShift(was?.recolor)) return false
  const now = was.recolor
  const names = new Set([...Object.keys(was.redrawn ?? {}), ...Object.keys(baked.from)])
  return JSON.stringify(now) === JSON.stringify(baked.recolor)
    && [...names].every(name => name === layer || was.redrawn?.[name]?.image === baked.from[name]?.image)
}

/** Its piece, changed as `was` says, with it. The colour in it is not put on it again, unless that or another layer was changed since: then all of that stays. */
export function withPainting(was: Change | undefined, painting: Painting): Change {
  const { layer, of, image, baked } = painting
  return withLayer(asThen(was, painting) ? { ...was, recolor: undefined, redrawn: baked!.redrawn } : was, layer, { of, image })
}

/** Whether a colour would come on top of the one in it. */
export function isTintedTwice(was: Change | undefined, painting: Painting): boolean {
  return painting.baked !== undefined && isShift(was?.recolor) && !asThen(was, painting)
}
