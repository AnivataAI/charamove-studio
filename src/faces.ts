// What each face sets a figure to. They are the player's clips, as the sequence frames are recorded with, and a laugh
// and a beam, which have none there. A figure made of a LivLiv character (./livliv) frowns and droops all it can: it has not the
// faces that were drawn for it, and as little as the clips ask would hardly be seen on it.

import type { Anime25DDriver } from '@myriad-you/figure-player'
import type { FigureFrameClip } from '@myriad-you/figure-player/workbench'
import { FIGURE_FRAME_CLIPS } from '@myriad-you/figure-player/workbench'
import { isOfLivLiv } from './livliv/made.ts'

export type FaceValues = { [Name in keyof Anime25DDriver as Anime25DDriver[Name] extends number ? Name : never]?: number }
export type Faces = Readonly<Record<string, FaceValues>>

/** What is a drawing put in the place of another: it is there or not, however much of the face is asked for. */
export const DRAWN_WHOLE: ReadonlySet<string> = new Set(['eyeSqueeze', 'eyeDizzy', 'eyeCry', 'maniac', 'silly', 'lovestruck'])

/** Her own eyes shut in arcs and her own mouth open, or the ones drawn for it. */
const laughOf = (eyes: boolean, mouth: boolean): FaceValues => ({
  ...(eyes ? { eyeSqueeze: 1 } : { lidL: 0, lidR: 0, eyeSmile: 1 }),
  ...(mouth ? { maniac: 1 } : { jaw: 1, mouthWide: 0.4 }),
  lipCurve: 0.7,
  accentBlush: 0.3,
})

/** Her eyes shut in arcs over shut lips. */
const beamOf = (eyes: boolean): FaceValues => ({ ...(eyes ? { eyeSqueeze: 1 } : { lidL: 0, lidR: 0, eyeSmile: 1 }), lipCurve: 0.9 })

/** Those of a figure of which nothing is known. */
export const USUAL: Faces = {
  ...Object.fromEntries(FIGURE_FRAME_CLIPS.map(({ name, set }) => [name, set as FaceValues])),
  shut: { lidL: 0, lidR: 0 },
  laugh: laughOf(false, false),
  beam: beamOf(false),
}

const STRONG: Faces = {
  angry: { anger: 1, browLift: -0.7, browTilt: 1, browTiltL: 1, browTiltR: -1, lipCurve: -1, lidL: 0.85, lidR: 0.85 },
  sad: { browLift: 0.3, browTilt: -1, browTiltL: -0.6, browTiltR: 0.6, lipCurve: -1, lidL: 0.85, lidR: 0.85, gazeY: 0.3 },
}

/** The player's clips as the figure with this `playback` makes those faces everywhere else. */
export const clipsFor = (playback: object, clips: readonly FigureFrameClip[]): FigureFrameClip[] => clips.map(clip => ({ ...clip, set: facesOf(playback)[clip.name] ?? clip.set }))

const known = new WeakMap<object, Faces>()

/** The faces of the figure with this `playback`. */
export function facesOf(playback: object): Faces {
  let faces = known.get(playback)
  if (!faces) {
    const { layers } = playback as { layers?: readonly { role?: string }[] }
    const has = (role: string) => layers?.some(layer => layer.role === role) ?? false
    const made = isOfLivLiv(playback)
    // Of any other figure the drawings by these names are eyes screwed up (> <) and a mad grin.
    faces = made ? { ...USUAL, laugh: laughOf(has('eye-squeeze'), has('mouth-maniac')), beam: beamOf(has('eye-squeeze')), ...STRONG } : USUAL
    known.set(playback, faces)
  }
  return faces
}

/** How far a head is tilted at most in LivLiv's player, of how far it is in ours. Its hair was not drawn to go farther: it comes off the clothes. */
const TILT = 0.65

/** `driver` as the figure with this `playback` can follow it. */
export function followed<T extends { headRoll?: number }>(playback: object, driver: T): T {
  return driver.headRoll && isOfLivLiv(playback) ? { ...driver, headRoll: driver.headRoll * TILT } : driver
}
