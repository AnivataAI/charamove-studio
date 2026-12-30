// What she does as someone writes it, control by control: each of them a number, or one that changes at moments as a
// scene's does (../scenes/keys.js). A segment of the part motion has some of them in `values`; those it does not name
// are as all else has them.

import type { Anime25DDriver } from '@myriad-you/figure-player'
import type { Key } from '../scenes/keys.js'
import type { SceneValues } from '../scenes/params.ts'
import { isKeyed, keyedAt } from '../scenes/keys.js'
import { wrongValues } from '../scenes/params.ts'

export interface Control {
  /** What of her it is, `way` −1 where that goes the other way. */
  of: keyof Anime25DDriver
  way?: -1
  min: number
  max: number
  /** What it is while nothing asks for it. */
  rest: number
  /** How late the player is with it as it goes on moving, seconds, as measured. */
  late: number
  group: 'head' | 'body' | 'arms' | 'gaze' | 'face' | 'mouth' | 'hair'
  /** Only the figures of the player's own format have it: characters of others' are not drawn by it. */
  own?: true
}

/** All there are, as they are listed: what is left and right is so in the picture. */
export const CONTROLS = {
  turn: { of: 'headYaw', min: -1, max: 1, rest: 0, late: 0.11, group: 'head' },
  up: { of: 'headPitch', min: -1, max: 1, rest: 0, late: 0.11, group: 'head' },
  tilt: { of: 'headRoll', min: -1, max: 1, rest: 0, late: 0.11, group: 'head' },
  lean: { of: 'bodyLean', min: -1, max: 1, rest: 0, late: 0.07, group: 'body' },
  bend: { of: 'bodyPitch', min: -1, max: 1, rest: 0, late: 0.07, group: 'body' },
  rise: { of: 'bodyLift', min: -1, max: 1, rest: 0, late: 0.07, group: 'body' },
  torso: { of: 'torsoTurn', min: -1, max: 1, rest: 0, late: 0.07, group: 'body', own: true },
  /** How much of the head's turn the body goes along with. */
  follow: { of: 'torsoFollow', min: 0, max: 1, rest: 1, late: 0.055, group: 'body', own: true },
  armsOut: { of: 'armY', min: -1, max: 1, rest: 0, late: 0.06, group: 'arms', own: true },
  armsAside: { of: 'armPos', min: -1, max: 1, rest: 0, late: 0.06, group: 'arms', own: true },
  armLeft: { of: 'armRaiseL', min: -1, max: 1, rest: 0, late: 0.06, group: 'arms', own: true },
  armRight: { of: 'armRaiseR', min: -1, max: 1, rest: 0, late: 0.06, group: 'arms', own: true },
  lookX: { of: 'gazeX', min: -1, max: 1, rest: 0, late: 0.02, group: 'gaze' },
  lookY: { of: 'gazeY', way: -1, min: -1, max: 1, rest: 0, late: 0.02, group: 'gaze' },
  lidLeft: { of: 'lidL', min: 0, max: 1, rest: 1, late: 0.055, group: 'gaze' },
  lidRight: { of: 'lidR', min: 0, max: 1, rest: 1, late: 0.055, group: 'gaze' },
  wide: { of: 'eyeWide', min: 0, max: 1, rest: 0, late: 0.055, group: 'gaze' },
  iris: { of: 'irisScale', min: 0.5, max: 1.3, rest: 1, late: 0.055, group: 'gaze', own: true },
  /** How her eyes are drawn once they are shut. */
  shutLeft: { of: 'eyeScaleL', min: 0.5, max: 1.5, rest: 1, late: 0.055, group: 'gaze', own: true },
  shutRight: { of: 'eyeScaleR', min: 0.5, max: 1.5, rest: 1, late: 0.055, group: 'gaze', own: true },
  shutUp: { of: 'eyeCY', way: -1, min: -1, max: 1, rest: 0, late: 0.055, group: 'gaze', own: true },
  shutTilt: { of: 'eyeCAng', min: -1, max: 1, rest: 0, late: 0.055, group: 'gaze', own: true },
  smile: { of: 'eyeSmile', min: 0, max: 1, rest: 0, late: 0.055, group: 'face' },
  lips: { of: 'lipCurve', min: -1, max: 1, rest: 0, late: 0.085, group: 'face' },
  brows: { of: 'browLift', min: -1, max: 1, rest: 0, late: 0.055, group: 'face' },
  /** Each by itself, over that of both. */
  browLeft: { of: 'browLiftL', min: -1, max: 1, rest: 0, late: 0.055, group: 'face' },
  browRight: { of: 'browLiftR', min: -1, max: 1, rest: 0, late: 0.055, group: 'face' },
  /** Each tilted, and both at once, mirrored. */
  browsTilt: { of: 'browTilt', min: -1, max: 1, rest: 0, late: 0.055, group: 'face', own: true },
  browLeftTilt: { of: 'browTiltL', min: -1, max: 1, rest: 0, late: 0.055, group: 'face', own: true },
  browRightTilt: { of: 'browTiltR', min: -1, max: 1, rest: 0, late: 0.055, group: 'face', own: true },
  blush: { of: 'accentBlush', min: 0, max: 1, rest: 0, late: 0.03, group: 'face' },
  /** While something is said, the voice has these two. */
  open: { of: 'jaw', min: 0, max: 1, rest: 0, late: 0.04, group: 'mouth' },
  mouthSize: { of: 'mouthScale', min: 0.5, max: 1.5, rest: 1, late: 0.055, group: 'mouth', own: true },
  mouthUp: { of: 'mouthCY', way: -1, min: -1, max: 1, rest: 0, late: 0.055, group: 'mouth', own: true },
  mouthTilt: { of: 'mouthCAng', min: -1, max: 1, rest: 0, late: 0.055, group: 'mouth', own: true },
  bangsLeft: { of: 'bangL', min: -1, max: 1, rest: 0, late: 0.055, group: 'hair', own: true },
  bangsMiddle: { of: 'bangC', min: -1, max: 1, rest: 0, late: 0.055, group: 'hair', own: true },
  bangsRight: { of: 'bangR', min: -1, max: 1, rest: 0, late: 0.055, group: 'hair', own: true },
  /** How far the hair before her face and behind it swings, and how softly. The player takes more, which tears short hair off a head that is shaken. */
  frontSway: { of: 'fhAmp', min: 0, max: 2, rest: 1, late: 0.055, group: 'hair', own: true },
  frontSoft: { of: 'fhSoft', min: 0, max: 2, rest: 0.4, late: 0.055, group: 'hair', own: true },
  backSway: { of: 'rearHairSway', min: 0, max: 1, rest: 0.5, late: 0.055, group: 'hair', own: true },
  backSoft: { of: 'soft', min: 0, max: 3, rest: 2, late: 0.055, group: 'hair', own: true },
} as const satisfies Record<string, Control>
export type ControlName = keyof typeof CONTROLS
export const CONTROL_NAMES = Object.keys(CONTROLS) as ControlName[]
export const GROUPS = ['head', 'body', 'arms', 'gaze', 'face', 'mouth', 'hair'] as const satisfies readonly Control['group'][]
/** Those that characters of others' have too. */
export const SHARED: readonly ControlName[] = CONTROL_NAMES.filter(name => !(CONTROLS[name] as Control).own)
/** Those a character of LivLiv's has: a drawn face is all there is of her eyes' smile, her lips and her blush, and her body turns by itself. */
export const LIVLIV: readonly ControlName[] = CONTROL_NAMES.filter(name => name === 'torso' || name === 'follow' || (SHARED.includes(name) && !['wide', 'smile', 'lips', 'blush'].includes(name)))
/** Whether `values` have something that curves did not move at first. */
export const isFiner = (values: SceneValues | undefined): boolean => Object.keys(values ?? {}).some(name => isControl(name) && (name === 'open' || !SHARED.includes(name)))
/** What they set her to when nothing is asked of any. */
export const AT_EASE: Readonly<Partial<Record<keyof Anime25DDriver, number>>> = Object.fromEntries(CONTROL_NAMES.map(name => [CONTROLS[name].of, CONTROLS[name].rest]))
/** The groups a recording of someone's face has nothing of. */
const UNSEEN: ReadonlySet<Control['group']> = new Set(['body', 'arms', 'hair'])
export const isRecorded = (name: ControlName): boolean => !UNSEEN.has(CONTROLS[name].group)

const isControl = (name: string): name is ControlName => Object.hasOwn(CONTROLS, name)

/** What is wrong with `values` as what she does, or null. */
export function wrongMotion(values: unknown): string | null {
  if (values === undefined) return null
  const wrong = wrongValues(values)
  if (wrong) return wrong.replace('of the scene’s own time', 'from its start')
  for (const [name, value] of Object.entries(values as SceneValues)) {
    if (!isControl(name)) return `values: there is no ${name.slice(0, 40)}; there are ${CONTROL_NAMES.join(', ')}`
    const { min, max } = CONTROLS[name]
    for (const each of isKeyed(value) ? value.map(key => key.value) : [value]) if (!(typeof each === 'number' && each >= min && each <= max)) return `values: ${name} is a number from ${min} to ${max}, or a list of moments of such`
  }
  return null
}

/** What `values` ask of `name`, one they have, `at` seconds into them, `amount` of it: as she is told it, not as it is in the picture. */
export function askedOf(name: ControlName, values: SceneValues | undefined, at: number, amount: number): number {
  const { way, rest, late }: Control = CONTROLS[name]
  const value = values?.[name]
  const now = isKeyed(value) ? keyedAt(value as readonly Key[], at + late) : value
  return (way ?? 1) * (typeof now === 'number' ? rest + (now - rest) * amount : rest)
}

/** Whether her eyes are told how far to be open: she does not blink by herself then. */
export const hasLids = (values: SceneValues | undefined): boolean => values !== undefined && ('lidLeft' in values || 'lidRight' in values)
