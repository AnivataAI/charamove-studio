// A film: a figure, what is heard and what stands behind her, and what she does when, as data.
// What she does is segments on fixed rows, their times in seconds; what changes within one is set at moments of it. It is
// kept as one file (animation.json, src-tauri/src/animations.rs): a newer format is refused there,
// and what this one does not know of its own format is carried through as it was read.

import type { Beats } from './beats.ts'
import type { Changes, Placed } from './changing.ts'
import type { Covers } from './covers.ts'
import type { Recording } from './recording.ts'
import type { CharacterFrom } from '../livliv/about.ts'
import type { TogglesAndFeel } from '../livliv/toggles.ts'
import type { SceneValues } from '../scenes/params.ts'
import type { Shift, Via, Way as FaceWay } from '../shifts.ts'
import { sanitizeFrom } from '../livliv/about.ts'
import { FEEL_MOST, FEELS, MOST_TOGGLES, OWN_ID, ownId, tidyLivLiv } from '../livliv/toggles.ts'
import { isKeyed } from '../scenes/keys.js'
import { isPart, PART_WORDS } from '../scenes/parts.ts'
import { isPlace } from '../scenes/places.js'
import { LIGHTS } from '../looking.ts'
import { isLook, lives, LOOKS, SIGNS } from '../looks.ts'
import { ACTS, isAct, isAdded } from '../livliv/acts.ts'
import { isOnce, ONCE } from '../moves.ts'
import { wrongValues } from '../scenes/params.ts'
import { hasPlaces, sums, usesOf } from '../scenes/uses.ts'
import { SHIFTS, turnsAt, VIAS } from '../shifts.ts'
import { CHANGING, changesAfter, FIGURE_SIZES, wrongChanges, wrongPlace } from './changing.ts'
import { wrongCovers } from './covers.ts'
import { cutsIn } from './cuts.ts'
import { MOUTH_SHAPES } from './mouthShapes.ts'
import { isFiner, wrongMotion } from './motion.ts'
import { beatsIn } from './pulse.ts'
import { wrongRecording } from './recording.ts'

export const FORMAT = 'myriad-animation'
/** The newest there is. A film is of the first until there is something in it that the first does not know: captions, then shots, then videos, then lines of dialogue, then lettering, then a LivLiv character, then a curve of one's own, then a laugh, then a Catchlight character, then what was recorded of a face, then more than one figure, or when each is seen, then a scene drawn by code, then one that works on the picture, then a shot that leans, is held by hand or has depth, then a scene that is for one figure alone, then what is set of one and changes as it goes on, then captions that keep off faces, then the parts of the figures, then a beam and a mouth of another size, then a shot of one alone, then a picture that lies somewhere or what changes as it goes on, then a wink and moves of one part that go on together, then moves written control by control, then sounds beside the voice and the music, then one brow raised by itself and how a hand waves, then the looks that live and the signs beside a head, then the small moves done once, then curves of more controls, then the halves of a shot that go on as one, then the moves of LivLiv’s player, then words in Korean, then LivLiv's own faces, toggles and feel, then mid-timeline toggle switches. */
export const VERSION = 40
const OLDEST = 1
const KNOWN_SINCE: Partial<Record<Row, number>> = { caption: 2, camera: 3 }
/** The version that knows of lines of dialogue. */
export const LINES_SINCE = 5
/** And that of captions as lettering. */
export const LETTERING_SINCE = 6
/** And that of LivLiv's characters. */
export const LIVLIV_SINCE = 7
/** And that of moves that come by a curve. */
export const CURVE_SINCE = 8
const LAUGH_SINCE = 9
/** And that of a Catchlight character. */
export const CATCHLIGHT_SINCE = 10
/** And that of what was recorded of a face. */
const RECORDED_SINCE = 11
/** And that of more than one figure, and of when each is seen. */
export const CAST_SINCE = 12
/** And that of a place of its own for one time that a figure is seen. */
const VISITS_SINCE = 13
/** And that of the ways one comes on screen and goes off it. */
const WAYS_SINCE = 14
/** And that of scenes drawn by code. */
export const CODE_SINCE = 15
const RISE_SINCE = 15
/** And that of one that works on the picture under it. */
const EFFECTS_SINCE = 16
/** And that of how what is drawn lies over what is under it. */
const LAID_SINCE = 16
/** And that of a film with a plan. */
export const PLAN_SINCE = 16
/** And that of what a shot does besides being near something (lens.ts). */
const LENS_SINCE = 17
/** And that of a scene for one figure alone, or that is given each of them. */
const ONLY_SINCE = 18
/** And that of what is set of a scene and changes as it goes on. */
const KEYS_SINCE = 19
/** And that of a place in the picture that is set of a scene. */
const PLACES_SINCE = 20
/** And that of captions that keep off faces. */
export const ASIDE_SINCE = 21
/** And that of the parts of the figures: a scene that is given them, or what is seen on one alone. */
const PARTS_SINCE = 22
/** And that of a beam. */
const BEAM_SINCE = 23
/** And that of a shot that has no one but whom it is of. */
export const ALONE_SINCE = 24
/** And that of a picture that lies somewhere, or before everyone, and of what changes as it goes on. */
const PLACED_SINCE = 25
/** And that of a wink, and of a move that goes on together with another of its part. */
export const TOGETHER_SINCE = 26
/** And that of what she does control by control. */
const MOTION_SINCE = 27
/** And that of a sound beside the voice and the music. */
const SOUND_EFFECT_SINCE = 28
/** And that of one brow raised by itself, and of how fast and how far a hand waves. */
const WAVE_SINCE = 29
/** And that of a video that goes slower, faster or not at all, and of one that passes over into its beginning. */
const PACE_SINCE = 30
/** And of what of a backdrop stands before the figures, of one made darker, and of a film that comes from a colour and goes into one. */
export const COVERS_SINCE = 31
/** And that of captions whose phrases have places of their own, that come as they are sung, or lie behind her, and of what they mean in one place. */
const ARRANGED_SINCE = 32
/** And that of the looks beside the plain faces, and of the signs (../looks.ts). */
export const LOOKS_SINCE = 33
/** And that of the small moves done once, and of how she gets from one face to the next (../moves.ts, ../shifts.ts). */
export const MOVES_SINCE = 34
/** And that of what curves move beside what they did at first (./motion.ts). */
export const FINER_SINCE = 35
/** And that of a shot cut in two whose halves go on as the one they were (./camera.ts). */
export const HALVES_SINCE = 36
/** And that of the moves LivLiv's player has of its own (../livliv/acts.ts). */
export const ACTS_SINCE = 37
/** And that of words that are Korean. */
export const KOREAN_SINCE = 38
/** And that of a LivLiv character's own faces, toggles and movement feel (../livliv/toggles.ts). */
export const LIVLIV_OWN_SINCE = 39
/** And that of one of its toggles that is put on or taken off as the film goes on. */
export const LIVLIV_TOGGLE_SINCE = 40
/** And that of a mouth that opens less or more than usual. */
export const MOUTH_SIZE_SINCE = 23
/** How much less and how much more it may. */
export const MOUTH_SIZES = [0.5, 1.5] as const
export const sceneSince = ({ code }: Scene): number => (usesOf(code).includes('parts') ? PARTS_SINCE : hasPlaces(code) ? PLACES_SINCE : sums(code) ? KEYS_SINCE : usesOf(code).includes('each') ? ONLY_SINCE : usesOf(code).length > 0 ? EFFECTS_SINCE : CODE_SINCE)
/** The version that knows one to stand so. */
export const standSince = ({ x, y, size, angle, flip }: Film['stand']): number => (angle || flip || !within(x, -1, 2) || !within(y, 0, 3) || size < 0.1 ? PLACED_SINCE : OLDEST)
/** The version that knows captions to look so. */
const isNew = ({ arrange, vertical, comes, behind, below }: Partial<Captions>) => [arrange, vertical, comes, behind, below].some(each => each !== undefined)
export const captionsSince = (captions: Captions | undefined): number => (!captions ? OLDEST : isNew(captions) ? ARRANGED_SINCE : captions.edgeColour || captions.back || captions.weight !== undefined || captions.spacing !== undefined || !['sans', 'serif'].includes(captions.font) || captions.size > 0.2 ? PLACED_SINCE : captions.aside ? ASIDE_SINCE : OLDEST)
/** The version that knows what is on `row`. */
export const versionFor = ({ row, part, kind, amount, curve, who, stand, enter, leave, layer, opacity, blend, mask, only, values, move, cut, lights, alone, place, keys, look, together, rate, reach, overlap, covers, dim, shift, whole, ...more }: { row: Row, part?: Part, whole?: Segment['whole'], shift?: Shift, covers?: Covers, dim?: number, overlap?: number, rate?: number, reach?: number, together?: boolean, place?: Placed, keys?: Changes, look?: Segment['look'], alone?: boolean, only?: string, values?: SceneValues, cut?: string, lights?: number, move?: Move, roll?: number, turn?: number, depth?: number, hand?: number, beat?: number, kind?: string, amount?: number, curve?: Curve, who?: string, stand?: Film['stand'], enter?: Way, leave?: Way, layer?: number, opacity?: number, blend?: Blend, mask?: string }): number => (row === 'her' && part === 'toggle' ? LIVLIV_TOGGLE_SINCE : row === 'her' && kind !== undefined && ownId(kind) !== null ? LIVLIV_OWN_SINCE : row === 'her' && isAct(kind) ? ACTS_SINCE : whole ? HALVES_SINCE : kind === 'curves' && isFiner(values) ? FINER_SINCE : row === 'her' && (shift || isOnce(kind)) ? MOVES_SINCE : row === 'her' && kind !== undefined && isLook(kind) ? LOOKS_SINCE : row === 'caption' && look && isNew(look) ? ARRANGED_SINCE : covers || dim !== undefined || keys?.dim ? COVERS_SINCE : overlap !== undefined || (kind === 'video' && rate !== undefined) ? PACE_SINCE : rate !== undefined || reach !== undefined || kind === 'brow-left' || kind === 'brow-right' || (kind === 'curves' && ('browLeft' in (values ?? {}) || 'browRight' in (values ?? {}))) ? WAVE_SINCE : kind === 'effect' ? SOUND_EFFECT_SINCE : kind === 'curves' ? MOTION_SINCE : together || (row === 'her' && isWink(kind)) ? TOGETHER_SINCE : place || keys || look || (stand && standSince(stand) > OLDEST) || (row === 'show' && opacity !== undefined) || (row === 'front' && (kind === 'picture' || kind === 'video')) ? PLACED_SINCE : alone ? ALONE_SINCE : row === 'her' && kind === 'beam' ? BEAM_SINCE : isPart(mask) ? PARTS_SINCE : Object.values(values ?? {}).some(value => isPlace(isKeyed(value) ? value[0]?.value : value)) ? PLACES_SINCE : Object.values(values ?? {}).some(isKeyed) ? KEYS_SINCE : only ? ONLY_SINCE : isLens({ move, ...more }) || cut || lights || (row === 'her' && kind === 'open') ? LENS_SINCE : layer !== undefined || opacity !== undefined || blend || mask ? LAID_SINCE : kind === 'code' || row === 'front' ? CODE_SINCE : rises(kind) && amount! > 1 ? RISE_SINCE : enter || leave ? WAYS_SINCE : stand ? VISITS_SINCE : row === 'show' || who !== undefined ? CAST_SINCE : kind === 'recorded' ? RECORDED_SINCE : row === 'her' && kind === 'laugh' ? LAUGH_SINCE : curve ? CURVE_SINCE : kind === 'video' ? 4 : KNOWN_SINCE[row] ?? OLDEST)

/** The rows of the timeline, top to bottom; `show` is when a figure is seen, `front` what is before them all, under the words. */
export const ROWS = ['camera', 'show', 'her', 'mouth', 'caption', 'front', 'backdrop', 'sound'] as const
export type Row = (typeof ROWS)[number]

/** What of her a segment moves: those of different parts go on at once, those of one part pass into each other. */
export const PARTS = ['performance', 'head', 'body', 'face', 'gaze', 'motion', 'gesture', 'light', 'toggle'] as const
export type Part = (typeof PARTS)[number]

/** What each part can do. */
export const KINDS = {
  // Of head, face and gaze at once, as someone did it in a video.
  performance: ['recorded'],
  head: ['turn-left', 'turn-right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right', 'tilt-left', 'tilt-right', 'nod', 'shake'],
  body: ['lean-left', 'lean-right', 'forward', 'back', 'rise', 'sink', 'sway', ...ONCE, ...ACTS],
  face: ['smile', 'beam', 'laugh', 'angry', 'sad', 'surprised', 'blush', 'shut', 'blink', 'open', 'wink-left', 'wink-right', 'brow-left', 'brow-right', ...LOOKS],
  gaze: ['left', 'right', 'up', 'down'],
  // Whatever of these its values name, as they go on (motion.ts).
  motion: ['curves'],
  gesture: ['wave', 'point', 'chest', 'chin'],
  light: [...LIGHTS.filter(light => light !== 'off'), 'wind'],
  // A LivLiv character's own (../livliv/toggles.ts: ownKind), each in a lane of its own.
  toggle: [],
} as const satisfies Record<Part, readonly string[]>

/** What stands on the other rows. */
export const SOUNDS = ['voice', 'backing', 'effect'] as const
/** What stands behind her. */
export const BACKDROPS = ['picture', 'video', 'text', 'code'] as const
/** And before her, under the words. */
export const FRONTS = BACKDROPS

/** How much of her a shot is of, each nearer than the one before; `whole` is the picture as it is. */
export const FRAMINGS = ['whole', 'waist', 'bust', 'close'] as const
/** How the picture goes on moving in a shot: nearer, farther, to a side, or around whom it is of, who stays where they are as what stands behind goes by. */
export const MOVES = ['in', 'out', 'left', 'right', 'up', 'down', 'around-left', 'around-right'] as const
export type Move = (typeof MOVES)[number]
/** Where one comes in from, and goes off to: an edge of what is seen, or none, growing where they stand. */
export const WAYS = ['left', 'right', 'below', 'above', 'pop'] as const
export type Way = (typeof WAYS)[number]

/** The rows of what is drawn in layers: behind everyone, and before them. */
export const LAID = ['backdrop', 'front'] as const
export const isLaid = (row: string): row is (typeof LAID)[number] => LAID.includes(row as never)
/** How the colours of one go with those under it; laid over them as it is, when it is not said. */
export const BLENDS = ['overlay', 'soft-light', 'screen', 'add', 'multiply'] as const
export type Blend = (typeof BLENDS)[number]
/** Where one before them is seen: on the figures alone, everywhere but on them, or on one part of them. */
export const MASKS = ['figures', 'around', ...PART_WORDS] as const
export const isByFigures = (mask: string | undefined): mask is (typeof MASKS)[number] => MASKS.includes(mask as never)
/** The highest layer there is. */
export const MOST_LAYERS = 100

export type Ease = 'soft' | 'crisp' | 'even'
/** Two points a curve from 0, 0 to 1, 1 goes by, x1, y1, x2, y2 (a cubic Bézier): x is time, 0 to 1; y how much is there, −0.5 to 1.5. */
export type Curve = readonly [number, number, number, number]
/** What comes by one, where it is given. */
export const CURVED: readonly (Part | undefined)[] = ['head', 'body', 'face', 'gaze', 'motion']
export type Side = 'L' | 'R' | 'both'
/** Who made a segment as it is. */
export type Source = 'auto' | 'hand' | 'agent'

export interface Segment {
  id: string
  row: Row
  /** On the rows show, her and mouth, of a voice and of a caption: whose it is; of a shot: whom it is near to. Nothing for the first figure (cast.ts). */
  who?: string
  /** On the row show: where they stand for that time, instead of where they stand in the film. */
  stand?: Film['stand']
  /** On the row show: how they come while `fadeIn` lasts, and go while `fadeOut` does; fading, when it is not said. */
  enter?: Way
  leave?: Way
  /** On her row: what of her it moves. */
  part?: Part
  /** What it does: one of its part's, a mouth shape, a sound's role, how near a shot is, `line`, `picture`, `video`, `code` or `on`. */
  kind: string
  start: number
  duration: number
  /** When it is at its fullest, seconds from its start: a nod at its lowest, a hand up. */
  peak?: number
  /** How far, 0 to 1; of what was recorded up to 2, 1 as it was. */
  amount: number
  side?: Side
  fadeIn?: number
  fadeOut?: number
  ease?: Ease
  /** Instead of `ease`. */
  curve?: Curve
  /** Of a face: how she gets to it from the one before, in place of `ease`; `fadeIn` is then how long all of it takes. And what she passes through on the way. */
  shift?: Shift
  via?: Via
  /** How often, for what goes to and fro. */
  repeat?: number
  /** Of a hand that waves: how fast and how far, 1 as it does by itself. `rate` also of a video: 0 stands still. */
  rate?: number
  reach?: number
  /** Of a video that begins again: over how many seconds its end passes into its beginning. */
  overlap?: number
  /** After its end: back to rest, or held until the next of its part. */
  then?: 'back' | 'hold'
  /** Of a move of head, body, face or gaze: it is added to what else her part does then, and does not take its place. */
  together?: boolean
  /** She is in it from its first moment, or it is gone from its end on: nothing of her passes over, as from one take to another. */
  cut?: 'in' | 'out' | 'both'
  source: Source
  /** Not touched when a first draft is made again. */
  locked?: boolean
  /** The sound, picture or video, and how far into a sound or a video it begins. */
  media?: string
  into?: number
  /** What draws it, one of the film's scenes; `into` is how far into that this begins. */
  scene?: string
  /** What is set of it, by the names it has for that; the others are as it says itself. */
  values?: SceneValues
  /** On the rows backdrop and front: the higher lies over the lower, 0 when it is not said; of those alike, the one that begins later. */
  layer?: number
  /** How much of it there is, 0 to 1; all of it when it is not said. */
  opacity?: number
  /** Of a picture or a video: where it lies; it fills the frame, when it is not said. */
  place?: Placed
  /** What is another as it goes on, at moments counted from `start` (changing.ts): in place of what is said of it otherwise. */
  keys?: Changes
  /** Of a picture or a video behind the figures: how much its light is on them, 0 to 1; none when it is not said. */
  lights?: number
  blend?: Blend
  /** On these rows and show: how dark it is made, or they are, 0 to 1; as it is, when it is not said. */
  dim?: number
  /** On the row backdrop: what of it stands before the figures (covers.ts); nothing, when it is not said. */
  covers?: Covers
  /** How dark their shadow is on that, right where they go behind it, 0 to 1; none, when it is not said. */
  contact?: number
  /** Where it is seen: by the figures (MASKS), or where one of the film's pictures, called by its id, is light. */
  mask?: string
  /** On the row front: the id of the one figure it is for (`idOf`); it is for everyone, when it is not said. */
  only?: string
  /** What was recorded, one of the film's; of it and of a look that lives `into` is how far into it this begins. */
  recording?: string
  /** Of what was recorded: whose mouth it is where something is said. `own`: the one recorded; else the voice shapes it. */
  mouth?: 'own'
  /** Of a shot: how it moves, as far as `amount`; none stands still. */
  move?: Move
  /** Of a shot: how much nearer than its kind it is, and how far aside of it, in shares of what is seen. */
  zoom?: number
  x?: number
  y?: number
  /** Of a shot: the picture leans so many degrees clockwise, and so many more by its end; how much farther away than whom it is of what stands behind is, 0 to 1; how much it is held by hand, and comes nearer with each beat, 0 to 1 (lens.ts). */
  roll?: number
  turn?: number
  depth?: number
  hand?: number
  beat?: number
  /** Of a shot nearer than the whole: the others are not in it. */
  alone?: boolean
  /** Of one that goes around: where what stands behind begins, −1 to 1, where it is not as far aside as it goes to the other side. */
  slide?: number
  /** By itself, of one half of a shot cut in two: how far that leaned at most, degrees. */
  leans?: number
  /** By itself, of one half of a shot cut in two: how long (s) that went on before it, and goes on after it; and, cut while that came over, how much longer it does so. It moves as that did, not as one of its own. */
  whole?: { before: number, after: number, coming?: number }
  /** A sound's loudness, 0 to 2. */
  gain?: number
  /** On the mouth row: what is said there, as it was written. Of a caption: what is seen. Of a line of dialogue: what is said in it. */
  text?: string
  /** Of a line of dialogue: what its file is called, without its ending. */
  name?: string
  /** And whole: two files may be one sound. */
  file?: string
  /** And what the text file beside it said, when it was last put in: what is said may be otherwise since. */
  told?: string
  /** Of a caption: what it means in another language, smaller under it. */
  under?: string
  /** Of a caption as lettering: which of its designs, how it is laid out, and whether it is one that matters. */
  take?: number
  layout?: string
  strong?: boolean
  /** Of a caption made by itself and changed since: what it said, and when, to know its line again. */
  of?: { text: string, start: number }
  /** Of a text: how it looks. Of a caption: what of it is otherwise than of all of them, where it stands and how large it is among it. */
  look?: Partial<Look & Pick<Captions, 'x' | 'y' | 'size' | 'aside' | 'arrange' | 'comes' | 'behind'>>
}

export interface Media {
  /** Its content's SHA-256: what it is kept under. */
  hash: string
  /** Its file's ending, without the dot. */
  ext: string
  name: string
  kind: 'sound' | 'picture' | 'video'
  bytes: number
  seconds?: number
  width?: number
  height?: number
  /** Of music: its beats, seconds into it; null where none were to be sure of, nothing where it was not listened to. */
  beats?: Beats | null
}

/** A program that draws a part of the film (../scenes/): what it is called, and its text. */
export interface Scene {
  name: string
  code: string
}
/** The most letters of one, and how many a film has. */
export const MOST_CODE = 200_000
export const MOST_SCENES = 200
/** What is wrong with `scene`, or null. */
export function wrongScene(scene: unknown): string | null {
  return isObject(scene) && typeof scene.name === 'string' && scene.name.length <= 100 && typeof scene.code === 'string' && scene.code.trim() !== '' && scene.code.length <= MOST_CODE
    ? null : `a scene must be a name of up to 100 letters and code of 1 to ${MOST_CODE}`
}

/** The languages the mouth is shaped by the words of. */
export const LANGUAGES = ['ja', 'zh', 'en', 'ko'] as const
/** What is said or sung, to shape the mouth by. */
export interface Words {
  text: string
  language: (typeof LANGUAGES)[number]
  /** How words are read where it is not as usual, by how they are written. */
  readings?: Record<string, string>
}

/** How the words that are seen look, all alike. */
/** How letters look: those of the captions, or of a text in the picture. */
export interface Look {
  /** `sans`, `serif`, or what a font on this computer is called: where it is not, it is as `sans`. */
  font: string
  colour: string
  edge: 'outline' | 'shadow' | 'none'
  /** Of the outline or the shadow; light around dark letters and dark around light ones, when it is not said. */
  edgeColour?: string
  /** How thick the letters are, 100 to 900. */
  weight?: number
  /** How much farther from each other they are, by their size. */
  spacing?: number
  /** What is laid under them, #rrggbb, or #rrggbbaa for one seen through. */
  back?: string
  /** Of a text: to which side its rows are, and whether it is written down in columns, from the right. */
  align?: (typeof ALIGNS)[number]
  vertical?: boolean
}
export const ALIGNS = ['left', 'middle', 'right'] as const

/** Where a caption's phrases are: all in one block; each on a row of its own; each a step farther; the first large and the rest small; or half of them on either side of her. */
export const ARRANGES = ['block', 'rows', 'steps', 'big', 'sides'] as const
/** Whether it is there at once, or letter by letter as it is sung. */
export const COMINGS = ['whole', 'sung'] as const

export interface Captions extends Omit<Look, 'align'> {
  /** Where they stand: 0 left and top, 1 right and foot, of the room they leave. */
  x: number
  y: number
  /** How large, by the frame's shorter side. */
  size: number
  /** One that would lie over a face is above or below it. */
  aside?: boolean
  /** How its phrases lie: one with places of its own is seen beside others for as long as it lasts. */
  arrange?: (typeof ARRANGES)[number]
  comes?: (typeof COMINGS)[number]
  /** It is behind whoever is there, over what stands behind them. */
  behind?: boolean
  /** What each means in another language is here, all of them in one place, and not under what is said. */
  below?: { x: number, y: number, size: number }
  /** All of them were taken out: none is made by itself any more. */
  out?: true
}

/** Which way its designs go; `free` is any. */
export const DIRECTIONS = ['free', 'lyricpv', 'kinetic', 'wa', 'horror', 'pop', 'ballad'] as const
/** Where the lettering is: beside her, behind her, or before her. */
export const LETTERED = ['sides', 'behind', 'front'] as const

/** The captions as moving lettering (lettering.ts). */
export interface Lettering {
  direction: (typeof DIRECTIONS)[number]
  /** Which of its designs. */
  take: number
  place: (typeof LETTERED)[number]
  /** How much goes on, 0 to 1 with 0.5 as designed. */
  much: number
  /** Another style than the design's own. */
  style?: string
  colours?: { ground: string, text: string, accent: string }
}

export const usualLettering: Lettering = { direction: 'free', take: 1, place: 'sides', much: 0.5 }
const isKey = (value: unknown): value is string => typeof value === 'string' && /^\w{1,40}$/.test(value)
const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
/** What is wrong with `lettering`, or null. */
export function wrongLettering({ direction, take, place, much, style, colours }: Lettering): string | null {
  return DIRECTIONS.includes(direction) && Number.isInteger(take) && within(take, 1, 1e6) && LETTERED.includes(place) && within(much, 0, 1) && (style === undefined || isKey(style)) && (colours === undefined || (isObject(colours) && isColour(colours.ground) && isColour(colours.text) && isColour(colours.accent)))
    ? null : `lettering must be direction one of ${DIRECTIONS.join(', ')}, take a whole number from 1, place one of ${LETTERED.join(', ')}, much 0 to 1, style the name of one, colours ground, text and accent as #rrggbb`
}

/** How they look to begin with: at the foot, higher in a tall frame, where a phone has its own things there. */
export const usualCaptions = ({ width, height }: { width: number, height: number }): Captions => ({ x: 0.5, y: height > width * 1.2 ? 0.84 : 1, size: 0.06, font: 'sans', colour: '#ffffff', edge: 'outline' })

/** Whether a caption's phrases have places of their own: it is seen beside others then, for as long as it lasts. */
export function isArranged({ captions }: { captions?: Captions }, { look }: Pick<Segment, 'look'>): boolean {
  const { arrange = 'block', vertical = false } = { ...captions, ...look }
  return arrange !== 'block' || vertical
}

/** Where what they mean goes to begin with, when it has a place of its own. */
export const usualBelow = { x: 0.5, y: 1, size: 0.036 }
/** And those of a film that has none yet. */
export const firstCaptions = (frame: { width: number, height: number }): Captions => ({ ...usualCaptions(frame), aside: true })

/** What is wrong with `captions`, or null. */
export function wrongCaptions({ x, y, size, aside = false, arrange = 'block', comes = 'whole', behind = false, vertical = false, below, out: _, ...look }: Captions): string | null {
  if (!look.font || !look.colour || !look.edge) return 'captions have a font, a colour and an edge'
  if (!ARRANGES.includes(arrange) || !COMINGS.includes(comes) || typeof behind !== 'boolean' || typeof vertical !== 'boolean') return `arrange must be ${ARRANGES.join(', ')}, comes ${COMINGS.join(' or ')}, vertical and behind true or false`
  if (below !== undefined && !(isObject(below) && Object.keys(below).every(name => ['x', 'y', 'size'].includes(name)) && within(below.x, 0, 1) && within(below.y, 0, 1) && within(below.size, ...CAPTION_SIZES))) return `below must be x and y 0 to 1, size ${CAPTION_SIZES.join(' to ')}`
  return wrongLook(look, false) ?? (within(x, 0, 1) && within(y, 0, 1) && within(size, ...CAPTION_SIZES) && typeof aside === 'boolean' ? null : `captions must be x and y 0 to 1, size ${CAPTION_SIZES.join(' to ')}, aside true or false`)
}
const CAPTION_NAMES = ['x', 'y', 'size', 'aside', 'font', 'colour', 'edge', 'edgeColour', 'weight', 'spacing', 'back', 'arrange', 'vertical', 'comes', 'behind', 'below'] as const
/** Between which captions are large, by the frame's shorter side. */
const CAPTION_SIZES = [0.02, 0.4] as const

const isSeenThrough = (value: unknown) => typeof value === 'string' && /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)
/** What is wrong with how letters look, or null; `ofText`: of a text, not of captions. */
function wrongLook(look: Partial<Look>, ofText: boolean): string | null {
  const { font = 'sans', colour = '#ffffff', edge = 'none', edgeColour, weight = 400, spacing = 0, back, align, vertical, ...more } = look
  if (Object.keys(more).length > 0) return `a look has no ${Object.keys(more).join(', ')}`
  if (typeof font !== 'string' || !/^[^"\\;{}\p{Cc}]{1,80}$/u.test(font)) return 'font must be sans, serif, or what a font is called, 1 to 80 letters'
  if (!isColour(colour) || (edgeColour !== undefined && !isColour(edgeColour))) return 'colour and edgeColour must be #rrggbb'
  if (back !== undefined && back !== '' && !isSeenThrough(back)) return 'back must be #rrggbb or #rrggbbaa, or empty for none'
  if (!['outline', 'shadow', 'none'].includes(edge)) return 'edge must be outline, shadow or none'
  if (!within(weight, 100, 900)) return 'weight must be 100 to 900'
  if (!within(spacing, -0.5, 5)) return 'spacing must be −0.5 to 5'
  if (!ofText && align !== undefined) return 'align is for the kind text only'
  if (align !== undefined && !ALIGNS.includes(align)) return `align must be ${ALIGNS.join(', ')}`
  return vertical === undefined || typeof vertical === 'boolean' ? null : 'vertical must be true or false'
}

/**
 * What makes a film an action: she alone, on nothing, for a game to play as sequence frames. It is one from its
 * beginning or never.
 */
export interface Action {
  /** What a game calls it, and its frames' folder: lower-case letters, digits and -. */
  clip: string
  /** Its end leads back to its beginning; else it goes from rest to where it stays. */
  loop: boolean
  /** It is written as a sprite sheet, not as a picture for each frame. */
  sheet?: boolean
  /** What goes to the game with it, as sheets of one size: ready actions by their clips, the user's own by their ids. */
  with?: readonly string[]
  /** It is lines of dialogue (lines.ts), a voice for each, one after another; and each is an action of its own to a game. */
  lines?: Lines
}

/** What lines of dialogue can be written as: when the mouth has which shape, that with sheets, or with a picture for each frame. */
export const WRITTEN = ['cues', 'sheet', 'frames'] as const

export interface Lines {
  language: Words['language']
  /** As those of a film's words. */
  readings?: Record<string, string>
  writes: (typeof WRITTEN)[number]
}

/** What the first figure is called where one is named; it is never written in a film. */
export const FIRST = 'c1'
/** How many figures a film has at most. */
export const MOST_CAST = 6

/** One beside the first. */
export interface Other {
  id: string
  figure: NonNullable<Film['figure']>
  stand: Film['stand']
  seed: number
  draft?: Film['draft']
  /** What is said in a voice of their own. */
  words?: Words
}

/** Over how many seconds it comes and goes, and the colour. */
export interface Fades { in?: number, out?: number, colour?: string }
/** What is wrong with `fades`, or null. */
export const wrongFades = (fades: unknown): string | null =>
  isObject(fades) && Object.keys(fades).every(name => ['in', 'out', 'colour'].includes(name)) && [fades.in, fades.out].every(each => each === undefined || within(each, 0, MOST_FADE)) && (fades.colour === undefined || isColour(fades.colour)) ? null
    : `fades must be in and out 0 to ${MOST_FADE} seconds, colour #rrggbb`
export const MOST_FADE = 30
/** `fades` without what is as usual; undefined where there is none. */
export const tidyFades = ({ in: into, out, colour }: Fades): Fades | undefined => (into || out ? { ...(into ? { in: into } : {}), ...(out ? { out } : {}), ...(colour && colour !== '#000000' ? { colour } : {}) } : undefined)

/** See Film. */
export const GIVEN = Symbol('given')

/** What falls on LivLiv characters in a film: light (enabled on new films) and later wind. Old films omit this so their picture stays unchanged. */
export const FALLS = ['light', 'wind'] as const
export type Fall = (typeof FALLS)[number]

/** What is wrong with `falls`, or null. */
export const wrongFalls = (falls: unknown): string | null =>
  Array.isArray(falls) && falls.every(each => typeof each === 'string' && FALLS.includes(each as Fall)) && new Set(falls).size === falls.length ? null
    : `falls must be unique entries of ${FALLS.join(', ')}`

/** Whether light falls on LivLiv characters in `film`. */
export const lightsLivLiv = (film: Pick<Film, 'falls'> | null | undefined): boolean => Boolean(film?.falls?.includes('light'))
/** What falls on them in `film` once light does, or does not any more. */
export const fallsWith = ({ falls = [] }: Pick<Film, 'falls'>, light: boolean): Fall[] => FALLS.filter(each => (each === 'light' ? light : falls.includes(each)))
/** Whether the light of `film` does not fall on `figure`, though it could. */
export const isUnlit = (film: Pick<Film, 'falls'>, figure: Film['figure'] | undefined): boolean => figure?.kind === 'livliv' && !lightsLivLiv(film)

export interface Film {
  format: typeof FORMAT
  version: number
  id: string
  name: string
  seconds: number
  frame: { width: number, height: number, fps: number, background: string }
  /** Decides her blinks and how she sways. */
  seed: number
  /** The figure, as she was then: `package` is that version of her. A character's of others' (../characters.ts) is its file's SHA-256. */
  figure: { key: string, package: string, name: string, kind?: 'livliv' | 'catchlight', from?: CharacterFrom, livliv?: TogglesAndFeel } | null
  /** Where she stands: her canvas's middle across and bottom down the frame, 0 to 1, and its height by the frame's. */
  /** Their middle and foot in shares of the frame, their height in heights of it; turned clockwise by `angle` degrees about their middle, and as in a mirror. */
  stand: { x: number, y: number, size: number, angle?: number, flip?: boolean }
  /** Who is there besides, and who stands before whom, by their ids, the farthest back first (cast.ts). */
  others?: readonly Other[]
  order?: readonly string[]
  media: Record<string, Media>
  recordings?: Record<string, Recording>
  scenes?: Record<string, Scene>
  words?: Words
  /** How the first draft is made: how much she moves, 0 to 2 with 1 as usual, and which of its drafts. */
  draft?: { lively: number, take: number }
  /** The letters a scene is given (f.lines) are timed as the captions that come as they are sung are. A film made before that says nothing until its words are put in anew: its scenes stay as they were. */
  letters?: 'heard'
  /** Which environmental effects fall on LivLiv characters in this film; omitted on older films so their output stays pixel-identical. */
  falls?: readonly Fall[]
  /** The mouth's times moved as a whole, seconds. */
  mouthShift?: number
  /** How far it opens, of how far it usually does: MOUTH_SIZES. */
  mouthSize?: number
  action?: Action
  captions?: Captions
  lettering?: Lettering
  /** All of the picture, words too, comes from a colour and goes into it. */
  fades?: Fades
  /** True once all shots were taken out: none is made by itself any more. A film drafted before there were any says nothing. */
  noShots?: boolean
  /** What an AI would make of it, laid before the user (plan.ts). */
  plan?: Plan
  segments: Segment[]
  /** Ids that are given already, of a film as it would be (plan.ts): of what of the film is not in it. It goes with what is made of that one, and is not written down. */
  [GIVEN]?: ReadonlySet<string>
}

/** A part of the song in a plan. */
export interface PlanPart {
  id: string
  from: number
  to: number
  /** What part of the song it is: verse, chorus. */
  name?: string
  /** What is seen, and why. */
  picture: string
  why?: string
  /** When it is shown best, seconds; its middle when it is not said. */
  at?: number
  /** On which rows it is otherwise than the film, and what else the film had there when it was last worked on: each by its id, in a word. */
  rows?: readonly string[]
  stood?: Readonly<Record<string, string>>
  /** False: the user leaves it out. How the film stands there: they take it although they changed it since. */
  take?: false | string
}

export interface Plan {
  title: string
  /** In a sentence, what the film is about. */
  idea?: string
  /** One after another. */
  parts: PlanPart[]
  /** The segments that are otherwise than the film's, or are new; the ids of the film's that are not in it; and the scenes the film has not. */
  put: Segment[]
  gone: string[]
  /** How those of the film's were when they were last worked on here. */
  were?: Readonly<Record<string, Known>>
  scenes?: Record<string, Scene>
}

/** A segment of the film as it was once: where, and all of it in a word. */
export interface Known { start: number, duration: number, sum: string }

/** The longest a film is, seconds, and the shortest a segment. */
export const LONGEST = 20 * 60
export const SHORTEST = 0.04
export const MOST_SEGMENTS = 20000
/** Frames a second there may be; in a loop, those that come out whole on her breath. */
export const FRAME_RATES = [10, 20, 24, 25, 30, 60]
/** How many actions go with one. */
export const MOST_WITH = 60
/** One breath of hers, seconds. A loop is whole breaths, or its ends would not meet. */
export const BREATH = 3.4
/** The longest an action is, seconds: each second is up to 60 pictures. */
export const LONGEST_ACTION = 60

/** So many seconds as whole breaths, one at least. */
export const inBreaths = (seconds: number) => Math.round(Math.min(Math.floor(LONGEST_ACTION / BREATH), Math.max(1, Math.round(seconds / BREATH))) * BREATH * 1000) / 1000

/** Whether a game can call an action so: also a folder's name on every system. */
export const isClip = (clip: unknown): clip is string => typeof clip === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(clip) && !/^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(clip)

const isWith = (value: unknown): value is readonly string[] => Array.isArray(value) && value.length <= MOST_WITH && new Set(value).size === value.length && value.every(isClip)

const LINES_WRONG = `action.lines must be language ${LANGUAGES.join(', ')}, writes one of ${WRITTEN.join(', ')}, and readings: words, each with how it is said`
const isLines = (value: unknown): value is Lines => isObject(value) && LANGUAGES.includes(value.language as never) && WRITTEN.includes(value.writes as never)
  && (value.readings === undefined || (isObject(value.readings) && Object.values(value.readings).every(read => typeof read === 'string')))

/** What is wrong with a film as an action; null when nothing is, or it is none. */
export function wrongAction({ action, seconds, frame }: Pick<Film, 'action' | 'seconds' | 'frame'>): string | null {
  if (!action) return null
  if (!isClip(action.clip)) return 'action.clip must be 1 to 64 lower-case letters, digits and -, and no name a system keeps for itself'
  if (typeof action.loop !== 'boolean') return 'action.loop must be true or false'
  if (action.sheet !== undefined && typeof action.sheet !== 'boolean') return 'action.sheet must be true or false'
  if (action.with !== undefined && !isWith(action.with)) return `action.with must be up to ${MOST_WITH} names of ready actions or ids of the user’s own, each once`
  if (action.lines !== undefined) return !isLines(action.lines) ? LINES_WRONG : action.loop ? 'lines of dialogue do not go round' : null
  if (seconds > LONGEST_ACTION) return `an action is at most ${LONGEST_ACTION} seconds long`
  if (!action.loop) return null
  if (Math.abs(seconds - inBreaths(seconds)) > 0.0005) return `a loop is whole breaths of hers, ${BREATH} seconds each: ${inBreaths(seconds)} seconds, for one`
  const frames = seconds * frame.fps
  return Math.abs(frames - Math.round(frames)) > 0.001 ? `a loop of ${seconds} seconds has no whole number of frames at ${frame.fps} a second; 10, 20, 30 and 60 always do` : null
}

export function newFilm(id: string, name: string): Film {
  return {
    format: FORMAT,
    version: OLDEST,
    id,
    name,
    seconds: 10,
    frame: { width: 1920, height: 1080, fps: 30, background: '#26272b' },
    seed: 1,
    figure: null,
    stand: { x: 0.5, y: 1, size: 0.96 },
    letters: 'heard',
    falls: ['light'],
    media: {},
    segments: [],
  }
}

/** The kinds a segment on `row`, of `part`, can be; null when there is no such place. */
export function kindsOn(row: string, part: string | undefined): readonly string[] | null {
  if (row === 'her') return typeof part === 'string' && Object.hasOwn(KINDS, part) ? KINDS[part as Part] : null
  if (part !== undefined) return null
  return row === 'camera' ? FRAMINGS : row === 'mouth' ? MOUTH_SHAPES : row === 'caption' ? ['line'] : row === 'backdrop' ? BACKDROPS : row === 'front' ? FRONTS : row === 'sound' ? SOUNDS : row === 'show' ? ['on'] : null
}

export const endOf = (segment: Segment) => segment.start + segment.duration

/** What says how long a film is: a voice or music. Others are heard where they are put, as many at once as there are. */
export const isTune = ({ row, kind }: Pick<Segment, 'row' | 'kind'>) => row === 'sound' && kind !== 'effect'

/** After how long a video of `seconds` that passes over into its beginning is at that; one that stands still never is. */
export const roundOf = (seconds: number, { overlap = 0, rate }: Pick<Segment, 'overlap' | 'rate'>): number => seconds - (rate === 0 ? 0 : Math.min(overlap, seconds / 2))
/** How far into its video `segment` is at `time`: past the video's length from its second time round on. */
export const gone = ({ start, into = 0, rate = 1 }: Pick<Segment, 'start' | 'into' | 'rate'>, time: number): number => into + (time - start) * rate
/** What is seen of a video of `seconds` that has gone on for `at`: how far in, and what goes out over it: how far in that is, and how much there still is of it. */
export function seenIn(segment: Pick<Segment, 'overlap' | 'rate'>, at: number, seconds: number): { at: number, out?: { at: number, share: number } } {
  const round = roundOf(seconds, segment)
  const turn = Math.floor(at / round)
  // Times that are added up may be a hair before what they come to.
  const [since, pass] = [Math.max(0, at - turn * round), seconds - round]
  return { at: since, ...(turn > 0 && since < pass ? { out: { at: round + since, share: 1 - since / pass } } : {}) }
}

/** How far into its sound, video or recording `segment` is `by` seconds after its start; a video begins again when it is over. */
export function intoAfter(segment: Segment, by: number, film: Pick<Film, 'media'>): Pick<Segment, 'into' | 'values' | 'keys'> {
  // What changes of it stays where it is in the film.
  return { ...begunAfter(segment, by, film), ...(segment.keys ? { keys: changesAfter(segment.keys, by) } : {}) }
}
/** How `segment`, a face, is gone to; null: as it fades in. */
export const wayOf = (segment: Segment): FaceWay | null => (segment.shift && !cutsIn(segment) ? { shift: segment.shift, via: segment.via } : null)
/** How far into its life a look begins: not before she has passed what she goes by way of. */
export function intoLook(segment: Segment): number {
  const way = wayOf(segment)
  return segment.into ?? (way ? 0 - turnsAt(way) : 0)
}
/** What is to be changed of `was` for it to begin and end as `now` does, and with it what goes by where it begins. */
export function madeLonger(was: Segment, now: Segment): Partial<Segment> {
  return Object.fromEntries((['start', 'duration', 'into', 'peak', 'values', 'keys'] as const).filter(name => now[name] !== undefined && now[name] !== was[name]).map(name => [name, now[name]]))
}
function begunAfter(segment: Segment, by: number, film: Pick<Film, 'media'>): Pick<Segment, 'into' | 'values'> {
  const { row, kind, into = intoLook(segment), media, values, rate, overlap } = segment
  // A scene begins anew where there was nothing of it before: what is set of it stays where it is in the film.
  if ((kind === 'code' || kind === 'curves') && into + by < 0 && values && Object.values(values).some(isKeyed)) {
    const later = -(into + by)
    return { into: 0, values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, isKeyed(value) ? value.map(key => ({ ...key, at: Math.round((key.at + later) * 1000) / 1000 })) : value])) }
  }
  if (row === 'sound' || kind === 'recorded' || kind === 'code' || kind === 'curves' || (row === 'her' && lives(kind))) return { into: Math.max(0, into + by) }
  const long = kind === 'video' ? film.media[media!]?.seconds : undefined
  if (!long) return {}
  const [round, at] = [roundOf(long, { overlap, rate }), Math.round((into + by * (rate ?? 1)) * 1000) / 1000]
  const now = Math.round(((at % round) + round) % round * 1000) / 1000
  const since = now < round ? now : 0
  // Where it passes over into its beginning it is at its end, too; the first time it only begins.
  return { into: since < long - round && !(at >= 0 && at < round - 0.0005) ? Math.round((round + since) * 1000) / 1000 : since }
}

/** What goes on past 1, as far as the figure's body gives (risesOf in ../looking.ts). */
export const rises = (kind: string | undefined): boolean => kind === 'rise' || kind === 'sink'
/** The most any figure rises or sinks, as the player has it. */
const MOST_RISE = 2.4
/** The most `amount` of a segment of this kind. */
export const mostOf = (kind: string | undefined): number => (kind === 'recorded' ? 2 : rises(kind) ? MOST_RISE : 1)

/** How fast a hand may wave, and how far, as shares of how it does by itself: as her player takes them. */
export const WAVES = { rate: [0.25, 3], reach: [0, 2] } as const
/** How fast a video may go: 0 stands still. */
export const PACES = [0, 4] as const
/** Over so many seconds at most a video passes into its beginning. */
export const MOST_OVERLAP = 5
export const waves = ({ part, kind }: Pick<Segment, 'part' | 'kind'>): boolean => part === 'gesture' && kind === 'wave'

/** One eye shut: it goes over whatever face there is, as a blink does. */
export const isWink = (kind: string | undefined): boolean => kind === 'wink-left' || kind === 'wink-right'
/** The parts of which one move may go on together with another. */
export const TOGETHER: readonly (Part | undefined)[] = ['head', 'body', 'face', 'gaze']
/** Those that may be told to: a blink, a wink, open and what is done once always do. */
export const mayJoin = ({ part, kind }: Pick<Segment, 'part' | 'kind'>) => TOGETHER.includes(part) && kind !== 'blink' && kind !== 'open' && !isWink(kind) && !isAdded(kind)
/** Whether there can be more or less of what a segment does: not of what comes at once or by itself, nor of a face of a LivLiv character's own, which is there whole. */
export const mayVary = ({ part, kind }: Pick<Segment, 'part' | 'kind'>): boolean => part !== 'gesture' && part !== 'light' && part !== 'toggle' && kind !== 'blink' && kind !== 'open' && ownId(kind) === null
/** Which are gone to in one way or another. */
export const mayShift = ({ part, kind }: Pick<Segment, 'part' | 'kind'>) => part === 'face' && mayJoin({ part, kind })

/** Whether it goes on with what else its part does, and takes the place of none of it. */
export const goesAlong = ({ kind, together }: Pick<Segment, 'kind' | 'together'>): boolean => together === true || isWink(kind) || isAdded(kind)

/** Which way a move goes, as far as two of one part can go on together without getting in each other's way; it may go two at once. */
const AXES: Record<string, readonly string[]> = {
  'turn-left': ['aside'], 'turn-right': ['aside'], shake: ['aside'], left: ['aside'], right: ['aside'], up: ['up'], down: ['up'], nod: ['up'],
  'up-left': ['aside', 'up'], 'up-right': ['aside', 'up'], 'down-left': ['aside', 'up'], 'down-right': ['aside', 'up'], 'tilt-left': ['tilt'], 'tilt-right': ['tilt'],
  'lean-left': ['lean'], 'lean-right': ['lean'], sway: ['lean'], forward: ['bend'], back: ['bend'], rise: ['rise'], sink: ['rise'], blush: ['blush'], 'brow-left': ['brow-left'], 'brow-right': ['brow-right'],
  ...Object.fromEntries(SIGNS.map(sign => [sign, [sign === 'flush' ? 'blush' : sign]])),
}
export const axesOf = (kind: string): readonly string[] => AXES[kind] ?? ['face']

/** What keeps two segments apart: those of one lane pass into each other or are one after another. */
export function laneOf({ who, ...what }: Pick<Segment, 'row' | 'part' | 'kind' | 'side' | 'who' | 'layer' | 'together'>): string {
  // There is one row of shots, and one of captions, whoever they are of.
  return who === undefined || what.row === 'camera' || what.row === 'caption' ? laneIn(what) : `${who} ${laneIn(what)}`
}
function laneIn({ row, part, kind, side, layer, together }: Pick<Segment, 'row' | 'part' | 'kind' | 'side' | 'layer' | 'together'>): string {
  if (row === 'sound') return `sound ${kind}`
  if (layer) return `${row} ${layer}`
  if (part === 'gesture') return `gesture ${side ?? 'both'}`
  if (part === 'toggle') return `toggle ${kind}`
  // A blink, or that there is none, goes over whatever face there is, the wind with whatever light.
  if (kind === 'blink' || kind === 'open' || kind === 'wind') return kind
  if (isWink(kind)) return 'wink'
  // Those done once are added to each other.
  if (isAdded(kind)) return `once ${kind}${kind === 'beat' ? ` ${side ?? 'R'}` : ''}`
  if (together) return `${part} ${axesOf(kind).join(' ')}`
  return part ?? row
}

/** A picture or a video behind the figures: such a one may light them. */
export const isByPicture = ({ row, kind }: Pick<Segment, 'row' | 'kind'>) => row === 'backdrop' && (kind === 'picture' || kind === 'video')

/** What of the film's media `segment` needs to be seen or heard; the pictures a scene draws with it asks for itself. */
export const mediaOf = ({ media, mask, covers }: Pick<Segment, 'media' | 'mask' | 'covers'>): string[] => [...(media === undefined ? [] : [media]), ...(mask === undefined || isByFigures(mask) ? [] : [mask]), ...(typeof covers === 'string' && covers !== 'all' ? [covers] : [])]

/** So many parts a plan has at most, and so many letters what is said in it. */
export const MOST_PARTS = 40
const SAID_OF_PART = 300

/** What is wrong with a plan's title, idea and parts, for a film so long; null when nothing is. */
export function wrongParts({ title, idea, parts }: Pick<Plan, 'title' | 'idea' | 'parts'>, seconds: number): string | null {
  const isShort = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= SAID_OF_PART
  if (!isShort(title)) return `title must be 1 to ${SAID_OF_PART} letters`
  if (idea !== undefined && !isShort(idea)) return `idea must be 1 to ${SAID_OF_PART} letters`
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > MOST_PARTS) return `parts must be 1 to ${MOST_PARTS}`
  for (const [index, part] of parts.entries()) {
    const { id, from, to, name, picture, why, at } = part
    if (!/^p\d{1,4}$/.test(String(id)) || parts.findIndex(other => other.id === id) !== index) return `part ${index + 1}: its id is not one of its own`
    if (!within(from, 0, seconds) || !within(to, 0, seconds) || to - from < 0.1) return `part ${index + 1}: from and to must be within the film, 0 to ${seconds}, and to after from`
    if (index > 0 && from < parts[index - 1].to - 0.002) return `part ${index + 1} begins before the one before it ends`
    if (!isShort(picture)) return `part ${index + 1}: picture must be 1 to ${SAID_OF_PART} letters`
    for (const [key, value] of [['name', name], ['why', why]] as const) if (value !== undefined && !isShort(value)) return `part ${index + 1}: ${key} must be 1 to ${SAID_OF_PART} letters`
    if (at !== undefined && !within(at, from, to)) return `part ${index + 1}: at must be from its from to its to`
  }
  return null
}

/** The most letters of a caption. */
export const MOST_LETTERS = 500
/** And of what is said in a line of dialogue. */
const MOST_SAID = 2000
const isSaid = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_SAID
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_LETTERS
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const within = (value: unknown, least: number, most: number) => isNumber(value) && value >= least && value <= most
const isCurve = (value: unknown): value is Curve => Array.isArray(value) && value.length === 4 && value.every((each, index) => (index % 2 ? within(each, -0.5, 1.5) : within(each, 0, 1)))

/** What may lie somewhere instead of filling the frame. */
const LYING: readonly string[] = ['picture', 'video', 'text']

/** Safe diagnostic formatter for untrusted JSON fields (avoids throwing on objects with non-callable `toString`). */
const fieldText = (value: unknown): string =>
  (value === null || value === undefined || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : typeof value)

/** What is wrong with `segment` in `film`, in words for whoever asked for it; null when it is sound. */
export function wrongWith(segment: Segment, film: Pick<Film, 'media' | 'recordings' | 'scenes' | 'seconds' | 'action' | 'others'>): string | null {
  if (film.action && segment.cut) return 'an action is not cut: it goes from one pose to the next'
  if (film.action && segment.row !== 'her' && segment.row !== 'mouth' && !(film.action.lines && segment.row === 'sound' && segment.kind === 'voice')) return film.action.lines ? 'lines of dialogue take the rows her, mouth and sound only, and of sounds only voices' : 'an action is she alone: it takes the rows her and mouth only'
  const kinds = kindsOn(segment.row, segment.part)
  if (!kinds) return segment.row === 'her' ? `part must be one of ${PARTS.join(', ')}` : `row ${fieldText(segment.row)} takes no part, and must be one of ${ROWS.join(', ')}`
  if (typeof segment.kind !== 'string' || (!kinds.includes(segment.kind) && !((segment.part === 'face' || segment.part === 'toggle') && ownId(segment.kind) !== null))) return `kind ${fieldText(segment.kind)} is not one of ${kinds.join(', ')}`
  if (segment.part === 'toggle' && segment.amount !== 0 && segment.amount !== 1) return 'amount for toggle must be 0 (off) or 1 (on)'
  if (segment.who !== undefined && !(film.others?.some(({ id }) => id === segment.who) && (OF_ONE.includes(segment.row) || segment.kind === 'voice'))) return film.others?.some(({ id }) => id === segment.who) ? 'who is for the rows show, her, mouth, camera and caption, and for a voice' : `who must be one of the film’s figures: ${[FIRST, ...(film.others ?? []).map(({ id }) => id)].join(', ')}`
  if (typeof segment.id !== 'string' || !/^[\w-]{1,40}$/.test(segment.id)) return 'id must be 1 to 40 letters, digits, - or _'
  if (!within(segment.start, 0, LONGEST)) return `start must be 0 to ${LONGEST} seconds`
  if (!within(segment.duration, SHORTEST, LONGEST)) return `duration must be ${SHORTEST} to ${LONGEST} seconds`
  const recorded = segment.kind === 'recorded'
  const most = mostOf(segment.kind)
  if (!within(segment.amount, 0, most)) return `amount must be 0 to ${most}`
  for (const name of ['fadeIn', 'fadeOut'] as const) if (segment[name] !== undefined && !within(segment[name], 0, 10)) return `${name} must be 0 to 10 seconds`
  if (segment.peak !== undefined && !within(segment.peak, 0, segment.duration)) return 'peak must be within the segment'
  if (segment.repeat !== undefined && !(Number.isInteger(segment.repeat) && within(segment.repeat, 1, 500))) return 'repeat must be a whole number, 1 to 500'
  if (segment.overlap !== undefined && segment.kind !== 'video') return 'overlap is for a video only'
  if (segment.overlap !== undefined && !within(segment.overlap, 0, MOST_OVERLAP)) return `overlap must be 0 to ${MOST_OVERLAP} seconds`
  if (segment.kind === 'video' && segment.rate !== undefined && !within(segment.rate, ...PACES)) return `rate of a video must be ${PACES.join(' to ')}`
  for (const [name, [least, most]] of Object.entries(WAVES) as ['rate' | 'reach', readonly [number, number]][]) {
    if (segment[name] === undefined || (name === 'rate' && segment.kind === 'video')) continue
    if (!waves(segment)) return `${name} is for a hand that waves${name === 'rate' ? ', or a video,' : ''} only`
    if (!within(segment[name], least, most)) return `${name} must be ${least} to ${most}`
  }
  if (segment.gain !== undefined && !within(segment.gain, 0, 2)) return 'gain must be 0 to 2'
  if (segment.into !== undefined && !within(segment.into, 0, LONGEST)) return 'into must be seconds into the sound or the video'
  if (segment.ease !== undefined && !['soft', 'crisp', 'even'].includes(segment.ease)) return 'ease must be soft, crisp or even'
  if (segment.curve !== undefined && !CURVED.includes(segment.part)) return `curve is for the parts ${CURVED.join(', ')} only`
  if (segment.curve !== undefined && !isCurve(segment.curve)) return 'curve must be x1, y1, x2, y2: x 0 to 1, y −0.5 to 1.5'
  if (segment.then !== undefined && !['back', 'hold'].includes(segment.then)) return 'then must be back or hold'
  if (segment.cut !== undefined) {
    if (!['in', 'out', 'both'].includes(segment.cut)) return 'cut must be in, out or both'
    if (!mayCut(segment)) return `cut is for ${CUTTING.join(', ')}, and not for what goes to and fro, a blink, or open`
    if (segment.cut !== 'in' && segment.then === 'hold') return 'what is held has no end to cut at: cut must be in'
  }
  if (segment.together !== undefined && !(typeof segment.together === 'boolean' && mayJoin(segment))) return `together is true or false, for ${TOGETHER.join(', ')}, and not for a blink, a wink, open, or what is done once (${ONCE.join(', ')}, and LivLiv’s own moves), which always are`
  if (segment.shift !== undefined && !(SHIFTS.includes(segment.shift) && mayShift(segment))) return `shift is ${SHIFTS.join(', ')}, for a face, and not for a blink, a wink or open`
  if (segment.via !== undefined && !(segment.shift && VIAS.includes(segment.via))) return `via goes with shift: ${VIAS.join(', ')}`
  if (segment.side !== undefined && !['L', 'R', 'both'].includes(segment.side)) return 'side must be L, R or both'
  if (segment.row === 'camera') {
    if (segment.move !== undefined && !MOVES.includes(segment.move)) return `move must be one of ${MOVES.join(', ')}, or left out for a shot that stands still`
    if (segment.zoom !== undefined && !within(segment.zoom, 0.1, 8)) return 'zoom must be 0.1 to 8 times as near as its kind'
    for (const name of ['x', 'y'] as const) if (segment[name] !== undefined && !within(segment[name], -8, 8)) return `${name} must be −8 to 8 times what is seen`
    if (segment.roll !== undefined && !within(segment.roll, -20, 20)) return 'roll must be −20 to 20 degrees'
    if (segment.turn !== undefined && !within(segment.turn, -40, 40)) return 'turn must be −40 to 40 degrees'
    // What was cut in two is rounded.
    if (!within((segment.roll ?? 0) + (segment.turn ?? 0), -20.001, 20.001)) return 'roll and turn together must be −20 to 20 degrees'
    if (segment.leans !== undefined && !within(segment.leans, 0, 20.001)) return 'leans must be 0 to 20 degrees'
    if (segment.whole !== undefined && !(isObject(segment.whole) && within(segment.whole.before, 0, LONGEST) && within(segment.whole.after, 0, LONGEST) && (segment.whole.coming === undefined || within(segment.whole.coming, 0, 10)))) return 'whole must be before, after and coming, seconds'
    for (const name of ['depth', 'hand', 'beat'] as const) if (segment[name] !== undefined && !within(segment[name], 0, 1)) return `${name} must be 0 to 1`
    if (segment.slide !== undefined && !(within(segment.slide, -1, 1) && String(segment.move).startsWith('around'))) return 'slide must be −1 to 1, for the moves around-left and around-right'
    if (segment.alone !== undefined && typeof segment.alone !== 'boolean') return 'alone must be true or false'
    if (segment.fadeOut !== undefined) return 'a shot has no fadeOut: the next one passes into it with its own fadeIn, or cuts without. To go back to the whole picture, add a shot of the kind whole'
  }
  for (const name of SHOT_ONLY) if (segment[name] !== undefined && segment.row !== 'camera') return `${name} is for the row camera only`
  if (segment.stand !== undefined && (segment.row !== 'show' || !isObject(segment.stand))) return 'stand is for the row show only: x, y and size'
  if (segment.stand !== undefined && wrongStand(segment.stand)) return wrongStand(segment.stand)
  for (const name of ['enter', 'leave'] as const) if (segment[name] !== undefined && !(segment.row === 'show' && WAYS.includes(segment[name]))) return `${name} is for the row show only: ${WAYS.join(', ')}`
  for (const name of ['layer', 'opacity', 'blend', 'mask', 'dim'] as const) if (segment[name] !== undefined && !isLaid(segment.row) && !((name === 'opacity' || name === 'dim') && segment.row === 'show')) return `${name} is for the rows ${LAID.join(' and ')}${name === 'opacity' || name === 'dim' ? ' and show' : ''} only`
  if (segment.layer !== undefined && !(Number.isInteger(segment.layer) && within(segment.layer, 0, MOST_LAYERS))) return `layer must be a whole number, 0 to ${MOST_LAYERS}`
  if (segment.lights !== undefined && !(isByPicture(segment) && within(segment.lights, 0, 1))) return 'lights is for a picture or a video on the row backdrop: 0 to 1'
  if (segment.place !== undefined) {
    if (!isLaid(segment.row) || !LYING.includes(segment.kind)) return `place is for a picture, a video or a text on the rows ${LAID.join(' and ')} only`
    const wrong = wrongPlace(segment.place)
    if (wrong) return wrong
  }
  if (segment.kind === 'text') {
    if (!segment.place) return 'a text needs a place: x, y and size'
    if (!isText(segment.text) || segment.text.trim() === '') return `text must be 1 to ${MOST_LETTERS} letters`
    if (segment.media !== undefined) return 'a text has no media'
  }
  if (segment.look !== undefined) {
    if (segment.kind !== 'text' && segment.row !== 'caption') return 'look is for a caption and for the kind text only'
    if (!isObject(segment.look)) return 'look must be an object'
    if ('out' in segment.look) return 'a look has no out'
    if ('below' in segment.look) return 'below is of all captions: film, captions'
    const { x = 0, y = 0, size = 0.1, aside = false, arrange, comes, behind, ...look } = segment.look
    if (segment.kind === 'text' && ['x', 'y', 'size', 'aside', 'arrange', 'comes', 'behind'].some(name => name in segment.look!)) return 'where a text is and how large is set in place'
    const wrong = segment.kind === 'text' ? wrongLook(look, true) : wrongCaptions({ font: 'sans', colour: '#ffffff', edge: 'none', ...look, x, y, size, aside, arrange, comes, behind })
    if (wrong) return wrong
  }
  const changes = wrongChanges(segment)
  if (changes) return changes
  if (segment.opacity !== undefined && !within(segment.opacity, 0, 1)) return 'opacity must be 0 to 1'
  if (segment.dim !== undefined && !within(segment.dim, 0, 1)) return 'dim must be 0 to 1'
  if (segment.contact !== undefined && !(segment.covers !== undefined && within(segment.contact, 0, 1))) return 'contact goes with covers: 0 to 1'
  if (wrongCovers(segment, film.media)) return wrongCovers(segment, film.media)
  if (segment.blend !== undefined && !BLENDS.includes(segment.blend)) return `blend must be one of ${BLENDS.join(', ')}, or normal`
  if (segment.only !== undefined && segment.row !== 'front') return 'only is for the row front only'
  if (segment.only !== undefined && segment.only !== FIRST && !film.others?.some(({ id }) => id === segment.only)) return `only must be one of the film’s figures: ${[FIRST, ...(film.others ?? []).map(({ id }) => id)].join(', ')}, or all`
  if (isByFigures(segment.mask) && segment.row !== 'front') return `mask ${segment.mask} is for the row front: what stands behind the figures is hidden by them as it is`
  if (segment.mask !== undefined && !isByFigures(segment.mask) && !(typeof segment.mask === 'string' && Object.hasOwn(film.media, segment.mask) && film.media[segment.mask].kind === 'picture')) {
    const pictures = Object.keys(film.media).filter(id => film.media[id].kind === 'picture')
    return `mask must be ${MASKS.join(', ')}, none, or a picture of the film’s by its id in media (${pictures.slice(0, 20).join(', ') || 'there is none yet: add_media as image'})`
  }
  if (segment.row === 'caption' && !(isText(segment.text) && segment.text.trim() !== '' && (segment.under === undefined || isText(segment.under)) && (segment.of === undefined || (isObject(segment.of) && isText(segment.of.text) && isNumber(segment.of.start))))) return `text must be 1 to ${MOST_LETTERS} letters, under as many at most`
  if ((segment.take !== undefined && !(Number.isInteger(segment.take) && within(segment.take, 1, 1e6))) || (segment.layout !== undefined && !isKey(segment.layout)) || (segment.strong !== undefined && typeof segment.strong !== 'boolean')) return 'take must be a whole number from 1, layout the name of one, strong true or false'
  if (segment.kind === 'voice' && ((segment.text !== undefined && !isSaid(segment.text)) || (segment.told !== undefined && !isSaid(segment.told)) || [segment.name, segment.file].some(name => name !== undefined && !isText(name)))) return `text must be up to ${MOST_SAID} letters`
  if (recorded) {
    const recording = isKey(segment.recording) && film.recordings && Object.hasOwn(film.recordings, segment.recording) ? film.recordings[segment.recording] : undefined
    if (!recording) return 'recording must name one of the film’s'
    if ((segment.into ?? 0) + segment.duration > recording.seconds + 0.002) return `into and duration must be within the ${recording.seconds} seconds that were recorded`
    if (segment.then === 'hold') return 'what was recorded is not held: it ends with the segment'
    if (segment.mouth !== undefined && segment.mouth !== 'own') return 'mouth must be own, or left out for the voice to shape it'
  } else if (segment.recording !== undefined || segment.mouth !== undefined) {
    return 'recording and mouth are for the part performance'
  }
  if (segment.kind === 'curves') {
    const wrong = segment.scene !== undefined ? 'scene is for the kind code' : wrongMotion(segment.values)
    if (wrong) return wrong
  } else if (segment.kind === 'code') {
    if (!(isKey(segment.scene) && film.scenes && Object.hasOwn(film.scenes, segment.scene))) return 'scene must name one of the film’s'
    if (segment.media !== undefined) return 'a scene has no media: a picture in it is set in its values'
    const wrong = segment.values === undefined ? null : wrongValues(segment.values)
    if (wrong) return wrong
  } else if (segment.scene !== undefined || segment.values !== undefined) {
    return 'scene and values are for the kind code, values for curves too'
  } else if (segment.row === 'sound' || (isLaid(segment.row) && segment.kind !== 'text')) {
    const media = segment.media === undefined ? undefined : film.media[segment.media]
    if (!media) return 'media must name one of the film’s'
    if (media.kind !== (segment.row === 'sound' ? 'sound' : segment.kind)) return `${segment.media} is a ${media.kind}`
  }
  return null
}

/** What a shot alone has. */
/** What she can be cut into, or out of. */
const CUTTING: readonly (Part | undefined)[] = ['head', 'body', 'face', 'gaze', 'motion', 'gesture']
export const mayCut = ({ part, kind }: Pick<Segment, 'part' | 'kind'>) => CUTTING.includes(part) && !['nod', 'shake', 'sway', 'blink', 'open'].includes(kind) && !isAdded(kind)
const SHOT_ONLY = ['roll', 'turn', 'depth', 'hand', 'beat', 'slide', 'leans', 'whole', 'alone'] as const
const isLens = ({ move, ...more }: { move?: Move, roll?: number, turn?: number, depth?: number, hand?: number, beat?: number }) => move?.startsWith('around') || SHOT_ONLY.some(name => (more as Partial<Segment>)[name] !== undefined)

/** The rows of which each segment is of one figure. */
const OF_ONE: readonly Row[] = ['camera', 'show', 'her', 'mouth', 'caption']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** What of a character's toggles and feel can be read. */
function livlivIn(value: unknown): TogglesAndFeel | undefined {
  const { toggles, feel } = isObject(value) ? value : {}
  const those = (part: unknown, fits: (name: string, each: unknown) => boolean) => (isObject(part) ? Object.entries(part).filter(([name, each]) => fits(name, each)) : [])
  return tidyLivLiv({
    toggles: Object.fromEntries(those(toggles, (id, on) => OWN_ID.test(id) && typeof on === 'boolean').slice(0, MOST_TOGGLES)) as Record<string, boolean>,
    feel: Object.fromEntries(those(feel, (name, much) => (FEELS as readonly string[]).includes(name) && within(much, 0, FEEL_MOST))),
  })
}

function figureIn(value: unknown, action: boolean): Film['figure'] {
  if (!isObject(value) || !['key', 'package', 'name'].every(name => typeof value[name] === 'string')) return null
  // An action is of a figure of ours.
  if (value.kind !== undefined && !((value.kind === 'livliv' || value.kind === 'catchlight') && /^[0-9a-f]{64}$/.test(String(value.package)) && value.key === `${value.kind}:${value.package}` && !action)) return null
  const { from: told, livliv: chosen, ...figure } = value
  if (value.kind !== 'livliv') return figure as Film['figure']
  const [from, livliv] = [sanitizeFrom(told), livlivIn(chosen)]
  return { ...figure, ...(from ? { from } : {}), ...(livliv ? { livliv } : {}) } as Film['figure']
}

const isAt = (value: unknown) => within(value, CHANGING.x.least, CHANGING.x.most)
const isAngle = (value: unknown) => within(value, CHANGING.angle.least, CHANGING.angle.most)
export const wrongStand = ({ x, y, size, angle = 0, flip = false }: Film['stand']) => (isAt(x) && isAt(y) && within(size, ...FIGURE_SIZES) && isAngle(angle) && typeof flip === 'boolean' ? null
  : `stand must be x and y ${CHANGING.x.least} to ${CHANGING.x.most}, size ${FIGURE_SIZES.join(' to ')}, angle ${CHANGING.angle.least} to ${CHANGING.angle.most} degrees, flip true or false`)

/** What is wrong with a LivLiv character's `livliv` settings (`toggles` and `feel`), or null. */
export function wrongLivLiv(value: unknown): string | null {
  if (!isObject(value)) return 'livliv must be an object with toggles and/or feel'
  const extra = Object.keys(value).filter(name => name !== 'toggles' && name !== 'feel')
  if (extra.length > 0) return `livliv has no ${extra.join(', ')}`
  if (value.toggles !== undefined) {
    if (!isObject(value.toggles)) return 'livliv.toggles must be an object of id to true or false'
    const entries = Object.entries(value.toggles)
    if (entries.length > MOST_TOGGLES) return `livliv.toggles has ${MOST_TOGGLES} entries at most`
    for (const [id, on] of entries) {
      if (!OWN_ID.test(id)) return `toggle id ${id} must be 1 to 64 letters, digits, - or _`
      if (typeof on !== 'boolean') return `toggle ${id} must be true or false`
    }
  }
  if (value.feel !== undefined) {
    if (!isObject(value.feel)) return `livliv.feel must be an object of ${FEELS.join(', ')} from 0 to ${FEEL_MOST}`
    for (const [name, amount] of Object.entries(value.feel)) {
      if (!(FEELS as readonly string[]).includes(name)) return `feel ${name} must be one of ${FEELS.join(', ')}`
      if (!within(amount, 0, FEEL_MOST)) return `feel ${name} must be 0 to ${FEEL_MOST}`
    }
  }
  return null
}

/** What is wrong with `figure`'s `livliv` settings, or null. */
export function wrongFigureLivLiv(figure: Film['figure'] | undefined): string | null {
  if (!figure || figure.livliv === undefined) return null
  if (figure.kind !== 'livliv') return 'livliv settings are for a LivLiv character only'
  return wrongLivLiv(figure.livliv)
}

function standIn(value: unknown, plain: Film['stand']): Film['stand'] {
  const stand = isObject(value) ? value : {}
  return {
    x: isAt(stand.x) ? stand.x as number : plain.x,
    y: isAt(stand.y) ? stand.y as number : plain.y,
    size: within(stand.size, ...FIGURE_SIZES) ? stand.size as number : plain.size,
    ...(stand.angle && isAngle(stand.angle) ? { angle: stand.angle as number } : {}),
    ...(stand.flip === true ? { flip: true } : {}),
  }
}
const wordsIn = (value: unknown): Words | undefined => (isObject(value) && typeof value.text === 'string' && LANGUAGES.includes(value.language as never) ? value as unknown as Words : undefined)
const draftIn = (value: unknown): Film['draft'] => (isObject(value) && within(value.lively, 0, 2) && Number.isInteger(value.take) ? value as Film['draft'] : undefined)

/** Whether `id` can be another's. */
export const isWho = (id: unknown): id is string => typeof id === 'string' && /^c[1-9]\d{0,3}$/.test(id) && id !== FIRST

function othersIn(value: unknown, plain: Film['stand']): Other[] {
  const others: Other[] = []
  for (const each of Array.isArray(value) ? value : []) {
    const figure = isObject(each) ? figureIn(each.figure, false) : null
    if (!figure || !isWho(each.id) || others.some(({ id }) => id === each.id) || others.length >= MOST_CAST - 1) continue
    const [draft, words] = [draftIn(each.draft), wordsIn(each.words)]
    others.push({ id: each.id, figure, stand: standIn(each.stand, plain), seed: Number.isInteger(each.seed) ? each.seed : 1, ...(draft ? { draft } : {}), ...(words ? { words } : {}) })
  }
  return others
}

/** A film read back. What is not sound in it is left out and counted; null when it is no film at all. */
export function readFilm(value: unknown): { film: Film, lost: number } | null {
  if (!isObject(value) || value.format !== FORMAT || typeof value.id !== 'string' || !Array.isArray(value.segments)) return null
  const plain = newFilm(value.id, typeof value.name === 'string' ? value.name : '')
  const frame = isObject(value.frame) ? value.frame : {}
  const figure = figureIn(value.figure, isObject(value.action))
  // An action is one alone; and with no first there are no others.
  const others = figure && !isObject(value.action) ? othersIn(value.others, plain.stand) : []
  const media = Object.fromEntries(Object.entries(isObject(value.media) ? value.media : {}).filter(([, each]) => isObject(each) && /^[0-9a-f]{64}$/.test(String(each.hash)) && /^[a-z0-9]{1,5}$/.test(String(each.ext)) && (['sound', 'picture'].includes(String(each.kind)) || (each.kind === 'video' && isNumber(each.seconds) && each.seconds > 0 && isNumber(each.bytes))))
    .map(([id, each]) => { const { beats, ...rest } = each as unknown as Media; const read = beatsIn(beats); return [id, read === undefined ? rest : { ...rest, beats: read }] })) as Film['media']
  const recordings = Object.fromEntries(Object.entries(isObject(value.recordings) ? value.recordings : {}).filter(([id, each]) => isKey(id) && wrongRecording(each) === null)) as Film['recordings']
  const scenes = Object.fromEntries(Object.entries(isObject(value.scenes) ? value.scenes : {}).filter(([id, each]) => isKey(id) && wrongScene(each) === null)) as Film['scenes']
  const falls = FALLS.filter(each => Array.isArray(value.falls) && value.falls.includes(each))
  const film: Film = {
    ...value,
    ...plain,
    version: isNumber(value.version) ? value.version : OLDEST,
    seconds: within(value.seconds, SHORTEST, LONGEST) ? value.seconds as number : plain.seconds,
    frame: {
      width: within(frame.width, 16, 3840) ? frame.width as number : plain.frame.width,
      height: within(frame.height, 16, 3840) ? frame.height as number : plain.frame.height,
      fps: FRAME_RATES.includes(frame.fps as number) ? frame.fps as number : plain.frame.fps,
      background: /^#[0-9a-f]{6}$/i.test(String(frame.background)) ? String(frame.background) : plain.frame.background,
    },
    seed: Number.isInteger(value.seed) ? value.seed as number : plain.seed,
    figure,
    stand: standIn(value.stand, plain.stand),
    others: others.length > 0 ? others : undefined,
    order: others.length > 0 && Array.isArray(value.order) ? value.order.filter(id => id === FIRST || others.some(other => other.id === id)) : undefined,
    media,
    recordings,
    scenes,
    words: wordsIn(value.words),
    letters: value.letters === 'heard' ? 'heard' : undefined,
    falls: falls.length > 0 ? falls : undefined,
    mouthShift: within(value.mouthShift, -0.12, 0.12) ? value.mouthShift as number : undefined,
    mouthSize: within(value.mouthSize, ...MOUTH_SIZES) ? value.mouthSize as number : undefined,
    action: actionOf(value.action),
    draft: draftIn(value.draft),
    captions: captionsIn(value.captions, frame),
    lettering: isObject(value.lettering) && !isObject(value.action) ? letteringIn(value.lettering) : undefined,
    fades: value.fades !== undefined && !isObject(value.action) && wrongFades(value.fades) === null ? tidyFades(value.fades as Fades) : undefined,
    noShots: typeof value.noShots === 'boolean' ? value.noShots : undefined,
    segments: [],
  }
  // As good as it can be made: a loop whose ends do not meet is none.
  if (film.action && !film.action.lines) film.seconds = film.action.loop ? inBreaths(film.seconds) : Math.min(LONGEST_ACTION, film.seconds)
  if (wrongAction(film)) film.frame.fps = plain.frame.fps
  const taken = new Set<string>()
  for (const each of value.segments as Segment[]) {
    if (!isObject(each) || wrongWith(each, film) !== null || taken.has(each.id)) continue
    taken.add(each.id)
    film.segments.push(each)
  }
  // What was recorded and is no longer used goes; no step back leads to it any more.
  const all = [...film.segments, ...(isObject(value.plan) && Array.isArray(value.plan.put) ? value.plan.put.filter(isObject) : [])]
  const used = Object.entries(film.recordings!).filter(([id]) => all.some(({ recording }) => recording === id))
  film.recordings = used.length > 0 ? Object.fromEntries(used) : undefined
  // So do scenes.
  const drawn = Object.entries(film.scenes!).filter(([id]) => all.some(({ scene }) => scene === id))
  film.scenes = drawn.length > 0 ? Object.fromEntries(drawn) : undefined
  // One made before there were captions does without until they are asked for.
  const auto = film.action ? [] : film.segments.filter(({ source }) => source === 'auto')
  if (!film.captions && film.words && auto.some(({ row }) => row !== 'caption' && row !== 'camera')) film.captions = { ...usualCaptions(film.frame), out: true }
  // So it is with shots.
  if (film.segments.some(({ row }) => row === 'camera')) film.noShots = false
  else if (film.noShots === undefined && auto.some(({ row }) => row === 'her')) film.noShots = true
  const plan = film.action ? undefined : planIn(value.plan, film)
  if (plan) film.plan = plan
  else delete film.plan
  // One without a look is an old one: it is seen as it was.
  withLook(film, usualCaptions(film.frame))
  return { film, lost: value.segments.length - film.segments.length }
}

/** `parts` as far as a film of so many seconds goes; one is left at least. */
export function partsWithin(parts: readonly PlanPart[], seconds: number): PlanPart[] {
  const left = parts.filter(({ from }) => from < seconds - 0.1)
  return (left.length > 0 ? left : parts.slice(0, 1).map(part => ({ ...part, from: 0 }))).map(({ at, ...part }) => ({ ...part, to: Math.min(part.to, seconds), ...(at !== undefined && at <= seconds ? { at } : {}) }))
}

function planIn(value: unknown, film: Film): Plan | undefined {
  if (!isObject(value) || !Array.isArray(value.put) || !Array.isArray(value.gone)) return undefined
  // The film may have been made shorter since.
  const parts = partsWithin((Array.isArray(value.parts) ? value.parts as PlanPart[] : []).filter(isObject), film.seconds).map(({ rows, stood, take, ...part }) => ({
    ...part,
    ...(Array.isArray(rows) && rows.every(row => typeof row === 'string') && isObject(stood) && Object.values(stood).every(each => typeof each === 'string') ? { rows, stood } : {}),
    ...(take === false || typeof take === 'string' ? { take } : {}),
  }))
  const plan = { ...value, parts } as unknown as Plan
  if (wrongParts(plan, film.seconds) !== null) return undefined
  const scenes = Object.fromEntries(Object.entries(isObject(plan.scenes) ? plan.scenes : {}).filter(([id, each]) => isKey(id) && wrongScene(each) === null))
  const all = { ...film, scenes: { ...film.scenes, ...scenes } }
  const isKnown = (each: unknown): each is Known => isObject(each) && typeof each.start === 'number' && typeof each.duration === 'number' && typeof each.sum === 'string'
  const were = isObject(value.were) && Object.values(value.were).every(isKnown) ? value.were as Plan['were'] : undefined
  return { ...plan, were, scenes, put: plan.put.filter(each => isObject(each) && wrongWith(each, all) === null), gone: plan.gone.filter(id => typeof id === 'string') }
}

const actionOf = (value: unknown): Action | undefined => (isObject(value) ? { clip: isClip(value.clip) ? value.clip : 'action', loop: value.loop === true, ...(value.sheet === true ? { sheet: true } : {}), ...(isWith(value.with) && value.with.length > 0 ? { with: value.with } : {}), ...(isLines(value.lines) ? { loop: false, lines: value.lines } : {}) } : undefined)

/** The version that knows of such a figure. */
export const figureSince = (figure: Film['figure'] | undefined): number => (figure?.kind === 'catchlight' ? CATCHLIGHT_SINCE : figure?.kind === 'livliv' ? (tidyLivLiv(figure.livliv) ? LIVLIV_OWN_SINCE : LIVLIV_SINCE) : OLDEST)

/** The version that has a LivLiv character turn its body as the curves of `film` ask: those before drew it as if they did not. */
export function turnsSince({ segments, figure, others }: Pick<Film, 'segments' | 'figure' | 'others'>): number {
  const theirs = (who: string | undefined) => (who === undefined ? figure : others?.find(({ id }) => id === who)?.figure)?.kind === 'livliv'
  return segments.some(({ kind, values, who }) => kind === 'curves' && values !== undefined && ('torso' in values || 'follow' in values) && theirs(who)) ? ACTS_SINCE : OLDEST
}

/** The version that knows the languages of all that is said in `film`. */
export function wordsSince({ words, action, others = [] }: Pick<Film, 'words' | 'action' | 'others'>): number {
  return [words, action?.lines, ...others.map(other => other.words)].some(each => each?.language === 'ko') ? KOREAN_SINCE : OLDEST
}

/** `film`, which is changed, with a look for the captions there are, and of the version that knows what is in it. */
export function withLook(film: Film, look?: Captions): Film {
  // As they are they are the same ones: what is drawn by them is not drawn again.
  if (film.segments.some(({ row }) => row === 'caption') && !(film.captions && film.captions.out === undefined)) {
    const { out: _, ...captions } = film.captions ?? look ?? firstCaptions(film.frame)
    film.captions = captions
  }
  film.version = film.segments.reduce((most, segment) => Math.max(most, versionFor(segment)), Math.max(film.version, wordsSince(film), film.action?.lines ? LINES_SINCE : OLDEST, film.lettering ? LETTERING_SINCE : OLDEST, film.fades ? COVERS_SINCE : OLDEST, captionsSince(film.captions), turnsSince(film), film.mouthSize !== undefined ? MOUTH_SIZE_SINCE : OLDEST, film.plan ? PLAN_SINCE : OLDEST, ...(film.plan?.put ?? []).map(versionFor), figureSince(film.figure), ...(film.others ?? []).map(({ figure }) => figureSince(figure)), film.others?.length ? CAST_SINCE : OLDEST, ...Object.values(film.scenes ?? {}).map(sceneSince)))
  return film
}

function letteringIn(value: Record<string, unknown>): Lettering {
  const all = { ...usualLettering, ...value } as Lettering
  return wrongLettering(all) === null ? all : usualLettering
}

function captionsIn(value: unknown, frame: Record<string, unknown>): Captions | undefined {
  if (!isObject(value)) return undefined
  const plain = usualCaptions({ width: Number(frame.width), height: Number(frame.height) })
  const { out } = value
  const given = Object.fromEntries(CAPTION_NAMES.flatMap(name => (value[name] === undefined ? [] : [[name, value[name]]])))
  const all = { ...plain, ...given, ...(out === true ? { out } : {}) } as Captions
  return wrongCaptions(all) === null ? all : plain
}

/** The ids that `film`'s segments have, or its plan's, or that the film had which it is a plan of: none of them is another's. */
export const idsOf = (film: Pick<Film, 'segments' | 'plan' | typeof GIVEN>): Set<string> => new Set([...film.segments.map(({ id }) => id), ...film.plan?.put.map(({ id }) => id) ?? [], ...film.plan?.gone ?? [], ...film[GIVEN] ?? []])

/** An id none of these is. */
export function newId(film: Parameters<typeof idsOf>[0], also: ReadonlySet<string> = new Set()): string {
  const taken = new Set([...idsOf(film), ...also])
  let number = film.segments.length + also.size + 1
  while (taken.has(`s${number}`)) number += 1
  return `s${number}`
}
