// What each face sets a figure to. They are the player's clips, as the sequence frames are recorded with, and a laugh
// and a beam, which have none there. A figure made of a LivLiv character (./livliv) has the faces that were drawn
// for it; without them it frowns and droops all it can, as what little the clips ask would hardly be seen on it.

import type { Anime25DDriver, Anime25DStickerFaceMotion } from '@myriad-you/figure-player'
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

/**
 * Those that were drawn for it, by the drawing each is (./livliv/convert.ts): there is no sign or heart on such a figure.
 * The mouth stays its own. A shy and a furious one are looks (./looks.ts): they do all those do, but with the drawing's brows.
 */
const OWN_BROWS = { browLift: 0, browTilt: 0, browTiltL: 0, browTiltR: 0 }
const DRAWN: Record<string, Faces> = {
  angerMark: { angry: { anger: 1, lipCurve: -1 }, furious: OWN_BROWS },
  speechlessSweat: { sad: { speechless: 1, lipCurve: -1 } },
  lovestruckFace: { shy: { lovestruck: 1, ...OWN_BROWS } },
}
/** The faces of figures that have some of those. */
const withDrawn = new WeakSet<Faces>()
/** Whether what `name` sets is there or not, in a figure with these `faces`. */
export const isWhole = (faces: Faces, name: string): boolean => DRAWN_WHOLE.has(name) || (withDrawn.has(faces) && (name === 'anger' || name === 'speechless'))

/** Whether the figure with this `playback` has a face drawn in the place of the signs that go with it. */
export const hasDrawnFaces = (playback: object): boolean => withDrawn.has(facesOf(playback))

const STILL = {
  angerMarkScale: 1, angerMarkOffsetY: 0, angerMarkRotation: 0,
  speechlessSweatScale: 1, speechlessSweatOffsetX: 0, speechlessSweatOffsetY: 0, speechlessSweatRotation: 0,
  lovestruckFaceScale: 1,
} as const
/** `motion` of a drawn face as the figure with this `playback` can have it: a sign may throb, and no face. */
export function steadied<T extends Anime25DStickerFaceMotion | null>(playback: object, motion: T): T {
  return motion && hasDrawnFaces(playback) ? { ...motion, ...STILL } : motion
}

const STRONG: Faces = {
  angry: { anger: 1, browLift: -0.7, browTilt: 1, browTiltL: 1, browTiltR: -1, lipCurve: -1, lidL: 0.85, lidR: 0.85 },
  sad: { browLift: 0.3, browTilt: -1, browTiltL: -0.6, browTiltR: 0.6, lipCurve: -1, lidL: 0.85, lidR: 0.85, gazeY: 0.3 },
}

/** The player's clips as the figure with this `playback` makes those faces everywhere else. */
export const clipsFor = (playback: object, clips: readonly FigureFrameClip[]): FigureFrameClip[] => clips.map(clip => ({ ...clip, set: followed(playback, facesOf(playback)[clip.name] ?? clip.set) }))

const known = new WeakMap<object, Faces>()

/** The faces of the figure with this `playback`. */
export function facesOf(playback: object): Faces {
  let faces = known.get(playback)
  if (!faces) {
    const { layers } = playback as { layers?: readonly { role?: string, fade?: string | null }[] }
    const has = (role: string) => layers?.some(layer => layer.role === role) ?? false
    const made = isOfLivLiv(playback)
    const drawn = made ? Object.entries(DRAWN).flatMap(([fade, face]) => (layers?.some(layer => layer.fade === fade) ? [face] : [])) : []
    // Of any other figure the drawings by these names are eyes screwed up (> <) and a mad grin.
    const own: Faces = made ? { ...USUAL, laugh: laughOf(has('eye-squeeze'), has('mouth-maniac')), beam: beamOf(has('eye-squeeze')), ...STRONG, ...Object.assign({}, ...drawn) } : USUAL
    if (drawn.length > 0) withDrawn.add(own)
    known.set(playback, own)
    faces = own
  }
  return faces
}

/** How far a head is tilted at most in LivLiv's player, of how far it is in ours. Its hair was not drawn to go farther: it comes off the clothes. */
const TILT = 0.65
/** How much wider its eyes get, of ours. The hair over them is cut out around the lashes: farther up, the cut is seen. */
const WIDE = 0.2

/** `driver` as the figure with this `playback` can follow it. */
export function followed<T extends { headRoll?: number, eyeWide?: number }>(playback: object, driver: T): T {
  if (!(driver.headRoll || driver.eyeWide) || !isOfLivLiv(playback)) return driver
  return { ...driver, ...(driver.headRoll ? { headRoll: driver.headRoll * TILT } : {}), ...(driver.eyeWide ? { eyeWide: driver.eyeWide * WIDE } : {}) }
}
