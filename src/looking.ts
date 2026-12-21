// How the figure is held while it is looked over: a face, a mouth, a pose, the wind. Nothing here
// is saved; it is to see that what was changed still sits right however she moves. Faces and
// mouths are the ones the sequence frames are recorded with, poses the player's own extremes.

import type { Anime25DDriver } from '@myriad-you/figure-player'
import { ANIME25D_MOTION_ENVELOPE_PROBES, FIGURE_FRAME_CLIPS } from '@myriad-you/figure-player/workbench'

export const FACES = ['rest', 'smile', 'angry', 'sad', 'surprised', 'blush', 'shut'] as const
export const MOUTHS = ['rest', 'a', 'i', 'u', 'e', 'o'] as const
export const POSES = ['rest', 'turn-left', 'turn-right', 'pitch-up', 'pitch-down', 'full-left', 'full-right'] as const

export interface Held {
  face: (typeof FACES)[number]
  mouth: (typeof MOUTHS)[number]
  pose: (typeof POSES)[number]
  /** The head's turn, −1…1, when no pose is chosen. */
  headYaw: number
  wind: boolean
}

export const AT_REST: Held = { face: 'rest', mouth: 'rest', pose: 'rest', headYaw: 0, wind: false }

/** Whether anything is off its place, so what is drawn over the figure (a box, a point) would not fit. */
export function isPosed(held: Held): boolean {
  return held.pose !== 'rest' || held.headYaw !== 0
}

export function isAtRest(held: Held): boolean {
  return !isPosed(held) && held.face === 'rest' && held.mouth === 'rest' && !held.wind
}

const clip = (name: string): Partial<Anime25DDriver> => FIGURE_FRAME_CLIPS.find(each => each.name === name)?.set ?? {}

/** What the driving is set to for `held`, over how it is made. */
export function driverOf(held: Held): Partial<Anime25DDriver> {
  return {
    headYaw: held.headYaw,
    ...ANIME25D_MOTION_ENVELOPE_PROBES.find(each => each.id === held.pose)?.driver,
    ...(held.face === 'shut' ? { lidL: 0, lidR: 0, autoBlink: false } : clip(held.face)),
    ...(held.mouth === 'rest' ? {} : clip(`mouth-${held.mouth}`)),
    hairWind: held.wind,
  }
}

/** Everything in turn: each pose, each face, each mouth. The wind is as it is set. */
export const TOUR: readonly Held[] = [
  ...POSES.slice(1).map(pose => ({ ...AT_REST, pose })),
  ...FACES.slice(1).map(face => ({ ...AT_REST, face })),
  ...MOUTHS.slice(1).map(mouth => ({ ...AT_REST, mouth })),
]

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
