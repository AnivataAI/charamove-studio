// The small moves she makes once, there and back: a nod, a shrug, a start. How each goes is as charamove-performance
// (Apache-2.0) has it. All is a function of how long ago it began, so that the preview, a film and its export are the same.

import type { Anime25DDriver } from '@myriad-you/figure-player'
import { HEAD_TILT_RADIANS, headRollForRadians } from '@myriad-you/figure-player/internals'

export type LookValues = { [Name in keyof Anime25DDriver as Anime25DDriver[Name] extends number ? Name : never]?: number }

/** What the contract's controls are set to, or by how much they are moved. */
export type Controls = Record<string, number>
/** The driver each control of the contract is, of those a look or a move has. */
export const DRIVERS: Record<string, keyof LookValues> = {
  headTurn: 'headYaw', headNod: 'headPitch', headTilt: 'headRoll', torsoRise: 'bodyLift', torsoPitch: 'bodyPitch', torsoLean: 'bodyLean',
  gazeHorizontal: 'gazeX', gazeVertical: 'gazeY', eyeOpenLeft: 'lidL', eyeOpenRight: 'lidR', eyeSmile: 'eyeSmile', eyeWide: 'eyeWide',
  browLift: 'browLift', leftArmRaise: 'armRaiseL', rightArmRaise: 'armRaiseR', browTiltLeft: 'browTiltL', browTiltRight: 'browTiltR', mouthSmile: 'lipCurve', mouthOpen: 'jaw', mouthRound: 'mouthRound',
  musicNotes: 'accentNotes', questionMark: 'accentQuestion', sleepZ: 'accentSleep', sparkles: 'accentSparkle', blush: 'accentBlush',
}
/** What is 1, not 0, while nothing asks for it. */
const RESTS: LookValues = { lidL: 1, lidR: 1, irisScale: 1, mouthScale: 1 }
export const restOfLook = (name: string): number => RESTS[name as keyof LookValues] ?? 0

export const clamped = (value: number, least = 0, most = 1) => Math.max(least, Math.min(most, value))
export const smooth = (value: number) => { const x = clamped(value); return x * x * (3 - 2 * x) }

export function driven(controls: Controls): LookValues {
  const values: LookValues = {}
  for (const [control, value] of Object.entries(controls)) {
    const name = DRIVERS[control]
    if (!name) continue
    // The contract's up is up; the driver's is down the picture. A tilt is said as a share of the whole one.
    const mapped = control === 'gazeVertical' ? -value : control === 'headTilt' ? headRollForRadians(value * HEAD_TILT_RADIANS) : value
    values[name] = clamped(mapped, restOfLook(name) === 1 ? 0 : -1, 1)
  }
  return values
}

/** How each there-and-back move goes, seconds at its usual pace. */
const PULSES = {
  nod: { attack: 0.25, hold: 0, release: 0.3, gap: 0.025 },
  shake: { attack: 0.62, hold: 0, release: 0, gap: 0 },
  glance: { attack: 0.15, hold: 0.62, release: 0.38, gap: 0.18 },
  blink: { attack: 0.08, hold: 0.06, release: 0.16, gap: 0.12 },
  wink: { attack: 0.12, hold: 0.34, release: 0.22, gap: 0.18 },
  beat: { attack: 0.12, hold: 0.05, release: 0.35, gap: 0.1 },
  shrug: { attack: 0.25, hold: 0.44, release: 0.5, gap: 0.12 },
  sigh: { attack: 0.62, hold: 1.25, release: 1, gap: 0.25 },
  bounce: { attack: 0.2, hold: 0, release: 0.2, gap: 0.025 },
  startle: { attack: 0.08, hold: 0.3, release: 0.85, gap: 0.18 },
} as const satisfies Record<string, { attack: number, hold: number, release: number, gap: number }>
export type MoveKind = keyof typeof PULSES
/** How long a breath in takes to turn into one out, seconds. */
const TURNS = 0.5
const WAYS: Record<string, readonly [number, number]> = { 'left': [-1, 0], 'right': [1, 0], 'up': [0, 1], 'down': [0, -1], 'up-left': [-0.75, 0.75], 'up-right': [0.75, 0.75], 'down-left': [-0.75, -0.75], 'down-right': [0.75, -0.75] }

/** A move there and back: how far, how often, how fast, 1 as usual. */
export interface Move { kind: MoveKind, amount: number, count: number, tempo: number, direction?: string, side?: 'left' | 'right' | 'both' }

/** How long `move` takes, seconds. */
export function secondsOf({ kind, count, tempo }: Pick<Move, 'kind' | 'count' | 'tempo'>): number {
  const { attack, hold, release, gap } = PULSES[kind]
  return ((attack + hold + release + gap) * count - gap) / tempo
}
/** How far into it a move done once is at its fullest, as a share of how long it takes. */
export const fullestAt = (kind: MoveKind): number => (PULSES[kind].attack + PULSES[kind].hold / 2) / secondsOf({ kind, count: 1, tempo: 1 })

/** What `move` adds, `since` seconds after it began. `turns`: a sigh’s breath in takes a while to turn into the one out; in a look it is at once. */
export function moving(move: Move, since: number, turns = false): Controls {
  const pulse = PULSES[move.kind]
  // One the contract has and this has not does nothing.
  if (!pulse || since < 0) return {}
  const each = (pulse.attack + pulse.hold + pulse.release + pulse.gap) / move.tempo
  const time = Math.floor(since / each)
  if (time >= move.count) return {}
  const at = (since - time * each) * move.tempo
  const goes = at < pulse.attack ? smooth(at / pulse.attack) : at < pulse.attack + pulse.hold ? 1 : pulse.release > 0 ? 1 - smooth((at - pulse.attack - pulse.hold) / pulse.release) : 0
  // One after another, each is a little smaller.
  const far = move.amount * (move.kind === 'nod' || move.kind === 'shake' || move.kind === 'bounce' ? 0.8 ** time : 1)
  const sides = move.side === 'both' ? ['left', 'right'] : [move.side ?? 'right']
  switch (move.kind) {
    case 'nod': return { headNod: -0.5 * far * goes }
    case 'shake': return { headTurn: 0.35 * far * Math.sin(2 * Math.PI * at / pulse.attack) }
    case 'glance': { const [x, y] = WAYS[move.direction ?? 'right']; return { gazeHorizontal: 0.9 * far * x * goes, gazeVertical: 0.9 * far * y * goes } }
    case 'blink': { const shut = -Math.min(1, far * 1.6) * goes; return { eyeOpenLeft: shut, eyeOpenRight: shut } }
    case 'wink': return Object.fromEntries(sides.map(side => [side === 'left' ? 'eyeOpenLeft' : 'eyeOpenRight', -Math.min(1, far * 1.6) * goes]))
    // A hand comes up a little and falls, as one does on a word.
    case 'beat': return Object.fromEntries(sides.map(side => [`${side}ArmRaise`, 0.4 * far * goes]))
    case 'shrug': return { leftArmRaise: 0.35 * far * goes, rightArmRaise: 0.35 * far * goes, torsoRise: 0.5 * far * goes, browLift: 0.6 * far * goes }
    // A breath in, then a long one out: the one passes into the other.
    case 'sigh': { const turned = turns ? smooth((at - pulse.attack) / TURNS) : 1; const [breath, out] = at < pulse.attack ? [goes, 0] : [1 - turned, turned * goes]; return { torsoRise: far * (0.3 * breath - 0.5 * out), headNod: -0.25 * far * out, eyeOpenLeft: -0.35 * far * out, eyeOpenRight: -0.35 * far * out } }
    case 'bounce': return { torsoRise: 0.2 * far * goes, headNod: 0.3 * far * goes }
    case 'startle': return { torsoRise: 0.55 * far * goes, eyeWide: far * goes, browLift: 0.7 * far * goes, headNod: 0.25 * far * goes }
  }
}

/** Those that move more than one part of her: a film has them on the row of her body, and they go along with whatever she does. */
export const ONCE = ['beat', 'shrug', 'sigh', 'bounce', 'startle'] as const satisfies readonly MoveKind[]
export type Once = (typeof ONCE)[number]
export const isOnce = (kind: string | undefined): kind is Once => (ONCE as readonly (string | undefined)[]).includes(kind)

/** All she is seen to do once from the bar under her, each as often as is usual for it. */
export const TRIED: Readonly<Record<Extract<MoveKind, 'nod' | 'shake' | 'glance' | 'wink' | Once>, number>> = { nod: 2, shake: 2, glance: 1, wink: 1, beat: 1, shrug: 1, sigh: 1, bounce: 1, startle: 1 }
export type Tried = keyof typeof TRIED
export const triedMove = (kind: Tried): Move => ({ kind, amount: 1, count: TRIED[kind], tempo: 1 })

/** `values` with what `move` adds to them `since` seconds after it began; null once it is over. */
export function movedBy<T extends LookValues>(values: T, move: Move, since: number): T | null {
  return since >= secondsOf(move) ? null : withAdded(values, addedBy(move, since))
}
/** `values` with `added` to them, as far as each goes. */
export function withAdded<T extends LookValues>(values: T, added: LookValues): T {
  const all: LookValues = { ...values }
  for (const [name, by] of Object.entries(added) as [keyof LookValues, number][]) all[name] = clamped((all[name] ?? restOfLook(name)) + by, restOfLook(name) === 1 || name === 'eyeWide' ? 0 : -1)
  return all as T
}
/** What `move` adds to each driver. */
export function addedBy(move: Move, since: number): LookValues {
  return Object.fromEntries(Object.entries(moving(move, since, true)).map(([control, by]) => [DRIVERS[control], control === 'gazeVertical' ? -by : by]))
}
