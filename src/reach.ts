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
  /** Toward the viewer. */
  forward?: number
  /** The elbow's turn about the line from shoulder to hand, radians: which way that takes it is another for each gesture (`opens`). */
  swivel?: number
}

/** Where it was drawn. */
export const NO_REACH: Required<Reach> = { out: 0, up: 0, forward: 0, swivel: 0 }

/** Moves by gesture and hand, as `wave@l`. */
export type Reaches = Readonly<Record<string, Reach>>

type Model = NonNullable<NonNullable<Playback['layers'][number]['armVariant']>['model']>

/** How far a hand may be moved, arm lengths, whichever way: as far as a `hold` step moves one along one of them. */
export const FARTHEST = 0.25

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
  /** Which way of `swivel` opens the arm: its elbow away from her body, or up. */
  opens: 1 | -1
}

export function reachKey(gesture: string, side: Anime25DArmSide): string {
  return `${gesture}@${side.toLowerCase()}`
}

/** Whether `key` names a gesture's hand. */
export function isReachKey(key: string): boolean {
  return /^(?:wave|point|chest|chin)@[lr]$/.test(key)
}

/** The most a `hold` step moves a hand by each way (arm lengths), and turns its elbow (radians). */
const MOST = { out: 0.25, up: 0.25, forward: 0.25, swivel: 0.5 }

export function isReach(value: unknown): value is Reach {
  const { out, up, forward = 0, swivel = 0 } = (value ?? {}) as Partial<Reach>
  return Object.entries({ out, up, forward, swivel }).every(([name, by]) => Number.isFinite(by) && Math.abs(by!) <= MOST[name as keyof typeof MOST])
}

/** A `hold` step's fields (docs/edit-record.md), and back. */
export type Hold = { target: string, side: Anime25DArmSide } & Reach

export function holdOf(key: string, { out, up, forward, swivel }: Reach): Hold {
  const [target, side] = key.split('@')
  return { target, side: side === 'l' ? 'L' : 'R', out, up, ...(forward ? { forward } : {}), ...(swivel ? { swivel } : {}) }
}

/** What `hold` is kept by, and its move; null when it is none. */
export function reachOf(hold: Hold): { key: string, reach: Reach } | null {
  const key = reachKey(hold.target, hold.side)
  const { target: _, side: __, ...reach } = holdOf(key, hold)
  return isReachKey(key) && isReach(reach) ? { key, reach } : null
}

/** The hands `held` has up that can be moved: those drawn with a model of the arm. */
export function handsOf(playback: Playback, held: Pick<Held, 'gesture' | 'hand'>): Hand[] {
  if (held.gesture === 'rest') return []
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
      opens: opens(model, side),
    }]
  })
}

/** Which way the elbow of an arm raised as drawn must turn about the line from its shoulder to its hand to open it. */
function opens({ upper, fore, rest, raised }: Model, side: Anime25DArmSide): 1 | -1 {
  // The bones as the player has them: from the resting shoulder, the elbow as deep as the upper arm needs.
  const [x, y] = [raised.elbow[0] - rest.shoulder[0], raised.elbow[1] - rest.shoulder[1]]
  const z = Math.sqrt(Math.max(0, upper ** 2 - x ** 2 - y ** 2)) * (raised.elbow[2] < raised.shoulder[2] ? -1 : 1)
  const [dx, dy, dz] = [0, 1, 2].map(at => raised.wrist[at] - raised.elbow[at])
  const along = fore / Math.max(1e-6, Math.hypot(dx, dy, dz))
  const hand = [x + dx * along, y + dy * along, z + dz * along]
  // Turning it takes the elbow along (hand × elbow), as seen: across the picture, and down it.
  const [across, down] = [hand[1] * z - hand[2] * y, hand[2] * x - hand[0] * z]
  return across * outward(side) - down < 0 ? -1 : 1
}

/** Where `playback` itself holds the hand of `key` (docs/format.md §5.3.5 `held`); undefined as drawn. */
export function heldOff(playback: Playback, key: string): Reach | undefined {
  return playback.layers.find(({ role, side, armVariant }) => role === 'arm-variant' && armVariant?.held && (side === 'L' || side === 'R') && reachKey(armVariant.gesture, side) === key)?.armVariant?.held
}

/** What moves a hand on from `from` to `to`; undefined when they are one place. */
export function between(from: Reach | undefined, to: Reach | undefined): Required<Reach> | undefined {
  const by = (name: keyof Reach) => (to?.[name] ?? 0) - (from?.[name] ?? 0)
  const move = { out: by('out'), up: by('up'), forward: by('forward'), swivel: by('swivel') }
  return Object.values(move).some(value => value !== 0) ? move : undefined
}

/** Which way `out` goes on the picture. */
const outward = (side: Anime25DArmSide) => (side === 'L' ? -1 : 1)

/** Where `hand` is once moved by `reach`. */
export function placeOf(hand: Hand, reach: Reach | undefined): Point {
  return reach ? [hand.at[0] + reach.out * outward(hand.side) * hand.arm, hand.at[1] - reach.up * hand.arm] : hand.at
}

/** The move over the picture that puts `hand` at `point`, or as near as it may go. */
export function reachTo(hand: Hand, [x, y]: Point): Reach {
  const out = (x - hand.at[0]) * outward(hand.side) / hand.arm
  const up = (hand.at[1] - y) / hand.arm
  const far = Math.hypot(out, up)
  const share = far > FARTHEST ? FARTHEST / far : 1
  // To a thousandth: finer than a pixel of a bust's arm, and toward where it was drawn, so never past the farthest.
  const trim = (value: number) => Math.trunc(value * share * 1000) / 1000 || 0
  return { out: trim(out), up: trim(up) }
}

/** How a raised arm is bent, each −100…100, 0 as it was drawn: the elbow away from her body or up, the hand toward the viewer. */
export interface Bend {
  elbow: number
  forward: number
}

export function bendOf({ opens }: Pick<Hand, 'opens'>, reach: Reach | undefined): Bend {
  const share = (value: number, most: number) => Math.round(100 * value / most) || 0
  return { elbow: share((reach?.swivel ?? 0) * opens, MOST.swivel), forward: share(reach?.forward ?? 0, MOST.forward) }
}

/** What of a move `bend` is. */
export function bentBy({ opens }: Pick<Hand, 'opens'>, { elbow, forward }: Partial<Bend>): Partial<Reach> {
  const part = (share: number, most: number) => Math.round(share * most * 100) / 10000 || 0
  return {
    ...(elbow === undefined ? {} : { swivel: part(elbow * opens, MOST.swivel) }),
    ...(forward === undefined ? {} : { forward: part(forward, MOST.forward) }),
  }
}

/** `reaches` with the hand of `key` moved by `reach` (what that does not say stays as it was), or wholly put back; undefined when none is left moved. */
export function withReach(reaches: Reaches | undefined, key: string, reach: Partial<Reach> | undefined): Reaches | undefined {
  const { [key]: was, ...rest } = reaches ?? {}
  const { out, up, forward, swivel } = { ...NO_REACH, ...(reach && was), ...reach }
  const moved = { out, up, ...(forward ? { forward } : {}), ...(swivel ? { swivel } : {}) }
  const next = Object.values(moved).some(by => by !== 0) ? { ...rest, [key]: moved } : rest
  return Object.keys(next).length > 0 ? next : undefined
}
