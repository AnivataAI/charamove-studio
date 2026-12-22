// Where a gesture holds her hand: moved from where it was drawn, by how much. Kept as a move and not
// a place, so it still stands once the gesture is drawn anew. In arm lengths, as the player's arm aims
// are: `out` away from her body, `up` up the picture.

import type { Anime25DArmSide } from '@myriad-you/figure-player'
import type { Playback } from './edits'
import type { Held } from './looking'
import type { Point } from './skeleton'

export interface Reach {
  out: number
  up: number
}

/** Moves by gesture and hand, as `wave@l`. */
export type Reaches = Readonly<Record<string, Reach>>

/**
 * How far a hand may be moved, arm lengths: as far as the player still draws the arm well. Past it the
 * elbow shows a sleeve no one drew.
 */
export const FARTHEST = 0.12

/** The gestures whose hand can be moved. Not `chin`: moved at all, the player draws its fingers broken. */
export const MOVABLE = ['wave', 'point', 'chest'] as const

/** A hand held up, to be moved. */
export interface Hand {
  /** What its move is kept by. */
  key: string
  side: Anime25DArmSide
  gesture: string
  /** The middle of the drawn palm, canvas pixels. */
  at: Point
  /** The arm's length, canvas pixels. */
  arm: number
}

export function reachKey(gesture: string, side: Anime25DArmSide): string {
  return `${gesture}@${side.toLowerCase()}`
}

/** Whether `key` names a gesture's hand that can be moved. */
export function isReachKey(key: string): boolean {
  return MOVABLE.some(gesture => key === reachKey(gesture, 'L') || key === reachKey(gesture, 'R'))
}

export function isReach(value: unknown): value is Reach {
  const { out, up } = (value ?? {}) as Partial<Reach>
  return Number.isFinite(out) && Number.isFinite(up) && Math.hypot(out!, up!) <= FARTHEST + 1e-6
}

/** The hands `held` has up that can be moved: those drawn with a model of the arm. */
export function handsOf(playback: Playback, held: Pick<Held, 'gesture' | 'hand'>): Hand[] {
  if (!(MOVABLE as readonly string[]).includes(held.gesture)) return []
  return (['L', 'R'] as const).flatMap(side => {
    if (held.hand !== 'both' && held.hand !== side) return []
    const layer = playback.layers.find(each => each.role === 'arm-variant' && each.side === side && each.armVariant?.gesture === held.gesture)
    const model = layer?.armVariant?.model
    if (!layer || !model || layer.x === undefined || layer.y === undefined) return []
    // The wrist and the middle finger's knuckle (docs/format.md §5.3.6): between them is the palm.
    const [wrist, knuckle] = [model.hand[0], model.hand[9]]
    return [{
      key: reachKey(held.gesture, side),
      side,
      gesture: held.gesture,
      at: [layer.x + (wrist[0] + knuckle[0]) / 2, layer.y + (wrist[1] + knuckle[1]) / 2],
      arm: model.upper + model.fore,
    }]
  })
}

/** Which way `out` goes on the picture. */
const outward = (side: Anime25DArmSide) => (side === 'L' ? -1 : 1)

/** Where `hand` is once moved by `reach`. */
export function placeOf(hand: Hand, reach: Reach | undefined): Point {
  return reach ? [hand.at[0] + reach.out * outward(hand.side) * hand.arm, hand.at[1] - reach.up * hand.arm] : hand.at
}

/** The move that puts `hand` at `point`, or as near as it may go; undefined where it was drawn. */
export function reachTo(hand: Hand, [x, y]: Point): Reach | undefined {
  const out = (x - hand.at[0]) * outward(hand.side) / hand.arm
  const up = (hand.at[1] - y) / hand.arm
  const far = Math.hypot(out, up)
  const share = far > FARTHEST ? FARTHEST / far : 1
  // To a thousandth: finer than a pixel of a bust's arm, and toward where it was drawn, so never past the farthest.
  const trim = (value: number) => Math.trunc(value * share * 1000) / 1000 || 0
  const reach = { out: trim(out), up: trim(up) }
  return reach.out === 0 && reach.up === 0 ? undefined : reach
}

/** `reaches` with the hand of `key` moved by `reach`, or put back; undefined when none is left moved. */
export function withReach(reaches: Reaches | undefined, key: string, reach: Reach | undefined): Reaches | undefined {
  const { [key]: _, ...rest } = reaches ?? {}
  const next = reach ? { ...rest, [key]: reach } : rest
  return Object.keys(next).length > 0 ? next : undefined
}
