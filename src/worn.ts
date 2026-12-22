// An added piece worn on a hand that is held up. Its step gives where it is as the arm hangs
// (docs/edit-record.md §7), and the player draws it where the arm has it: here one is told from the
// other, so it is taken hold of, moved and put on where it is seen.

import type { Anime25DArmSide, Anime25DStage } from '@myriad-you/figure-player'
import type { Added } from './edits'
import type { Shape } from './shape'
import type { Point } from './skeleton'
import { moved } from './edits.ts'
import { shapeOf } from './shape.ts'

/** What is asked of the stage: where a worn piece is drawn, and which arms are up. */
export type Arms = Pick<Anime25DStage<never>, 'drawnPointOfWorn' | 'hangingPointOfWorn' | 'raisedArmVariants'>

type Placed = Pick<Added, 'mount' | 'x' | 'y' | 'width' | 'height'>

/** How a piece on a raised arm is seen. */
export interface Seen {
  side: Anime25DArmSide
  /** The bone it goes with. */
  bone: number
  /** How far it is turned from hanging (radians, clockwise on the picture). */
  turn: number
  /** Where a point of it, given as the arm hangs, is drawn; and back. */
  drawn: (point: Point) => Point
  hanging: (point: Point) => Point
}

const middleOf = ({ x, y, width, height }: Omit<Placed, 'mount'>): Point => [x + width / 2, y + height / 2]

/** The arm `mount` is on, when it is up and drawn as a modelled one (a flat one carries nothing). */
function raised(arms: Arms, mount: string): Anime25DArmSide | null {
  const side = mount === 'handwear@l' ? 'L' : mount === 'handwear@r' ? 'R' : null
  return side && arms.raisedArmVariants()[side] !== null ? side : null
}

/** How `piece` is seen on the arm it is worn on; null when it is drawn where its step says. */
export function seenOn(arms: Arms, piece: Placed): Seen | null {
  const side = raised(arms, piece.mount)
  if (!side) return null
  const [x, y] = middleOf(piece)
  const at = arms.drawnPointOfWorn(side, x, y)
  if (!at) return null
  // Turned and drawn long or short with its bone: told by where a step along each side of it goes.
  const far = 100
  const right = arms.drawnPointOfWorn(side, x + far, y, at.bone)
  const down = arms.drawnPointOfWorn(side, x, y + far, at.bone)
  if (!right || !down) return null
  const [a, b, c, d] = [(right.x - at.x) / far, (right.y - at.y) / far, (down.x - at.x) / far, (down.y - at.y) / far]
  const whole = a * d - b * c
  return {
    side,
    bone: at.bone,
    turn: at.turn,
    drawn: ([px, py]) => [at.x + a * (px - x) + c * (py - y), at.y + b * (px - x) + d * (py - y)],
    hanging: ([px, py]) => [x + (d * (px - at.x) - c * (py - at.y)) / whole, y + (a * (py - at.y) - b * (px - at.x)) / whole],
  }
}

/** Where `piece` is to be, its corner as the arm hangs, for its middle to be drawn at `middle`; `bone`: the one it went with so far. Null when the arm is not up any more. */
export function placeSeen(arms: Arms, piece: Placed, middle: Point, bone?: number): { x: number, y: number, bone: number } | null {
  const side = raised(arms, piece.mount)
  const at = side && arms.hangingPointOfWorn(side, ...middle, bone)
  return at ? { x: Math.round(at.x - piece.width / 2), y: Math.round(at.y - piece.height / 2), bone: at.bone } : null
}

/** Where the middle of `piece` is seen. */
export function middleSeen(piece: Placed, seen: Seen | null): Point {
  const middle = middleOf(piece)
  return seen ? seen.drawn(middle) : middle
}

/** What a move of (`dx`, `dy`) on the picture is for `piece` as its arm hangs. */
export function shiftSeen(arms: Arms, piece: Placed, dx: number, dy: number): [number, number] {
  const seen = seenOn(arms, piece)
  if (!seen) return [dx, dy]
  const from = seen.hanging([0, 0])
  const to = seen.hanging([dx, dy])
  return [Math.round(to[0] - from[0]), Math.round(to[1] - from[1])]
}

/** Degrees, −180 to 180, whole. */
const degrees = (turn: number) => {
  const whole = Math.round(turn) % 360
  return whole > 180 ? whole - 360 : whole < -180 ? whole + 360 : whole || 0
}

/**
 * `next`, which is `was` worn on something else, kept where it is seen and as it is seen when either is on a raised
 * arm: moved, and the shape to draw it in when it is to be turned. `asked`: a shape asked for and not drawn yet.
 */
export function wornAs(arms: Arms, was: Added, next: Added, asked?: Shape): { piece: Added, shape?: Shape } {
  if (was.mount === next.mount) return { piece: next }
  const before = seenOn(arms, was)
  const there = placeSeen(arms, next, middleSeen(was, before))
  if (!before && !there) return { piece: next }
  const [fromX, fromY] = middleOf(was)
  let piece = there ? moved(next, there.x - next.x, there.y - next.y) : next
  const after = seenOn(arms, piece)
  // Its picture's middle is what it is turned about.
  const { middle } = shapeOf(was)
  const pivot: Point = [was.x + middle[0], was.y + middle[1]]
  const wanted = before ? before.drawn(pivot) : pivot
  const now = after ? after.hanging(wanted) : wanted
  const offset: Point = [pivot[0] - fromX, pivot[1] - fromY]
  const [x, y] = middleOf(piece)
  piece = moved(piece, now[0] - offset[0] - x, now[1] - offset[1] - y)
  const shape = asked ?? shapeOf(was)
  const turn = degrees(shape.turn + ((before?.turn ?? 0) - (after?.turn ?? 0)) * 180 / Math.PI)
  return turn === degrees(shape.turn) ? { piece } : { piece, shape: { ...shape, turn } }
}
