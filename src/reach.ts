// Where a gesture holds her hand: moved from where it was drawn, by how much. Kept as a move and not
// a place, so it still stands once the gesture is drawn anew. In arm lengths, as the player's arm aims
// are: `out` away from her body, `up` up the picture.

import type { Anime25DArmAim, Anime25DArmSide, Anime25DStage } from '@myriad-you/figure-player'
import type { Anime25DArmBones } from '@myriad-you/figure-player/workbench'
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
  /** The arm's length, canvas pixels. */
  arm: number
  /** Which way of `swivel` opens the arm: its elbow away from her body, or up. */
  opens: 1 | -1
  /** How far back from where it was drawn the hand may go, arm lengths. */
  back: number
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
    return [{
      key: reachKey(held.gesture, side),
      side,
      gesture: held.gesture,
      arm: model.upper + model.fore,
      ...bends(model, side),
    }]
  })
}

type Bends = Pick<Hand, 'opens' | 'back'>

/** How much of the way from where it was drawn back to her shoulder a hand may go: at the shoulder, an elbow turns the other way. */
const BACK = 0.75

/** How an arm raised as drawn may be bent. */
function bends({ upper, fore, rest, raised }: Model, side: Anime25DArmSide): Bends {
  // The bones as the player has them (its `Arm3DMotion`): from the resting shoulder, the elbow as deep as the upper arm needs.
  const [x, y] = [raised.elbow[0] - rest.shoulder[0], raised.elbow[1] - rest.shoulder[1]]
  const z = Math.sqrt(Math.max(0, upper ** 2 - x ** 2 - y ** 2)) * (raised.elbow[2] < raised.shoulder[2] ? -1 : 1)
  const [dx, dy, dz] = [0, 1, 2].map(at => raised.wrist[at] - raised.elbow[at])
  const along = fore / Math.max(1e-6, Math.hypot(dx, dy, dz))
  const hand = [x + dx * along, y + dy * along, z + dz * along]
  // Turning the elbow takes it along (hand × elbow), as seen: across the picture, and down it.
  const [across, down] = [hand[1] * z - hand[2] * y, hand[2] * x - hand[0] * z]
  return {
    opens: across * outward(side) - down < 0 ? -1 : 1,
    back: Math.min(MOST.forward, Math.max(0, BACK * hand[2] / (upper + fore))),
  }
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

/** What is asked of the stage: where a raised arm is, and where it would be. */
export type Posing = Pick<Anime25DStage<never>, 'raisedArmVariants' | 'armGestureAim' | 'armBonesOnCanvas'>

/** The aim `own` moved on by `by`. */
export function aimMoved(own: Anime25DArmAim, by: Required<Reach>): Anime25DArmAim {
  return { ...own, out: own.out + by.out, up: own.up + by.up, forward: own.forward + by.forward, swivel: (own.swivel ?? 0) + by.swivel }
}

/** The bones of `hand` once moved by `reach`, on a stage whose package itself holds it at `holds`; null while there are none. */
export function posedAt(arms: Posing, { side, gesture }: Hand, holds: Reach | undefined, reach: Reach): Anime25DArmBones | null {
  const own = arms.armGestureAim(side, gesture)
  return own && arms.armBonesOnCanvas(side, aimMoved(own, between(holds, reach) ?? NO_REACH))
}

/** The middle of a palm: between the hand's root and the middle finger's knuckle (docs/format.md §5.3.6). */
export function palmOf({ hand }: Pick<Anime25DArmBones, 'hand'>): Point {
  return [(hand[0][0] + hand[9][0]) / 2, (hand[0][1] + hand[9][1]) / 2]
}

/** The move that brings the palm of `hand`, moved by `was`, to `point`, or as near as it may go; `bonesAt`: where a move has it. */
export function reachTo(hand: Pick<Hand, 'side' | 'arm'>, point: Point, was: Reach | undefined, bonesAt: (reach: Reach) => Pick<Anime25DArmBones, 'hand'> | null): Reach {
  /** How far off `point` it is once moved by `move`, arm lengths. */
  const off = (move: Pick<Reach, 'out' | 'up'>): Point => {
    const bones = bonesAt({ ...was, ...move })
    if (!bones) return [Infinity, Infinity]
    const [x, y] = palmOf(bones)
    return [(point[0] - x) * outward(hand.side) / hand.arm, (y - point[1]) / hand.arm]
  }
  const drawn = { out: 0, up: 0 }
  // To a thousandth: finer than a pixel of a bust's arm.
  if (Math.hypot(...off(drawn)) < 0.001) return { ...was, ...drawn }
  let best = { out: was?.out ?? 0, up: was?.up ?? 0 }
  let missed = Math.hypot(...off(best))
  // The hand turns with its forearm, so it is not there at once; one its arm cannot bring there stays at the nearest.
  for (let move = best, step = 0; step < 8 && missed >= 0.001 && missed < Infinity; step += 1) {
    const [across, above] = off(move)
    const [out, up] = [move.out + across, move.up + above]
    const share = FARTHEST / Math.max(FARTHEST, Math.hypot(out, up))
    // Toward where it was drawn, so never past the farthest.
    const trim = (value: number) => Math.trunc(value * share * 1000) / 1000 || 0
    move = { out: trim(out), up: trim(up) }
    const miss = Math.hypot(...off(move))
    if (miss < missed) [best, missed] = [move, miss]
  }
  // On her face it goes with her head, less the farther off it is held, so with her head turned that way may lead past the point.
  return { ...was, ...(missed >= 0.002 && missed < Infinity ? nearest(move => Math.hypot(...off(move)), best) : best) }
}

/** The move of all a hand may have that misses least by `miss`; `known` where none is clearly nearer. */
function nearest(miss: (move: Pick<Reach, 'out' | 'up'>) => number, known: Pick<Reach, 'out' | 'up'>): Pick<Reach, 'out' | 'up'> {
  const placed = (out: number, up: number) => {
    const share = FARTHEST / Math.max(FARTHEST, Math.hypot(out, up))
    const trim = (value: number) => Math.trunc(value * share * 1000) / 1000 || 0
    const move = { out: trim(out), up: trim(up) }
    return { move, miss: miss(move) }
  }
  const spots = Array.from({ length: 121 }, (_, at) => [(at % 11 - 5) * FARTHEST / 5, (Math.floor(at / 11) - 5) * FARTHEST / 5])
  const starts = spots.filter(spot => Math.hypot(...spot) <= FARTHEST).map(([out, up]) => placed(out, up)).sort((one, other) => one.miss - other.miss)
  let best = { move: known, miss: miss(known) }
  for (let there of starts.slice(0, 4)) {
    for (let step = FARTHEST / 10; step > 0.0005;) {
      const { out, up } = there.move
      const next = Array.from({ length: 8 }, (_, at) => placed(out + step * Math.cos(at * Math.PI / 4), up + step * Math.sin(at * Math.PI / 4)))
        .reduce((one, other) => (other.miss < one.miss ? other : one))
      if (next.miss < there.miss) there = next
      else step /= 2
    }
    if (there.miss < best.miss - 0.002) best = there
  }
  return best.move
}

/** The move, from `was`, whose elbow is nearest `point`: only its turn is another. */
export function elbowTo(point: Point, was: Reach | undefined, bonesAt: (reach: Reach) => Pick<Anime25DArmBones, 'elbow'> | null): Reach {
  const from = { ...was, out: was?.out ?? 0, up: was?.up ?? 0 }
  const miss = (swivel: number) => {
    const bones = bonesAt({ ...from, swivel })
    return bones ? Math.hypot(bones.elbow[0] - point[0], bones.elbow[1] - point[1]) : Infinity
  }
  let best = { swivel: from.swivel ?? 0, miss: miss(from.swivel ?? 0) }
  // The whole of its turn, then ever finer about the best.
  for (let step = MOST.swivel / 4, middle = 0, wide = 4; step > 0.002; step /= 4, wide = 3) {
    for (let at = -wide; at <= wide; at += 1) {
      const swivel = Math.min(MOST.swivel, Math.max(-MOST.swivel, middle + at * step))
      const missed = miss(swivel)
      if (missed < best.miss) best = { swivel, miss: missed }
    }
    middle = best.swivel
  }
  return { ...from, swivel: Math.round(best.swivel * 1000) / 1000 || 0 }
}

/** What of the move of `hand`, moved by `reach`, its `grip` dragged so far (canvas pixels) makes another; null while there are no bones. Told from how the arm is held, not from where it is drawn: one that waves or is on its way up is elsewhere. */
export function draggedBy(arms: Posing, hand: Hand, holds: Reach | undefined, reach: Reach | undefined, grip: 'hand' | 'elbow', [x, y]: Point): Partial<Reach> | null {
  const bonesAt = (move: Reach) => posedAt(arms, hand, holds, move)
  const held = bonesAt(reach ?? NO_REACH)
  if (!held) return null
  const from = grip === 'hand' ? palmOf(held) : held.elbow
  const to: Point = [from[0] + x, from[1] + y]
  if (grip === 'elbow') return { swivel: elbowTo(to, reach, bonesAt).swivel }
  const { out, up } = reachTo(hand, to, reach, bonesAt)
  return { out, up }
}

/** How a raised arm is bent, each −100…100, 0 as it was drawn: the elbow away from her body or up, the hand toward the viewer. */
export interface Bend {
  elbow: number
  forward: number
}

export function bendOf({ opens, back }: Bends, reach: Reach | undefined): Bend {
  const { swivel = 0, forward = 0 } = reach ?? {}
  // A record made elsewhere may have it farther back than it goes here.
  const share = (value: number, most: number) => (value === 0 ? 0 : Math.max(-100, Math.min(100, Math.round(100 * value / most))) || 0)
  return { elbow: share(swivel * opens, MOST.swivel), forward: share(forward, forward < 0 ? back : MOST.forward) }
}

/** What of a move `bend` is. */
export function bentBy({ opens, back }: Bends, { elbow, forward }: Partial<Bend>): Partial<Reach> {
  const part = (share: number, most: number) => Math.round(share * most * 1000) / 100000 || 0
  return {
    ...(elbow === undefined ? {} : { swivel: part(elbow * opens, MOST.swivel) }),
    ...(forward === undefined ? {} : { forward: part(forward, forward < 0 ? back : MOST.forward) }),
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
