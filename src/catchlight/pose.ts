// What a film asks of her (sample.ts), in the words of Catchlight's characters: controls by names that mean the same
// in all of them, each from −1 to 1. Which of them one has is up to who made it.

import type { Lack } from '../animate/figureRun.ts'
import type { Moment } from '../animate/sample.ts'
import type { Mouth } from '../animate/mouthShapes.ts'
import { mouthOf } from '../animate/mouthShapes.ts'
import { STEP } from '../animate/runUp.ts'

export type Pose = Readonly<Record<string, number>>

/** What a mouth is made with, and for each shape at its fullest how far each of them goes. */
const LIPS = ['mouth_open', 'mouth_smile', 'mouth_width', 'teeth_upper_raise', 'mouth_funnel', 'lip_lower_drop'] as const
const MOUTHS: Record<Mouth, readonly number[]> = {
  a: [1, 0, 0.35, 1, 0, 0.2],
  i: [0.2, 0.3, 0.7, 0, 0, 0.1],
  u: [0.4, 0, -0.7, 1, 1, 0.12],
  e: [0.45, 0.25, 0.65, 0.2, 0, 0.12],
  o: [0.65, 0, -0.7, 1, 0.6, 0.12],
  closed: [0, 0.05, 0, 0, 0, 0],
  narrow: [0.18, 0.2, 0.65, 0, 0, 0.08],
}
/** What of a driver tells how far each shape has come. */
const TELLS = { a: 'jaw', i: 'mouthWide', u: 'mouthRound', e: 'mouthWide', o: 'jaw', closed: 'mouthSeal', narrow: 'mouthNarrow' } as const

/** What each part of a film needs one of; hands to raise, light and wind there are none of in any. */
const NEEDS: Partial<Record<Lack, RegExp>> = { mouth: /^mouth_open$/, head: /^head_/, body: /^body_/, face: /^(mouth_smile|brow_|cheek_|blush)/, gaze: /_gaze_/ }

/** What there is nothing for in one with `controls`. */
export const withoutIn = (controls: readonly string[]): readonly Lack[] => (['mouth', 'head', 'body', 'face', 'gaze', 'gesture', 'light'] as const).filter(part => !controls.some(name => NEEDS[part]?.test(name)))
/** Whether anything of one with `controls` can be moved. */
export const canMove = (controls: readonly string[]) => withoutIn(controls).length < 7

/** `open`: her lids in a blink, 1 when there is none; `breath`: 0 to 1; `lean`: which way a lean goes in her, 1 or −1. */
export function poseOf({ driver, mouth }: Pick<Moment, 'driver' | 'mouth'>, { breath, lean }: { breath: number, lean: number }): Pose {
  const { headYaw = 0, headPitch = 0, headRoll = 0, bodyLean = 0, bodyPitch = 0, bodyLift: lift = 0, gazeX = 0, gazeY = 0, lidL = 1, lidR = 1, eyeWide = 0, eyeSmile = 0, browLift = 0, browLiftL = 0, browLiftR = 0, anger = 0, lipCurve = 0, accentBlush = 0, jaw = 0, mouthRound = 0 } = driver
  // It rises as far as anyone, and no farther.
  const bodyLift = Math.max(-1, Math.min(1, lift))
  // Lips drawn down without anger: she is sad.
  const sad = anger > 0 ? 0 : Math.max(0, -lipCurve)
  const lids = (lid: number) => lid - 1 + 0.95 * eyeWide - 0.15 * eyeSmile * lid - 0.25 * anger - 0.25 * sad
  const lips = Object.fromEntries(LIPS.map(name => [name, 0]))
  if (mouth) {
    const full = mouthOf(mouth, 1)[TELLS[mouth]]
    const share = Math.min(1, (driver[TELLS[mouth]] ?? 0) / full)
    for (const [index, name] of LIPS.entries()) lips[name] = MOUTHS[mouth][index] * share
    lips.mouth_open *= driver.mouthScale ?? 1
  } else {
    Object.assign(lips, { mouth_open: 1.4 * jaw, mouth_funnel: mouthRound, mouth_width: -1.2 * mouthRound })
  }
  // While she speaks a smile gives way to the vowels, or they would all look the same.
  lips.mouth_smile += lipCurve * (lipCurve < 0 ? (anger > 0 ? 2 : 1.45) : mouth && mouth !== 'closed' ? 0.4 : 0.9)
  const pose: Record<string, number> = {
    // As she leans back the chin goes up.
    head_yaw: headYaw, head_pitch: headPitch + 0.45 * Math.max(0, -bodyPitch), head_roll: headRoll,
    body_yaw: 0.6 * headYaw + 0.5 * bodyLean, body_roll: lean * 0.8 * bodyLean, body_pitch: bodyPitch * (bodyPitch > 0 ? -0.8 : -1.2),
    body_move_x: bodyLean, body_move_y: 0.25 + 0.5 * bodyLift + 0.5 * breath,
    eye_left_gaze_x: gazeX, eye_right_gaze_x: gazeX, eye_left_gaze_y: -gazeY, eye_right_gaze_y: -gazeY,
    eye_left_open: lids(lidL), eye_right_open: lids(lidR),
    cheek_left_raise: 0.8 * eyeSmile, cheek_right_raise: 0.8 * eyeSmile, blush: accentBlush,
    brow_left_height: browLift + browLiftL, brow_right_height: browLift + browLiftR, brow_left_inner_height: 1.4 * sad - anger, brow_right_inner_height: 1.4 * sad - anger,
    ...lips,
  }
  for (const [name, value] of Object.entries(pose)) pose[name] = Math.max(-1, Math.min(1, value))
  return pose
}

/** The controls that a film moves. */
export const CONTROLS: readonly string[] = Object.keys(poseOf({ driver: {}, mouth: null }, { breath: 0, lean: 1 }))

/** How soon each goes where it is asked to, seconds; the first that fits its name. */
const SOON: readonly (readonly [RegExp, number])[] = [[/^head/, 0.075], [/^body/, 0.17], [/_gaze_/, 0.03], [/^(mouth|teeth|lip)/, 0.032], [/^/, 0.06]]

/** How shut her lids are `since` (s) a blink began, 0 to 1: shut faster than they open. Undefined once it is over. */
export function shutAt(since: number): number | undefined {
  const share = since < 0.07 ? since / 0.07 : since < 0.11 ? 1 : 1 - (since - 0.11) / 0.14
  return share < 0 ? undefined : share * share * (3 - 2 * share)
}

/** Goes from pose to pose as a body does, neither at once nor past it: Catchlight's player is wherever it is told to be. */
export class Easing {
  private readonly at = new Map<string, { value: number, speed: number, rate: number }>()

  /** Stands as `pose` says. */
  rest(pose: Pose): void {
    for (const [name, value] of Object.entries(pose)) this.at.set(name, { value, speed: 0, rate: 1 / SOON.find(([names]) => names.test(name))![1] })
  }

  /** A step toward `pose`. */
  step(pose: Pose): void {
    for (const [name, each] of this.at) {
      const away = each.value - pose[name]
      const by = (each.speed + each.rate * away) * STEP
      const left = Math.exp(-each.rate * STEP)
      each.value = pose[name] + (away + by) * left
      each.speed = (each.speed - each.rate * by) * left
    }
  }

  /** As it stands, the lids `shut` so far. */
  pose(shut = 0): Pose {
    return Object.fromEntries([...this.at].map(([name, { value }]) => [name, /^eye_\w+_open$/.test(name) ? value - (1 + value) * shut : value]))
  }
}
