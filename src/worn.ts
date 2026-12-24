// An added piece worn on a hand that is held up. Its step gives where it is as the arm hangs
// (docs/edit-record.md §7), and the player draws it where the arm has it: here one is told from the
// other, so it is taken hold of, moved and put on where it is seen.

import type { Anime25DArmSide, Anime25DStage } from '@myriad-you/figure-player'
import type { Added, Playback } from './edits'
import type { Held } from './looking'
import type { Drawn, Shape } from './shape'
import type { Point } from './skeleton'
import { moved } from './edits.ts'
import { shaped, shapeOf } from './shape.ts'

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

/** How far (degrees) an arm held still may turn a piece before it is turned back. */
export const STEADY = 3

const middleOf = ({ x, y, width, height }: Omit<Placed, 'mount'>): Point => [x + width / 2, y + height / 2]

/** The arm `mount` is on. */
const sideOf = (mount: string): Anime25DArmSide | null => (mount === 'handwear@l' ? 'L' : mount === 'handwear@r' ? 'R' : null)

/** The arm `mount` is on, when it is up. */
function raised(arms: Arms, mount: string): Anime25DArmSide | null {
  const side = sideOf(mount)
  return side && arms.raisedArmVariants()[side] !== null ? side : null
}

/** How `piece` is seen on the arm it is worn on (on `bone` of it, else the one it is by); null when it is drawn where its step says. */
export function seenOn(arms: Arms, piece: Placed, bone?: number): Seen | null {
  const side = raised(arms, piece.mount)
  if (!side) return null
  const [x, y] = middleOf(piece)
  const at = arms.drawnPointOfWorn(side, x, y, bone)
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

/** Whether `piece` is worn on an arm the figure shows no more: a gesture drawn flat is up in its place, and what the arm wears went with it (docs/format.md §5.3.7). */
export function gone(arms: Arms, piece: Placed): boolean {
  const side = raised(arms, piece.mount)
  return side !== null && arms.drawnPointOfWorn(side, ...middleOf(piece)) === null
}

/**
 * Why `piece`, worn on a hand, is not to be seen with the arms as `held` has them: `flat`, the gesture up on that side
 * has no model of the arm; `below`, the hand hangs out of the picture (`height`); `away`, so too, and no gesture there is
 * would show it. Null when it is to be seen.
 */
export function outOfSight(playback: Playback, held: Pick<Held, 'gesture' | 'hand'>, piece: Placed, height: number): 'flat' | 'below' | 'away' | null {
  const side = sideOf(piece.mount)
  if (!side) return null
  const gestures = playback.layers.filter(each => each.role === 'arm-variant' && each.side === side)
  const up = held.gesture !== 'rest' && (held.hand === 'both' || held.hand === side)
    && gestures.find(({ armVariant }) => armVariant?.gesture === held.gesture)
  if (up) return up.armVariant?.model ? null : 'flat'
  if (middleOf(piece)[1] < height) return null
  return gestures.some(({ armVariant }) => armVariant?.model) ? 'below' : 'away'
}

/** The gesture that shows what is worn as `mount` on a hand, and the hand: the first it was drawn with a model of the arm for. */
export function raisedFor(playback: Playback, mount: string): Pick<Held, 'gesture' | 'hand'> | null {
  const side = sideOf(mount)
  const up = playback.layers.find(each => each.role === 'arm-variant' && each.side === side && each.armVariant?.model)
  return side && up ? { gesture: up.armVariant!.gesture as Held['gesture'], hand: side } : null
}

/** How a piece looks on the picture: where its picture's middle is, and how far it is turned (degrees). */
export interface Look {
  at: Point
  turn: number
  /** Whether a raised arm has it there. */
  up: boolean
}

/** Degrees, −180 to 180, whole. */
function degrees(turn: number): number {
  const whole = Math.round(turn) % 360
  return whole > 180 ? whole - 360 : whole <= -180 ? whole + 360 : whole || 0
}

const inDegrees = (radians: number) => radians * 180 / Math.PI

/** The shape `piece` is in, or is to be drawn in; `asked`: what a control asks for beyond that. */
const wanted = (piece: Added, asked?: Shape) => asked ?? piece.asks?.shape ?? shapeOf(piece)

/** How `piece` looks now, once it is drawn as it asks. */
export function lookOf(arms: Arms | null, piece: Added, asked?: Shape): Look {
  const seen = arms && seenOn(arms, piece, piece.asks?.bone)
  const { middle } = shapeOf(piece)
  const pivot: Point = [piece.x + middle[0], piece.y + middle[1]]
  return { at: seen ? seen.drawn(pivot) : pivot, turn: wanted(piece, asked).turn + (seen ? inDegrees(seen.turn) : 0), up: seen !== null }
}

/** `piece` put where it goes with `bone`: moved by the least that does it, when the rounding or a picture cut unevenly brought its middle (`middle`) over to another. */
function seated(arms: Arms, piece: Added, bone: number, middle = middleOf(piece)): Added {
  const side = raised(arms, piece.mount)
  if (!side) return piece
  const [x, y] = middle
  const goes = (dx: number, dy: number) => arms.drawnPointOfWorn(side, x + dx, y + dy)?.bone === bone
  if (goes(0, 0)) return piece
  for (const far of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32]) {
    for (let k = 0; k < 16; k++) {
      const [dx, dy] = [Math.round(far * Math.cos(k * Math.PI / 8)), Math.round(far * Math.sin(k * Math.PI / 8))]
      if (goes(dx, dy)) return moved(piece, dx, dy)
    }
  }
  return piece
}

/**
 * `piece` put to look as `look` says, whatever it is worn on. On a raised arm it goes with the bone it is by there, so
 * as it is taken from one to another it asks to be turned back by what they are turned; `loose`: the degrees it may be
 * off without that (a held arm still moves a little).
 */
export function putAt(arms: Arms | null, piece: Added, look: Look, asked?: Shape, loose = 0): Added {
  const side = arms && raised(arms, piece.mount)
  const on = side && arms!.hangingPointOfWorn(side, ...look.at)
  const drawn = shapeOf(piece)
  const at = on ?? { x: look.at[0], y: look.at[1] }
  const { asks, ...put } = moved(piece, at.x - drawn.middle[0] - piece.x, at.y - drawn.middle[1] - piece.y)
  const turn = degrees(look.turn - (on ? inDegrees(on.turn) : 0))
  let shape = wanted(piece, asked)
  if (Math.abs(degrees(turn - shape.turn)) > loose) shape = { ...shape, turn }
  // What a control asks for alone is drawn as that has it.
  else if (asked) shape = drawn
  const bone = on ? on.bone : undefined
  if (shape.turn === drawn.turn && shape.scale === drawn.scale && shape.flip === drawn.flip) return bone === undefined ? put : seated(arms!, put, bone)
  // Drawn so, its picture is about the point it is turned about.
  const there = bone === undefined ? put : seated(arms!, put, bone, [put.x + drawn.middle[0], put.y + drawn.middle[1]])
  return { ...there, asks: { shape, bone } }
}

/** `piece` with the picture drawn that it asked for. */
export function finished(arms: Arms | null, piece: Added, drawn: Drawn): Added {
  const { asks, ...rest } = piece
  const done = shaped(rest, drawn)
  return arms && asks?.bone !== undefined ? seated(arms, done, asks.bone) : done
}

/** `next`, which is `was` worn on something else, kept where and as it is seen when either is on a raised arm. */
export function wornAs(arms: Arms | null, was: Added, next: Added, asked?: Shape): Added {
  if (!arms || was.mount === next.mount) return next
  const look = lookOf(arms, was, asked)
  return look.up || seenOn(arms, next) ? putAt(arms, next, look, asked) : next
}
