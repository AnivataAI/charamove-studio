// The faces she makes beside the plain ones (./faces.ts): looks that have a life of their own, as the player's
// performance contract writes them, drawn faces such as tears or hearts for eyes, and the signs beside her head. What
// one is set to is a function of how long she has made it, so that the preview, a film and its export are the same.
// How the drawn ones move is as charamove-performance (Apache-2.0) has it, written here without what it remembers.

import type { Anime25DDriver, Anime25DStickerFaceMotion } from '@myriad-you/figure-player'
import { FACE_PRESETS, faceLife, facePose } from '@myriad-you/figure-player/contract'
import { HEAD_TILT_RADIANS, headRollForRadians } from '@myriad-you/figure-player/internals'

export type LookValues = { [Name in keyof Anime25DDriver as Anime25DDriver[Name] extends number ? Name : never]?: number }

/** Looks with a life of their own, each by what the contract calls it: there is a still `surprised` already. */
const LIVED = {
  content: 'content', tender: 'tender', smug: 'smug', teasing: 'teasing', shy: 'shy', amazed: 'surprised', dreamy: 'dreamy', downcast: 'downcast', focused: 'focused',
  drowsy: 'drowsy', worried: 'worried', pout: 'pout', humming: 'humming', puzzled: 'puzzled', sleepy: 'sleepy', excited: 'excited', blushing: 'blushing',
} as const
/** Drawn faces that move by themselves, each by the control that shows it. */
const STUCK = { furious: 'anger', speechless: 'speechless', maniac: 'maniac', silly: 'silly', lovestruck: 'lovestruck' } as const
type Stuck = keyof typeof STUCK

/** Those that are held. */
const HELD = {
  'thinking': { headYaw: -0.15, headPitch: 0.12, headRoll: -0.22, lidL: 0.78, lidR: 0.9, gazeX: 0.68, gazeY: -0.48, irisScale: 0.94, browLift: 0.24, browTiltL: 0.48, browTiltR: -0.12, lipCurve: -0.16 },
  'shock': { browLift: 1, jaw: 0.75, lipCurve: -0.1, irisScale: 0.7 },
  'deadpan': { lidL: 0.4, lidR: 0.4, browLift: -0.6, lipCurve: -0.4 },
  'half-lidded': { lidL: 0.5, lidR: 0.5, browLift: 0.35, jaw: 1, lipCurve: 0.8 },
  'squeeze': { eyeSqueeze: 1 },
  'dizzy': { eyeDizzy: 1 },
  'cry': { eyeCry: 1, browLift: 0.28, browTilt: -0.34 },
  // As the picture is looked at.
  'winking-left': { lidL: 0, browLift: 0.2, jaw: 0.4, lipCurve: 0.7 },
  'winking-right': { lidR: 0, browLift: 0.2, jaw: 0.4, lipCurve: 0.7 },
} as const satisfies Record<string, LookValues>
/** The signs beside her head, over whatever face she makes. */
const SIGNED = { notes: { accentNotes: 1 }, question: { accentQuestion: 1 }, sleep: { accentSleep: 1 }, sparkle: { accentSparkle: 1 }, flush: { accentBlush: 1 } } as const satisfies Record<string, LookValues>

const names = <T extends string>(of: Record<T, unknown>) => Object.keys(of) as T[]
export const LIVING = [...names(LIVED), ...names(STUCK)] as const
export const STILL = names(HELD)
export const SIGNS = names(SIGNED)
export const LOOKS = [...LIVING, ...STILL, ...SIGNS] as const
export type Look = (typeof LOOKS)[number]
export type Sign = (typeof SIGNS)[number]

export const isLook = (kind: string): kind is Look => (LOOKS as readonly string[]).includes(kind)
/** Whether it changes as it goes on. */
export const lives = (kind: string): boolean => Object.hasOwn(LIVED, kind) || Object.hasOwn(STUCK, kind)
/** Those in which her eyes are shut, or are a drawing: she does not blink. */
export const EYES_TAKEN: ReadonlySet<string> = new Set<Look>(['content', 'humming', 'squeeze', 'dizzy', 'cry', 'maniac', 'silly', 'winking-left', 'winking-right'])

/** What each has to be drawn for, by the fade of its layer; the others are made of her own face. */
const NEEDS: Partial<Record<Look, string>> = {
  speechless: 'speechlessSweat', maniac: 'mouthManiac', silly: 'mouthSilly', lovestruck: 'lovestruckHeart',
  squeeze: 'eyeSqueeze', dizzy: 'eyeDizzy', cry: 'eyeCry',
  notes: 'accentNotes', question: 'accentQuestion', sleep: 'accentSleep', sparkle: 'accentSparkle', flush: 'accentBlush',
}
/** The looks the figure with this `playback` was drawn for. */
export function looksOf(playback: object): readonly Look[] {
  const { layers } = playback as { layers?: readonly { fade?: string }[] }
  const drawn = new Set(layers?.map(({ fade }) => fade))
  return LOOKS.filter(look => { const needs = NEEDS[look]; return !needs || drawn.has(needs) })
}

type Controls = Record<string, number>
/** The driver each control of the contract is, of those a look has. */
const DRIVERS: Record<string, keyof LookValues> = {
  headTurn: 'headYaw', headNod: 'headPitch', headTilt: 'headRoll', torsoRise: 'bodyLift', torsoPitch: 'bodyPitch', torsoLean: 'bodyLean',
  gazeHorizontal: 'gazeX', gazeVertical: 'gazeY', eyeOpenLeft: 'lidL', eyeOpenRight: 'lidR', eyeSmile: 'eyeSmile', eyeWide: 'eyeWide',
  browLift: 'browLift', browTiltLeft: 'browTiltL', browTiltRight: 'browTiltR', mouthSmile: 'lipCurve', mouthOpen: 'jaw', mouthRound: 'mouthRound',
  musicNotes: 'accentNotes', questionMark: 'accentQuestion', sleepZ: 'accentSleep', sparkles: 'accentSparkle', blush: 'accentBlush',
}
/** What is 1, not 0, while nothing asks for it. */
const RESTS: LookValues = { lidL: 1, lidR: 1, irisScale: 1, mouthScale: 1 }
export const restOfLook = (name: string): number => RESTS[name as keyof LookValues] ?? 0

const clamped = (value: number, least = 0, most = 1) => Math.max(least, Math.min(most, value))
const smooth = (value: number) => { const x = clamped(value); return x * x * (3 - 2 * x) }
const smoother = (value: number) => { const x = clamped(value); return x ** 3 * (x * (x * 6 - 15) + 10) }

function driven(controls: Controls): LookValues {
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
const PULSES: Record<string, { attack: number, hold: number, release: number, gap: number }> = {
  nod: { attack: 0.25, hold: 0, release: 0.3, gap: 0.025 },
  shake: { attack: 0.62, hold: 0, release: 0, gap: 0 },
  glance: { attack: 0.15, hold: 0.62, release: 0.38, gap: 0.18 },
  blink: { attack: 0.08, hold: 0.06, release: 0.16, gap: 0.12 },
  sigh: { attack: 0.62, hold: 1.25, release: 1, gap: 0.25 },
  bounce: { attack: 0.2, hold: 0, release: 0.2, gap: 0.025 },
  startle: { attack: 0.08, hold: 0.3, release: 0.85, gap: 0.18 },
}
const WAYS: Record<string, readonly [number, number]> = { 'left': [-1, 0], 'right': [1, 0], 'up': [0, 1], 'down': [0, -1], 'up-left': [-0.75, 0.75], 'up-right': [0.75, 0.75], 'down-left': [-0.75, -0.75], 'down-right': [0.75, -0.75] }

/** What `move` adds, `since` seconds after it began. */
function moving(move: { kind: string, amount: number, count: number, tempo: number, direction?: string }, since: number): Controls {
  const pulse = PULSES[move.kind]
  if (!pulse || since < 0) return {}
  const each = (pulse.attack + pulse.hold + pulse.release + pulse.gap) / move.tempo
  const time = Math.floor(since / each)
  if (time >= move.count) return {}
  const at = (since - time * each) * move.tempo
  const goes = at < pulse.attack ? smooth(at / pulse.attack) : at < pulse.attack + pulse.hold ? 1 : pulse.release > 0 ? 1 - smooth((at - pulse.attack - pulse.hold) / pulse.release) : 0
  // One after another, each is a little smaller.
  const far = move.amount * (move.kind === 'nod' || move.kind === 'shake' || move.kind === 'bounce' ? 0.8 ** time : 1)
  switch (move.kind) {
    case 'nod': return { headNod: -0.5 * far * goes }
    case 'shake': return { headTurn: 0.35 * far * Math.sin(2 * Math.PI * at / pulse.attack) }
    case 'glance': { const [x, y] = WAYS[move.direction ?? 'right']; return { gazeHorizontal: 0.9 * far * x * goes, gazeVertical: 0.9 * far * y * goes } }
    case 'blink': { const shut = -Math.min(1, far * 1.6) * goes; return { eyeOpenLeft: shut, eyeOpenRight: shut } }
    // A breath in, then a long one out.
    case 'sigh': { const [breath, out] = at < pulse.attack ? [goes, 0] : [0, goes]; return { torsoRise: far * (0.3 * breath - 0.5 * out), headNod: -0.25 * far * out, eyeOpenLeft: -0.35 * far * out, eyeOpenRight: -0.35 * far * out } }
    case 'bounce': return { torsoRise: 0.2 * far * goes, headNod: 0.3 * far * goes }
    case 'startle': return { torsoRise: 0.55 * far * goes, eyeWide: far * goes, browLift: 0.7 * far * goes, headNod: 0.25 * far * goes }
    default: return {}
  }
}

/** A number from 0 to 1 for the `at`th thing of the `round`th time of `kind`: always the same. */
function chance(kind: string, round: number, at: number): number {
  let state = round * 7919 + at * 104729
  for (const letter of kind) state = Math.imul(state ^ letter.codePointAt(0)!, 0x01000193)
  state = Math.imul(state ^ (state >>> 15), 0x2C1B3C6D)
  state = Math.imul(state ^ (state >>> 12), 0x297A2D39)
  return ((state ^ (state >>> 15)) >>> 0) / 4294967296
}

const POSED = new Map(names(LIVED).map(kind => [kind as string, { targets: facePose(LIVED[kind])!.targets as Controls, life: faceLife(LIVED[kind]) }]))
for (const kind of names(LIVED)) if (!FACE_PRESETS[LIVED[kind]]) throw new Error(`the player has no face ${LIVED[kind]}`)

function living(kind: string, seconds: number | null): LookValues {
  const { targets, life } = POSED.get(kind)!
  // All it ever moves is told at every moment, or what one beat moved would stay when it is over.
  const now: Controls = { ...targets }
  const rest = (control: string) => targets[control] ?? restOfLook(DRIVERS[control])
  const add = (more: Controls) => { for (const [control, by] of Object.entries(more)) now[control] = (now[control] ?? restOfLook(DRIVERS[control])) + by }
  if (life && seconds !== null) {
    const long = life.periodMs / 1000
    const round = Math.floor(seconds / long)
    // The last of the time before may go on into this one.
    for (const each of round > 0 ? [round - 1, round] : [0]) {
      for (const [index, beat] of life.beats.entries()) {
        // The first time all of it; after that now and then something is left out, or done a little less or more.
        if (each > 0 && chance(kind, each, index * 2) < 0.25) continue
        const size = each > 0 ? 0.7 + 0.6 * chance(kind, each, index * 2 + 1) : 1
        const since = seconds - each * long - beat.atMs / 1000
        if (beat.move) add(moving({ ...beat.move, amount: clamped(beat.move.amount * size, 0.1) } as never, since))
        if (!beat.pose) continue
        const { transitionMs, holdMs, targets: to } = beat.pose
        const [comes, stays] = [transitionMs / 1000, holdMs / 1000]
        const share = since < 0 ? 0 : since < comes ? smooth(since / comes) : since < comes + stays ? 1 : 1 - smooth((since - comes - stays) / comes)
        add(Object.fromEntries(Object.entries(to as Controls).map(([control, value]) => [control, (value - rest(control)) * share * size])))
      }
    }
  }
  return driven(now)
}

/** The same of all a drawn face's motion there is when nothing moves it. */
const DRAWN_STILL: Anime25DStickerFaceMotion = {
  maniac: 0, maniacUpperMouthPulse: 0, maniacHeadPulse: 0,
  sillyEyeScale: 1, sillyIrisOffsetXL: 0, sillyIrisOffsetYL: 0, sillyIrisOffsetXR: 0, sillyIrisOffsetYR: 0, sillyMouthOpen: 1, sillyHeadPulse: 0,
  lovestruckHeartScale: 1, lovestruckFaceScale: 1, lovestruckDroolOffsetY: 0, lovestruckHeadPulse: 0,
  angerMarkScale: 1, angerMarkOffsetY: 0, angerMarkRotation: 0,
  speechlessSweatScale: 1, speechlessSweatOffsetX: 0, speechlessSweatOffsetY: 0, speechlessSweatRotation: 0,
}

/** Comes `delay` seconds after it began, over `long`. */
const staged = (age: number, delay: number, long: number) => smoother((age - delay) / long)
/** The same of a sign: it goes a little past its size and back. */
function pops(age: number, delay: number, long: number): number {
  const x = clamped((age - delay) / long) - 1
  return age <= delay ? 0 : clamped(1 + 2.70158 * x ** 3 + 1.70158 * x ** 2, 0, 1.08)
}
/** What goes by `keys`, each when and how much, round and round. */
function keyed(at: number, keys: readonly (readonly [number, number])[]): number {
  const next = keys.findIndex(([when]) => at <= when)
  if (next <= 0) return keys[0][1]
  const [[from, was], [to, is]] = [keys[next - 1], keys[next]]
  return was + (is - was) * smoother((at - from) / (to - from))
}
const SILLY_SECONDS = 6
const IRIS_X_LEFT = [[0, 0], [0.12, 0.015], [0.28, 0.075], [0.43, 0.12], [0.58, 0.0825], [0.76, -0.06], [0.88, -0.0825], [1, 0]] as const
const IRIS_Y_LEFT = [[0, 0], [0.12, 0.01125], [0.28, 0.0825], [0.43, 0.1275], [0.58, 0.0825], [0.76, 0.0525], [0.88, 0.015], [1, 0]] as const
const IRIS_X_RIGHT = [[0, 0], [0.12, -0.01125], [0.28, 0.03375], [0.43, 0.06375], [0.58, 0.01875], [0.76, -0.04125], [0.88, -0.03375], [1, 0]] as const
const IRIS_Y_RIGHT = [[0, 0], [0.12, 0.0075], [0.28, 0.0525], [0.43, 0.07125], [0.58, -0.01125], [0.76, -0.03], [0.88, -0.015], [1, 0]] as const
const SILLY_MOUTH = [[0, 0.15], [0.08, 0.15], [0.14, 0.42], [0.21, 0.14], [0.31, 0.14], [0.37, 0.38], [0.44, 0.13], [0.58, 0.13], [0.64, 0.34], [0.71, 0.14], [0.78, 0.14], [0.85, 0.78], [0.94, 0.72], [1, 0.15]] as const
const LAUGH = [[0, 0], [0.17, 0.027], [0.5, -0.007], [0.72, 0.008], [1, 0]] as const

/** A drawn face at `age`: what it sets, and how its drawings move. */
function stuck(kind: Stuck, age: number): { set: LookValues, drawings: Partial<Anime25DStickerFaceMotion> } {
  const [sin, on] = [Math.sin, STUCK[kind]]
  switch (kind) {
    case 'furious': {
      const [brow, eyes, mouth, pose, mark] = [staged(age, 0, 0.12), staged(age, 0.045, 0.15), staged(age, 0.09, 0.18), staged(age, 0.14, 0.22), pops(age, 0.11, 0.2)]
      return {
        set: {
          [on]: 1, browLift: -0.31 * brow, browTilt: 0.72 * brow, lidL: 1 - 0.23 * eyes, lidR: 1 - 0.23 * eyes, irisScale: 1 - 0.075 * eyes,
          lipCurve: -0.74 * mouth, mouthCY: 0.065 * mouth, mouthScale: 1 - 0.1 * mouth,
          headYaw: (0.05 + 0.012 * sin(age * 6.1 + 0.7)) * pose, headPitch: 0.085 * pose, headRoll: (0.02 * sin(age * 6.1) + 0.009 * sin(age * 2.15 + 0.8)) * pose, bodyLean: 0.075 * pose,
        },
        drawings: {
          angerMarkScale: mark * (1 + 0.08 * sin(age * 2.45 + 0.25) + 0.055 * Math.max(0, sin(age * 4.9 + 0.35)) ** 5 + 0.018 * sin(age * 1.15)),
          angerMarkOffsetY: (-2.2 * (1 - smoother(age / 0.28)) + 0.7 * sin(age * 2.45 + 0.25)) * mark,
          angerMarkRotation: (0.035 + 0.018 * sin(age * 2.45 + 0.55)) * mark,
        },
      }
    }
    case 'speechless': {
      const [gaze, eyes, face, pose, sweat] = [staged(age, 0, 0.14), staged(age, 0.055, 0.2), staged(age, 0.11, 0.22), staged(age, 0.18, 0.26), pops(age, 0.16, 0.24)]
      const drift = sin(age * 1.35 + 1.2) * pose
      return {
        set: {
          [on]: 1, browLift: -0.13 * face, browTiltL: 0.17 * face, browTiltR: -0.055 * face, lidL: 1 - 0.39 * eyes, lidR: 1 - 0.39 * eyes, irisScale: 1 - 0.025 * eyes, gazeX: -0.47 * gaze, gazeY: 0.075 * gaze,
          lipCurve: -0.33 * face, mouthCY: 0.045 * face, mouthCAng: -0.075 * face, mouthScale: 1 - 0.1 * face,
          headYaw: -0.035 * pose, headPitch: -0.025 * pose, headRoll: 0.075 * pose, bodyLean: -0.035 * pose,
        },
        drawings: {
          speechlessSweatScale: sweat, speechlessSweatRotation: -0.035 * sweat,
          speechlessSweatOffsetX: (1.4 * (1 - smoother(age / 0.4)) + 0.25 * drift) * sweat, speechlessSweatOffsetY: (2.6 * smoother(age / 0.7) + 0.45 * drift) * sweat,
        },
      }
    }
    case 'maniac': {
      const [gaze, mouth, pose] = [staged(age, 0, 0.16), staged(age, 0.055, 0.25), staged(age, 0.11, 0.28)]
      const laughs = (age / 0.82 + 0.17) % 1
      // Her head is a little behind the laugh.
      const head = 2 * keyed((laughs + 0.94) % 1, LAUGH) * mouth
      const wobble = (0.035 * sin(age * 2.7 + 0.3) + 0.012 * sin(age * 5.9 + 1.1)) * pose
      return {
        set: {
          [on]: 1, browLift: 0.12 * gaze, browTiltL: -0.2 * gaze, browTiltR: 0.14 * gaze, lidL: 1, lidR: 0.94 + 0.055 * gaze, irisScale: 1 - 0.39 * gaze,
          gazeX: (0.035 + 0.025 * sin(age * 4.1)) * gaze, gazeY: (-0.73 + 0.035 * sin(age * 3.7 + 0.8)) * gaze, lipCurve: 0.72 * mouth, jaw: 0.96 * mouth, mouthCY: 0.055 * mouth, mouthScale: 1 + 0.018 * mouth,
          headYaw: -(0.035 + 0.012 * sin(age * 1.7 + 0.2)) * pose, headPitch: -0.055 * pose - 2.1 * head + 0.35 * wobble, headRoll: -0.12 * pose + wobble, bodyLean: 0.045 * pose,
        },
        drawings: { maniac: smoother(age / 0.3), maniacUpperMouthPulse: keyed(laughs, LAUGH) * mouth, maniacHeadPulse: head },
      }
    }
    case 'silly': {
      const [face, pose, round] = [staged(age, 0.035, 0.2), staged(age, 0.13, 0.26), (age / SILLY_SECONDS) % 1]
      const opens = keyed(round, SILLY_MOUTH)
      return {
        set: { [on]: 1, browLift: 0.075 * face, browTiltL: -0.035 * face, browTiltR: 0.055 * face, headYaw: 0.018 * pose, headPitch: -0.025 * pose, headRoll: 0.018 * sin(age * 0.9) * pose, bodyLean: -0.018 * pose },
        drawings: {
          sillyEyeScale: pops(age, 0.035, 0.2), sillyMouthOpen: opens * face, sillyHeadPulse: ((opens - 0.2) * 0.48 + 0.07 * sin(age * 2.1)) * pose,
          sillyIrisOffsetXL: keyed(round, IRIS_X_LEFT) * face, sillyIrisOffsetYL: keyed(round, IRIS_Y_LEFT) * face, sillyIrisOffsetXR: keyed(round, IRIS_X_RIGHT) * face, sillyIrisOffsetYR: keyed(round, IRIS_Y_RIGHT) * face,
        },
      }
    }
    case 'lovestruck': {
      const [eyes, face, pose, breath] = [staged(age, 0.04, 0.24), staged(age, 0.12, 0.46), staged(age, 0.2, 0.38), sin(age * 1.7 + 0.4)]
      return {
        set: {
          [on]: 1, browLift: 0.13 * face, browTilt: -0.24 * face, lidL: 1 - 0.44 * eyes, lidR: 1 - 0.44 * eyes, irisScale: 1 + 0.025 * eyes, gazeY: 0.07 * eyes,
          lipCurve: 0.05 * face, jaw: (0.4 + 0.035 * breath) * face, mouthRound: 0.58 * face, mouthScale: 1 - 0.035 * face,
          headYaw: 0.018 * pose, headPitch: -0.018 * pose, headRoll: 0.014 * sin(age * 0.72) * pose, bodyLean: -0.022 * pose,
        },
        drawings: {
          lovestruckHeartScale: pops(age, 0.075, 0.24) * (1 + 0.07 * breath * face), lovestruckFaceScale: pops(age, 0.14, 0.42) * (1 + 0.007 * breath),
          lovestruckDroolOffsetY: (0.7 + 0.32 * sin(age * 1.35 + 1.1)) * face, lovestruckHeadPulse: 0.12 * breath * pose,
        },
      }
    }
  }
}

/** So long after it began, a drawn face has come. */
const COME = 12

/**
 * What the look called `kind` sets her to `seconds` after it began; nothing for one that is none. Without `seconds`
 * she is held in it, as for a picture.
 */
export function lookAt(kind: string, seconds?: number): LookValues | null {
  if (Object.hasOwn(LIVED, kind)) return living(kind, seconds === undefined ? null : Math.max(0, seconds))
  if (Object.hasOwn(STUCK, kind)) return stuck(kind as Stuck, seconds === undefined ? COME : Math.max(0, seconds)).set
  if (Object.hasOwn(HELD, kind)) return HELD[kind as keyof typeof HELD]
  return Object.hasOwn(SIGNED, kind) ? SIGNED[kind as keyof typeof SIGNED] : null
}

/** How long what goes round takes to come back to how it began. */
const MEETS = 0.6
/** The same in a loop of `long` seconds, in which it was made before and goes on: its end meets its beginning. */
export function lookInLoop(kind: string, seconds: number, long: number): LookValues | null {
  const from = Object.hasOwn(STUCK, kind) ? COME : 0
  const at = ((seconds % long) + long) % long
  const [now, begins] = [lookAt(kind, from + at), lookAt(kind, from)]
  const share = smooth((at - (long - MEETS)) / MEETS)
  return now && begins && share > 0 ? mixed(now, begins, share) : now
}

const mixed = (a: LookValues, b: LookValues, share: number): LookValues => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(name => {
  const [from, to] = [a, b].map(set => set[name as keyof LookValues] ?? restOfLook(name))
  return [name, from + (to - from) * share]
}))

/** How the drawings of the faces in `there` move, each as much of it as there is, `seconds` after it began; null: as they were drawn. */
export function drawingsOf(there: readonly { kind: string, seconds: number, share: number, loop?: number }[]): Anime25DStickerFaceMotion | null {
  const moved = there.filter(({ kind, share }) => Object.hasOwn(STUCK, kind) && share > 0)
  if (moved.length === 0) return null
  const all = { ...DRAWN_STILL }
  for (const { kind, seconds, share, loop } of moved) {
    const of = (age: number) => stuck(kind as Stuck, age).drawings
    const at = loop ? ((seconds % loop) + loop) % loop : Math.max(0, seconds)
    const [now, begins] = [of(loop ? COME + at : at), loop ? of(COME) : {}]
    const meets = loop ? smooth((at - (loop - MEETS)) / MEETS) : 0
    for (const [name, value] of Object.entries(now) as [keyof Anime25DStickerFaceMotion, number][]) {
      const is = value + ((begins[name] ?? value) - value) * meets
      all[name] += (is - DRAWN_STILL[name]) * Math.min(1, share)
    }
  }
  return all
}
