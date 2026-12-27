// What becomes of a picture drawn by code or in a file, without drawing any of it (./figurePaint.ts does).

import type { Redrawn } from '../edits.ts'
import type { Frame, Painted } from './paintCode.ts'

type Size = readonly [number, number] | readonly number[]
/** Another picture on the same canvas, and where its left top corner is there. */
export interface Lying { image: string, left: number, top: number }

/**
 * Whether a picture of `size` is one of `needs`, larger or smaller: each side is that many times the other but for a
 * pixel, which is what a program that sizes it rounds away. Of a few pixels one is much, and 3 by 3 is not 100 by 130.
 */
export function sameShape([wide, high]: Size, [needsWide, needsHigh]: Size): boolean {
  if (!(wide > 0 && high > 0)) return false
  const least = Math.max((wide - 1) / needsWide, (high - 1) / needsHigh)
  const most = Math.min((wide + 1) / needsWide, (high + 1) / needsHigh)
  return least <= most && Math.abs(wide * needsHigh / (high * needsWide) - 1) <= 0.125
}

/**
 * The canvas a piece that was added is drawn anew on, and where in it the picture it has (`own`: its size) lies.
 * `before`: the canvas that was drawn on, of which only what is drawn was kept. One of another size (`size`) lies about the same middle.
 */
export function frameFor([wide, high]: Size, before: Frame | null | undefined, size: Size | undefined): Frame {
  const was = before ?? { width: wide, height: high, left: 0, top: 0 }
  if (!size) return was
  return { width: size[0], height: size[1], left: was.left + Math.round((size[0] - was.width) / 2), top: was.top + Math.round((size[1] - was.height) / 2) }
}

/** What a piece that was added was before any code drew over it, in `frame`, where its picture `image` lies now; `painted`: how that was drawn, when code did. */
export function originIn(image: string, frame: Frame, painted: Painted | undefined): Lying {
  const { from, frame: was } = painted ?? {}
  return from ? { ...from, left: from.left + frame.left - (was?.left ?? 0), top: from.top + frame.top - (was?.top ?? 0) } : { image, left: frame.left, top: frame.top }
}

/**
 * What becomes of a layer code was given. `was`: the picture it is drawn over with in the draft; `fresh`: whether that
 * shows, and the code was given it, or was made before something was split off or taken off, and waits for that to be
 * undone; `byCode`: whether code alone drew it, and is there to do it again; `same`: whether the code left what it was given as it was.
 */
export function becomes(was: Redrawn | undefined, fresh: boolean, byCode: boolean, same: boolean): 'as it was' | 'drawn' | 'lost' {
  if (same) return 'as it was'
  return was && !fresh && !byCode ? 'lost' : 'drawn'
}

/** What a layer is drawn over with once a file is put back for it; `put`: what was taken in, its image null when it is what the package has. The rest is as in `becomes`. */
export function putBack(was: Redrawn | undefined, fresh: boolean, byCode: boolean, { of, image }: { of: string, image: string | null }): Redrawn | undefined | 'lost' {
  if (image === null) return fresh ? undefined : was
  return image !== was?.image && becomes(was, fresh, byCode, false) === 'lost' ? 'lost' : { of, image }
}
