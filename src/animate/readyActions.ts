// The actions there are to begin from: what a game most wants of a figure. The first twenty are the
// player's own clips (recordFigureFrames), which an engine bundle carries just as they are; here each is
// segments, to be changed like any other, and she moves by them as she does in a film.

import type { Asked } from './commands.ts'
import type { Film, Lines, Part } from './document.ts'
import { SLANTED } from '../looking.ts'
import { done } from './commands.ts'
import { BREATH, wrongAction } from './document.ts'
import { MOUTH_SHAPES } from './mouthShapes.ts'

export const GROUPS = ['idle', 'talk', 'mouth', 'face', 'look'] as const
export type Group = (typeof GROUPS)[number]

export interface ReadyAction {
  clip: string
  group: Group
  /** What it is one of, of its group: a face, a mouth shape, a way to turn; none for the plain one. */
  kind?: string
  loop: boolean
  seconds: number
  segments: readonly Asked[]
  /** It is to be lines of dialogue. */
  lines?: Lines
}

const FACES = ['smile', 'angry', 'sad', 'surprised', 'blush'] as const
/** So long is a word's worth of a mouth, a change of face, a turn of the head, as the player's clips have them. */
const [MOUTH, TURN] = [0.4, 0.8]
/** How far the head and the eyes go for a look. */
const [HEAD, EYES] = [0.8, 0.6]
const tidy = (value: number) => Math.round(value * 1000) / 1000

/** Stays as it is until the action's end; in a loop, from round to round. */
const held = (part: Part, kind: string, seconds: number, amount: number): Asked => ({ row: 'her', part, kind, start: 0, duration: seconds, amount, then: 'hold' })
const said = (kind: string, start: number, duration: number, amount: number): Asked => ({ row: 'mouth', kind, start, duration, amount })

/** Which way she looks, by compass on the picture as the player's clips are named: north is up, east is right. */
const LOOKS = [
  ['n', 'up', 'up'], ['ne', 'up-right', 'right'], ['e', 'turn-right', 'right'], ['se', 'down-right', 'right'],
  ['s', 'down', 'down'], ['sw', 'down-left', 'left'], ['w', 'turn-left', 'left'], ['nw', 'up-left', 'left'],
] as const

/** Someone talking on: two short runs of sounds and a breath between, its shapes and lengths as speech has them. */
const TALK: readonly [string, number, number][] = [
  ['a', 0.14, 0.62], ['i', 0.11, 0.6], ['e', 0.13, 0.55], ['closed', 0.07, 1], ['a', 0.17, 0.75], ['u', 0.12, 0.6], ['narrow', 0.09, 0.7], ['i', 0.12, 0.6], ['o', 0.2, 0.66],
  ['', 0.34, 0],
  ['o', 0.13, 0.55], ['closed', 0.07, 1], ['e', 0.12, 0.6], ['a', 0.15, 0.7], ['i', 0.1, 0.55], ['u', 0.12, 0.6], ['a', 0.13, 0.55], ['narrow', 0.08, 0.7], ['e', 0.14, 0.6], ['a', 0.21, 0.6],
]
function talking(): Asked[] {
  let at = 0.24
  const mouth = TALK.flatMap(([kind, long, amount]) => {
    const start = tidy(at)
    at += long
    return kind ? [said(kind, start, long, amount)] : []
  })
  return [
    ...mouth,
    { row: 'her', part: 'head', kind: 'nod', start: 0.3, duration: 0.7, amount: 0.22 },
    { row: 'her', part: 'head', kind: 'tilt-right', start: 1.55, duration: 1.3, amount: 0.22 },
    { row: 'her', part: 'body', kind: 'forward', start: 0.2, duration: 2.6, amount: 0.18 },
  ]
}

const once = (clip: string, group: Group, kind: string, seconds: number, segments: readonly Asked[]): ReadyAction => ({ clip, group, kind, loop: false, seconds, segments })
const round = (clip: string, group: Group, kind: string | undefined, segments: readonly Asked[]): ReadyAction => ({ clip, group, kind, loop: true, seconds: BREATH, segments })

export const READY_ACTIONS: readonly ReadyAction[] = [
  round('idle', 'idle', undefined, []),
  ...FACES.map(face => round(`idle-${face}`, 'idle', face, [held('face', face, BREATH, face === 'surprised' ? 0.8 : 0.9)])),
  round('talk', 'talk', undefined, talking()),
  round('talk-smile', 'talk', 'smile', [...talking(), held('face', 'smile', BREATH, 0.6)]),
  ...MOUTH_SHAPES.map(shape => once(`mouth-${shape}`, 'mouth', shape, MOUTH, [said(shape, 0, MOUTH, 1)])),
  once('mouth-rest', 'mouth', 'rest', MOUTH, []),
  ...FACES.map(face => once(face, 'face', face, TURN, [held('face', face, TURN, 1)])),
  once('blink', 'face', 'blink', 0.5, [{ row: 'her', part: 'face', kind: 'blink', start: 0.05, duration: 0.2, amount: 1 }]),
  ...LOOKS.map(([way, head, eyes]) => {
    const slanted = way.length === 2
    return once(`look-${way}`, 'look', head, TURN, [held('head', head, TURN, slanted ? tidy(HEAD * Math.SQRT1_2 / SLANTED) : HEAD), held('gaze', eyes, TURN, slanted ? tidy(EYES * Math.SQRT1_2) : EYES)])
  }),
]

export const readyAction = (clip: string): ReadyAction | undefined => READY_ACTIONS.find(each => each.clip === clip)

export const IDLE = readyAction('idle')!

/** One with nothing in it yet: she breathes and blinks. */
export const BLANK: ReadyAction = { clip: 'action', group: 'idle', loop: true, seconds: BREATH, segments: [] }

/** `action` with her seen as she is in `film`, and as often a second; where a loop of it does not come out whole at that, 30 times. */
export function seenAs(film: Film, action: Film): Film {
  const like = { ...action, figure: film.figure, stand: film.stand, frame: film.frame }
  return wrongAction(like) ? { ...like, frame: { ...film.frame, fps: 30 } } : like
}

/** `ready` as an action of its own, of the same figure as `film` and seen as she is there. */
export const likeThat = (film: Film, { clip, loop, seconds, segments }: ReadyAction): Film =>
  done(seenAs(film, { ...film, seconds, segments: [], mouthShift: undefined, mouthSize: undefined, action: { clip, loop } }), segments.map(segment => ({ do: 'add', segment })), 'auto')

/** How wide an action's pictures can be, pixels. */
export const WIDTHS = [256, 512, 768, 1024] as const

/** The frame of an action of a figure with such a canvas: all of it, `width` across. Its sizes are even. */
export function frameOf(canvas: { width: number, height: number }, width: number): Pick<Film['frame'], 'width' | 'height'> {
  return { width, height: Math.max(16, 2 * Math.round(width * canvas.height / canvas.width / 2)) }
}
/** All of her canvas, where the player draws it. */
export const WHOLE: Film['stand'] = { x: 0.5, y: 1, size: 1 }
