// How she gets from one face to the next: as it comes by itself, with a start, slowly, or after a moment's pause, and
// by way of another look if that is wanted. How each goes is as the player's performance contract writes it, and as
// charamove-performance (Apache-2.0) has it: her eyes go first, her brows and mouth with them, her head after, her body
// last. All is a function of how long ago it began, as in ./moves.ts.

import type { FaceShift } from '@myriad-you/figure-player/contract'
import type { LookValues, Move } from './moves.ts'
import { faceShift } from '@myriad-you/figure-player/contract'
import { LIVED_LOOKS, lookAt } from './looks.ts'
import { clamped, restOfLook, smooth } from './moves.ts'

export const SHIFTS = ['ease', 'snap', 'slow', 'pause'] as const
export type Shift = (typeof SHIFTS)[number]
/** What she can pass through on the way: her plain face, or a look, which is never held. */
export const VIAS = ['plain', ...LIVED_LOOKS] as const
export type Via = (typeof VIAS)[number]
/** Those there are to pick. */
export const VIAS_SHOWN = ['plain', 'amazed', 'worried'] as const satisfies readonly Via[]

export interface Way { shift: Shift, via?: Via }

/** How far, 0 to 4, a driver is behind the first to move. */
const turnOf = (name: string): number => (name.startsWith('gaze') ? 0 : /^(?:lid|eye|iris)/.test(name) ? 1 : name.startsWith('head') ? 3 : /^(?:body|arm)/.test(name) ? 4 : 2)
/** What goes both ways goes twice as far. */
const spanOf = (name: string): number => (/^(?:head|body|gaze|brow|lipCurve|mouthC|arm)/.test(name) ? 2 : 1)

/** She neither pauses again on the way nor winds up again. */
const onward = (way: FaceShift): FaceShift => ({ ...way, pauseMs: 0, anticipation: 0 })

/** When the face she goes to begins, seconds after the change does. */
export function turnsAt({ shift, via }: Way): number {
  const { pauseMs, passMs } = faceShift(shift)
  return via ? (pauseMs + passMs) / 1000 : 0
}

/** How long it takes until she is all there, seconds. */
export function shiftSeconds({ shift, via }: Way): number {
  const way = faceShift(shift)
  return turnsAt({ shift, via }) + whole(via ? onward(way) : way)
}
const whole = ({ pauseMs, staggerMs, durationMs }: FaceShift): number => (pauseMs + 4 * staggerMs + 1.7 * durationMs) / 1000

/** How much of its way a driver has gone `at` seconds after it was asked to go `by` so much: a spring, past its end and back where it has weight, and all there when the change is over. */
function gone(way: FaceShift, name: string, by: number, at: number): number {
  const turn = turnOf(name)
  const since = at - (way.pauseMs + turn * way.staggerMs) / 1000
  if (since <= 0) return 0
  // Her head, body and aim have weight; lids, brows and mouth only open and shut.
  const heavy = turn === 0 || turn >= 3
  const rate = 6 / (way.durationMs / 1000 * (0.6 + 0.8 * Math.min(1, Math.abs(by) / spanOf(name))))
  const [damping, back] = heavy ? [way.damping, way.anticipation] : [1, 0]
  const left = Math.exp(-damping * rate * since) * (damping >= 0.999
    ? 1 + (1 + back) * rate * since
    : Math.cos(rate * Math.sqrt(1 - damping ** 2) * since) + (back + damping) / Math.sqrt(1 - damping ** 2) * Math.sin(rate * Math.sqrt(1 - damping ** 2) * since))
  return 1 - left * (1 - smooth((at / whole(way) - 0.75) / 0.25))
}

/** What she passes through. */
const passing = (via: Via): LookValues => (via === 'plain' ? {} : lookAt(via)!)

/** What she is set to `at` seconds after she began to go from `from` to `to`; what either does not say is at rest there, as `restOf` has it. */
export function shifting(from: LookValues, to: LookValues, { shift, via }: Way, at: number, amount = 1, restOf: (name: string) => number = restOfLook): LookValues {
  const way = faceShift(shift)
  const by = via && passing(via)
  const set: LookValues = {}
  for (const name of new Set([...Object.keys(from), ...Object.keys(by ?? {}), ...Object.keys(to)]) as Set<keyof LookValues>) {
    const rest = restOf(name)
    const [a, b] = [from[name] ?? rest, to[name] ?? rest]
    if (!by) {
      set[name] = a + (b - a) * gone(way, name, b - a, at)
      continue
    }
    const middle = rest + ((by[name] ?? restOfLook(name)) - restOfLook(name)) * amount
    const now = a + (middle - a) * gone(way, name, middle - a, at)
    set[name] = now + (b - now) * gone(onward(way), name, b - middle, at - turnsAt({ shift, via }))
  }
  return set
}

/** How much of the face she goes to there is: its brows' and its mouth's share. For what is not set by a value. */
export function shiftShare({ shift, via }: Way, at: number): number {
  const way = faceShift(shift)
  return clamped(gone(via ? onward(way) : way, '', 1, at - turnsAt({ shift, via })))
}

/** What she does as she changes, beside changing: she starts a little. */
export function startOf({ shift }: Way): Move | null {
  const { move } = faceShift(shift)
  return move?.kind === 'startle' ? { kind: 'startle', amount: move.amount, count: 1, tempo: move.tempo } : null
}
