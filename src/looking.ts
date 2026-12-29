// How the figure is held while it is looked over: a face, a mouth, a pose, a hand up, the wind, and
// the light on her. Nothing here is saved; it is to see that what was changed still sits right
// however she moves and is lit. Faces and mouths are the ones the sequence frames are recorded with,
// lights the player's presets.

import type { Anime25DArmSide, Anime25DDriver, FigureLight, FigureLightPreset } from '@myriad-you/figure-player'
import type { ArmVariantGesture } from '@myriad-you/figure-player/internals'
import type { Anime25DBodyLiftAnchors } from '../player/src/body/bodyLift'
import type { ControlName } from './animate/motion'
import type { Playback } from './edits'
import type { Faces } from './faces'
import type { Look, Sign } from './looks'
import { bodyLiftLimit, FIGURE_LIGHT_PRESETS } from '@myriad-you/figure-player'
import { ARM_VARIANT_DRIVERS, ARM_VARIANT_GESTURES } from '@myriad-you/figure-player/internals'
import { bodyLiftField } from '../player/src/body/bodyLift.ts'
import { CONTROL_NAMES, CONTROLS } from './animate/motion.ts'
import { USUAL } from './faces.ts'
import { LIVING, LOOKS, lives, lookAt, SIGNS, STILL } from './looks.ts'
import { talkAt } from './talking.ts'

/** How the head is turned, each −1…1: right, up, tilted right. */
export interface Head {
  headYaw: number
  headPitch: number
  headRoll: number
}

const PLAIN = ['smile', 'beam', 'laugh', 'angry', 'sad', 'surprised', 'blush', 'shut'] as const
/** Those that change as they go on, and those that are held. */
export const FACE_GROUPS = { living: LIVING, still: [...PLAIN, ...STILL] } as const
export const FACES = ['rest', ...PLAIN, ...LIVING, ...STILL] as const
export const MOUTHS = ['rest', 'a', 'i', 'u', 'e', 'o'] as const
/** How far across and how far up a head goes both ways at once: as far from straight as it goes one way (withinReach). */
export const SLANTED = 0.7
/** The poses, each the head as far as it goes in what its name says and straight in the rest. */
const POSES = {
  'turn-left': { headYaw: -1 },
  'turn-right': { headYaw: 1 },
  'pitch-up': { headPitch: 1 },
  'pitch-down': { headPitch: -1 },
  'tilt-left': { headRoll: -1 },
  'tilt-right': { headRoll: 1 },
  'up-left': { headYaw: -SLANTED, headPitch: SLANTED },
  'up-right': { headYaw: SLANTED, headPitch: SLANTED },
  'down-left': { headYaw: -SLANTED, headPitch: -SLANTED },
  'down-right': { headYaw: SLANTED, headPitch: -SLANTED },
} as const satisfies Record<string, Partial<Head>>
export type Pose = keyof typeof POSES
export const POSE_NAMES = Object.keys(POSES) as Pose[]

export const GESTURES = ['rest', ...ARM_VARIANT_GESTURES] as const
/** Her head held as `pose` says, straight in the rest. */
export const headOf = (pose: Pose): Head => ({ headYaw: 0, headPitch: 0, headRoll: 0, ...POSES[pose] })

/** Which hand, as the picture is looked at. */
export const HANDS = ['L', 'R', 'both'] as const
export const LIGHTS = ['off', 'site', ...Object.keys(FIGURE_LIGHT_PRESETS) as FigureLightPreset[]] as const

/** What of her is set by itself, by the names a film's curves have (./animate/motion.ts); her head is held by `Head`. */
export type FineName = Exclude<ControlName, 'turn' | 'up' | 'tilt'>
export const FINE_NAMES = CONTROL_NAMES.filter((name): name is FineName => CONTROLS[name].group !== 'head')
export type Fine = Readonly<Partial<Record<FineName, number>>>
/** What she does by herself, and does not while it is off; and what she does only when told to. */
export const HABITS = ['idle', 'blinks'] as const
export const TRIALS = ['talks', 'follows'] as const

export interface Held extends Head {
  face: (typeof FACES)[number]
  /** The sign beside her head, over whatever face she makes. */
  sign?: Sign
  mouth: (typeof MOUTHS)[number]
  gesture: (typeof GESTURES)[number]
  /** The hand a gesture is made with. */
  hand: (typeof HANDS)[number]
  wind: boolean
  light: (typeof LIGHTS)[number]
  /** What takes the place of all else in what it names. */
  fine?: Fine
  /** False: she does not sway and breathe, or blink, by herself. */
  idle?: false
  blinks?: false
  /** Her mouth goes on as if she were speaking; she looks where the pointer is. */
  talks?: true
  follows?: true
  /** How far her eyes are open, 0 to 1, where that is neither as the face has them nor shut. */
  lids?: number
}

export const AT_REST: Held = { face: 'rest', mouth: 'rest', headYaw: 0, headPitch: 0, headRoll: 0, gesture: 'rest', hand: 'both', wind: false, light: 'off' }

/** The gestures each hand was drawn with; none on most packages. */
export type Gestures = Readonly<Record<Anime25DArmSide, readonly ArmVariantGesture[]>>

export function gesturesOf(playback: Playback): Gestures {
  const of = (side: Anime25DArmSide) => ARM_VARIANT_GESTURES.filter(gesture => playback.layers.some(layer => layer.role === 'arm-variant' && layer.side === side && layer.armVariant?.gesture === gesture))
  return { L: of('L'), R: of('R') }
}

/** The hands whose raised arm has bones: such a one waves, one that has none is seen as it was drawn. */
export function wavesOf(playback: Playback): readonly Anime25DArmSide[] {
  return (['L', 'R'] as const).filter(side => playback.layers.some(layer => layer.role === 'arm-variant' && layer.side === side && layer.armVariant?.gesture === 'wave' && layer.armVariant.model))
}

/** The arms that come up by themselves: of one cut off at the waist. Those of one who stands hang, and go as the body carries them. */
export function liftsOf(playback: Playback): readonly Anime25DArmSide[] {
  const { anchors, layers } = playback as { anchors?: { groundY?: unknown }, layers: readonly { role?: string, side?: string }[] }
  return typeof anchors?.groundY === 'number' ? [] : (['L', 'R'] as const).filter(side => layers.some(layer => layer.role === 'handwear' && layer.side === side))
}

/** What curves and the fine controls move of her: the arms only where they come up by themselves. */
export function controlsOf(playback: Playback): readonly ControlName[] {
  const lifts = liftsOf(playback)
  return CONTROL_NAMES.filter(name => (name === 'armLeft' ? lifts.includes('L') : name === 'armRight' ? lifts.includes('R') : CONTROLS[name].group !== 'arms' || lifts.length > 0))
}

/** How far one rises and sinks, 1 being as far as anyone does. */
export interface Rises { readonly rise: number, readonly sink: number }
export const AS_ANYONE: Rises = { rise: 1, sink: 1 }

/** The same of the figure with this `playback`: as far as its body gives, and up only while its hair is not cut off by the top of its picture. In hundredths, none more than it can. */
export function risesOf(playback: Playback): Rises {
  const { anchors, layers } = playback as { anchors?: Anime25DBodyLiftAnchors, layers: readonly { y?: number }[] }
  if (!anchors) return AS_ANYONE
  const down = (value: number) => Math.floor(value * 100) / 100
  const most = bodyLiftLimit(anchors)
  const above = Math.min(...layers.map(({ y }) => y ?? Infinity))
  return { rise: Math.max(1, down(Math.min(most, above / bodyLiftField(anchors).full))), sink: down(most) }
}

/** Whether `hand` can make `gesture`: both can when each was drawn with it. */
export function canGesture(gestures: Gestures, gesture: Held['gesture'], hand: Held['hand']): boolean {
  return gesture === 'rest' || ((hand === 'R' || gestures.L.includes(gesture)) && (hand === 'L' || gestures.R.includes(gesture)))
}

/** The hand to make `gesture` with: `wanted` where it can; null when neither can. */
export function handFor(gestures: Gestures, gesture: Held['gesture'], wanted: Held['hand']): Held['hand'] | null {
  return [wanted, 'both', 'L', 'R'].find((hand): hand is Held['hand'] => canGesture(gestures, gesture, hand as Held['hand'])) ?? null
}

/** `held` as a figure drawn with `gestures` can be: a gesture it has not is not held. */
export function heldWith(held: Held, gestures: Gestures): Held {
  return canGesture(gestures, held.gesture, held.hand) ? held : { ...held, gesture: 'rest' }
}

/** Whether anything is off its place, so what is drawn over the figure (a box, a point) would not fit. */
export function isPosed(held: Held): boolean {
  return isShifted(held) || held.gesture !== 'rest'
}
/** Whether what is drawn of her is elsewhere than at rest, but for the hands that are up. */
export const isShifted = (held: Held): boolean => isHeadMoved(held) || MOVING.some(name => (held.fine?.[name] ?? 0) !== 0)
/** What of her fine controls moves what is drawn of her elsewhere. */
const MOVING: readonly FineName[] = ['lean', 'bend', 'rise', 'torso', 'armsOut', 'armsAside', 'armLeft', 'armRight', 'bangsLeft', 'bangsMiddle', 'bangsRight']

/** Whether her head is not straight, as it is held or by the face she makes. */
export function isHeadMoved(held: Held): boolean {
  return isTurned(held) || isLiving(held) || held.follows === true || isTurned({ ...AT_REST, ...lookAt(held.face) })
}

/** Whether the head is not straight. */
export function isTurned({ headYaw, headPitch, headRoll }: Head): boolean {
  return headYaw !== 0 || headPitch !== 0 || headRoll !== 0
}

/**
 * `head` as far as it goes: turned and lifted at once, no farther from straight than turned or lifted alone.
 * Each is drawn for by itself, and both in full squash the far eye and flatten the chin. `kept` stays as it
 * is asked for and the other gives way; without it both do.
 */
export function withinReach<T extends Pick<Head, 'headYaw' | 'headPitch'>>(head: T, kept?: 'headYaw' | 'headPitch'): T {
  const far = Math.hypot(head.headYaw, head.headPitch)
  if (far <= 1) return head
  // Down, not to the nearest: rounded up it would be out of reach again.
  const down = (value: number) => Math.trunc(value * 100 + Math.sign(value) * 1e-6) / 100
  if (!kept) return { ...head, headYaw: down(head.headYaw / far), headPitch: down(head.headPitch / far) }
  const other = kept === 'headYaw' ? 'headPitch' : 'headYaw'
  return { ...head, [other]: down(Math.sign(head[other]) * Math.sqrt(1 - head[kept] ** 2)) + 0 }
}

/** The least a head is turned for it to be called so. */
const TOLD = 0.2

/** What the head's turns are called: how it is turned and lifted, then how it is tilted. None when it is as good as straight. */
export function posesOf({ headYaw, headPitch, headRoll }: Head): Pose[] {
  const way = <T extends string>(value: number, less: T, more: T) => (value <= -TOLD ? less : value >= TOLD ? more : null)
  const [turn, lift, tilt] = [way(headYaw, 'left', 'right'), way(headPitch, 'down', 'up'), way(headRoll, 'left', 'right')]
  return [
    ...(turn && lift ? [`${lift}-${turn}` as const] : turn ? [`turn-${turn}` as const] : lift ? [`pitch-${lift}` as const] : []),
    ...(tilt ? [`tilt-${tilt}` as const] : []),
  ]
}

export function isAtRest(held: Held): boolean {
  return !isPosed(held) && held.face === 'rest' && !held.sign && held.mouth === 'rest' && !held.wind && held.light === 'off' && !isFine(held) && [...HABITS, ...TRIALS].every(name => held[name] === undefined)
}

/** Whether anything of her is set by itself. */
export const isFine = ({ fine }: Held): boolean => Object.keys(fine ?? {}).length > 0
/** `held` with `name` at `value`, or as the rest has it. */
export function fineWith({ fine, ...held }: Held, name: FineName, value: number | null): Held {
  const { [name]: _, ...rest } = fine ?? {}
  const next: Fine = value === null ? rest : { ...rest, [name]: value }
  return Object.keys(next).length > 0 ? { ...held, fine: next } : held
}
/** Where `name` is as `driver` has her, in the words of the picture. */
export function fineIn(name: FineName, driver: Partial<Anime25DDriver>): number {
  const { of, way = 1, rest } = CONTROLS[name] as { of: keyof Anime25DDriver, way?: number, rest: number }
  return ((driver[of] as number | undefined) ?? rest * way) * way + 0
}
function fineOf({ fine }: Held): Partial<Anime25DDriver> {
  const set = FINE_NAMES.filter(name => fine?.[name] !== undefined)
  if (set.length === 0) return {}
  // Eyes that are told how far to be open do not blink.
  return { ...Object.fromEntries(set.map(name => [CONTROLS[name].of, fine![name]! * ((CONTROLS[name] as { way?: number }).way ?? 1)])), ...(set.some(name => name === 'lidLeft' || name === 'lidRight') ? { autoBlink: false } : {}) }
}

function handsUp({ gesture, hand }: Held): Partial<Anime25DDriver> {
  if (gesture === 'rest') return {}
  return Object.fromEntries((['L', 'R'] as const).filter(side => hand === 'both' || hand === side).map(side => [ARM_VARIANT_DRIVERS[side][gesture], 1]))
}

/** The light the site draws her in unless a page asks for another (myriad-figure, src/direction/light.ts). */
const SITE_LIGHT: FigureLight = {
  rim: { ...FIGURE_LIGHT_PRESETS.backlight.rim, strength: 0.2, width: 0.006, wrap: 0.1 },
  glow: { ...FIGURE_LIGHT_PRESETS.backlight.glow, strength: 0.05, radius: 0.02 },
}

/** The light on her for `held`; null is none, the picture's own colours. */
export function lightOf({ light }: Held): FigureLight | null {
  return light === 'off' ? null : light === 'site' ? SITE_LIGHT : FIGURE_LIGHT_PRESETS[light]
}

/** `held` as the figure drawn for `looks` can be: what was not drawn for it is not held. */
export function facedWith(held: Held, looks: readonly Look[]): Held {
  const can = (kind: string | undefined) => kind === undefined || !(LOOKS as readonly string[]).includes(kind) || (looks as readonly string[]).includes(kind)
  if (can(held.face) && can(held.sign)) return held
  const { sign, ...rest } = held
  return { ...rest, ...(can(rest.face) ? {} : { face: 'rest' as const }), ...(sign && can(sign) ? { sign } : {}) }
}

/** Whether her face goes on moving as she is held. */
export const isLiving = ({ face }: Held): boolean => lives(face)
/** Whether she is at each moment otherwise than at the one before. */
export const goesOn = (held: Held): boolean => isLiving(held) || held.talks === true || held.follows === true

/** `driver` as she looks to `at`, from her face −1 to 1 across and down to the ends of what is seen. */
export function lookingTo<T extends Partial<Anime25DDriver>>(driver: T, at: { x: number, y: number }): T {
  const [x, y] = [at.x, at.y].map(each => Math.max(-1, Math.min(1, each)))
  return { ...driver, ...withinReach({ headYaw: 0.9 * x, headPitch: -0.7 * y }), gazeX: Math.max(-1, Math.min(1, 1.2 * x)), gazeY: 0.8 * y }
}

/** What the driving is set to for `held`, over how it is made. `faces`: hers (./faces.ts). `seconds`: how long she has made a face that lives; without, she is still in it. */
export function driverOf(held: Held, faces: Faces = USUAL, seconds?: number): Partial<Anime25DDriver> {
  const own = lookAt(held.face, seconds)
  const look = own && { ...own, ...faces[held.face] }
  // Where her head is held stays; what the look does with it goes on from there.
  const head = (name: keyof Head) => Math.max(-1, Math.min(1, held[name] + (look?.[name] ?? 0)))
  return {
    ...(look ?? faces[held.face]),
    headYaw: head('headYaw'),
    headPitch: head('headPitch'),
    headRoll: head('headRoll'),
    ...(held.face === 'shut' || held.face.startsWith('winking') ? { autoBlink: false } : {}),
    ...(held.sign ? lookAt(held.sign) : {}),
    ...(held.lids === undefined ? {} : { lidL: held.lids, lidR: held.lids, autoBlink: false }),
    // A laughing mouth that is a drawing gives way to one that says something.
    ...(held.mouth === 'rest' ? {} : { ...((look ?? faces[held.face])?.maniac ? { maniac: 0 } : {}), ...faces[`mouth-${held.mouth}`] }),
    ...fineOf(held),
    ...(held.talks && seconds !== undefined ? { ...((look ?? faces[held.face])?.maniac ? { maniac: 0 } : {}), ...talkAt(seconds) } : {}),
    ...handsUp(held),
    ...(held.idle === false ? { idleSway: false, breathing: false } : {}),
    ...(held.blinks === false ? { autoBlink: false } : {}),
    hairWind: held.wind,
  }
}

/** Everything in turn: each pose, each gesture she was drawn with, each face, each mouth. The wind and the light are as they are set. */
export function tourOf(gestures: Gestures, looks: readonly Look[] = LOOKS): readonly Held[] {
  return [
    ...Object.values(POSES).map(head => ({ ...AT_REST, ...head })),
    ...ARM_VARIANT_GESTURES.flatMap(gesture => {
      const hand = handFor(gestures, gesture, 'both')
      return hand ? [{ ...AT_REST, gesture, hand }] : []
    }),
    ...FACES.slice(1).map(face => ({ ...AT_REST, face })).filter(held => facedWith(held, looks) === held),
    ...SIGNS.map(sign => ({ ...AT_REST, sign })).filter(held => facedWith(held, looks) === held),
    ...MOUTHS.slice(1).map(mouth => ({ ...AT_REST, mouth })),
  ]
}

/** How long a shake is, in seconds. */
const SHAKE = 1.4

/** What a shake adds `seconds` after it began, over `driver`; null once it is over. */
export function shaken(driver: Partial<Anime25DDriver>, seconds: number): Partial<Anime25DDriver> | null {
  if (seconds >= SHAKE) return null
  // Two swings a second, dying down: as fast as she moves herself, and what hangs is left behind.
  const swing = Math.sin(seconds * 4 * Math.PI) * (1 - seconds / SHAKE)
  const add = (value: number | undefined, by: number) => Math.max(-1, Math.min(1, (value ?? 0) + by))
  return { ...driver, headYaw: add(driver.headYaw, 0.7 * swing), headRoll: add(driver.headRoll, 0.7 * swing), bodyLean: add(driver.bodyLean, swing), bodyLift: add(driver.bodyLift, 0.6 * Math.abs(swing)) }
}
