// What a shot does with the picture besides being near something: it leans to a side, is held by hand, comes nearer with
// the beat, and has what stands far behind go less than what is near. By the film and the time alone, as the shot is.

import type { Box } from './camera.ts'
import type { Film, Segment } from './document.ts'
import type { Pulse } from './pulse.ts'
import { beatAt, noised } from '../scenes/sense.js'
import { pulseOf } from './pulse.ts'

/** What is seen: a part of the picture, leaning so many degrees; `behind`: what of the picture what stands behind them is seen by, where that is another. */
export interface View extends Box { roll?: number, behind?: Box }
/** What is told of the camera on top of what a shot is of (steer.ts): aside and down in shares of what is seen, how much nearer, and how far aside it goes at most. */
export interface Going { x: number, y: number, zoom: number, aside: number, down: number }

/** `most`: the farthest it leans all along; `slide`: how far what stands behind has gone aside, −1 to 1, `slides` where it goes at all. */
export interface Lens { roll: number, most: number, depth: number, slide: number, slides: number, hand: number, beat: number }
export const PLAIN: Lens = { roll: 0, most: 0, depth: 0, slide: 0, slides: 0, hand: 0, beat: 0 }

/** The farthest one leans, degrees. */
export const MOST_ROLL = 20
/** With all the depth there is, what stands behind comes nearer by so much less. */
const FLAT = 0.7
/** What stands behind goes so far aside at most, in shares of what is seen, while the camera goes around someone. */
const SLIDES = 0.1
/** Held by hand it goes so far aside, comes so much nearer and leans so far (degrees) at most. */
const HAND = { aside: 0.014, near: 0.014, roll: 0.7 }
/** With a beat it comes so much nearer. */
const BEAT = 0.045

const bounded = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))
export const isAround = (move: Segment['move']): move is 'around-left' | 'around-right' => move === 'around-left' || move === 'around-right'
/** Which way what stands behind goes while the camera goes around them: the way the camera goes, as they stay in the middle. */
const wayOf = (move: Segment['move']) => (move === 'around-left' ? -1 : 1)
/** Where that begins, when it is not said: as far to the one side as it goes to the other. */
const from = ({ move, amount, slide }: Segment) => slide ?? -wayOf(move) * amount
const slidAt = (shot: Segment, gone: number) => bounded(from(shot) + wayOf(shot.move) * 2 * shot.amount * gone, -1, 1)

/** What `shot` does by itself, `gone` of its way behind it. */
export function lensOf(shot: Segment, gone: number): Lens {
  const { roll = 0, turn = 0, leans = 0, depth = 0, hand = 0, beat = 0, keys } = shot
  const around = isAround(shot.move)
  return { roll: roll + turn * gone, most: Math.max(leans, Math.abs(roll), Math.abs(roll + turn), ...(keys?.roll ?? []).map(({ value }) => Math.abs(value))), depth, slide: around ? slidAt(shot, gone) : 0, slides: around ? 1 : 0, hand, beat }
}

/** What to set of the halves of a shot, cut in two with `gone` of its way behind it. */
export function halvesOfLens(shot: Segment, gone: number, fine: (value: number) => number): [Partial<Segment>, Partial<Segment>] {
  const { roll = 0, turn } = shot
  // Both keep in mind how far it leans in all: the picture is as much nearer for it all along.
  const leans = lensOf(shot, 0).most
  const turned = turn === undefined ? [{}, {}] : [{ turn: fine(turn * gone), leans }, { roll: fine(roll + turn * gone), turn: fine(turn * (1 - gone)), leans }]
  if (!isAround(shot.move)) return [turned[0], turned[1]]
  return [{ ...turned[0], slide: fine(from(shot)), amount: fine(shot.amount * gone) }, { ...turned[1], slide: fine(slidAt(shot, gone)), amount: fine(shot.amount * (1 - gone)) }]
}

/** One lens passing into another. */
export const between = (a: Lens, b: Lens, share: number): Lens => Object.fromEntries(Object.entries(b).map(([name, value]) => [name, a[name as keyof Lens] + (value - a[name as keyof Lens]) * share])) as unknown as Lens

const pulses = new WeakMap<Film['segments'], { media: Film['media'], seconds: number, pulse: Pulse | null }>()
function pulseIn(film: Pick<Film, 'segments' | 'media' | 'seconds'>): Pulse | null {
  let had = pulses.get(film.segments)
  if (!had || had.media !== film.media || had.seconds !== film.seconds) pulses.set(film.segments, had = { media: film.media, seconds: film.seconds, pulse: pulseOf(film) })
  return had.pulse
}

/** How it is held at `time`; and the lens, leaning as the hand does. */
export function heldAt(film: Pick<Film, 'segments' | 'media' | 'seconds'>, time: number, lens: Lens): [Going, Lens] {
  const { hand, beat } = lens
  const going: Going = { x: 0, y: 0, zoom: 1, aside: 0, down: 0 }
  if (hand > 0) {
    // It wanders slowly, with a little unrest on top.
    const way = (seed: number) => (noised(time * 0.35, seed) * 0.8 + noised(time * 1.3, seed + 7) * 0.2) * 2 - 1
    Object.assign(going, { x: way(1) * HAND.aside * hand, y: way(2) * HAND.aside * hand, zoom: 1 + (way(3) + 1) / 2 * HAND.near * hand, aside: HAND.aside * hand, down: HAND.aside * hand })
    lens = { ...lens, roll: lens.roll + way(4) * HAND.roll * hand, most: lens.most + HAND.roll * hand }
  }
  const pulse = beat > 0 ? pulseIn(film) : null
  if (pulse) {
    const { known, pulse: much, inBar, loud } = beatAt({ beats: pulse.beats, bars: pulse.bars, inBar: pulse.bar, each: pulse.each }, time)
    if (known) going.zoom *= 1 + BEAT * beat * much * (inBar === 0 ? 1 : 0.5) * (0.5 + 0.5 * Math.min(1, loud))
  }
  return [going, lens]
}

/** How much nearer than the shot, itself `zoom` times nearer than the picture, it is seen at most: what is drawn is drawn as large as that needs. */
export function nearestOf(shot: Segment, frame: Film['frame'], zoom: number): number {
  const { hand = 0, beat = 0 } = shot
  const most = lensOf(shot, 0).most + HAND.roll * hand
  return (1 + BEAT * beat) * (1 + HAND.near * hand) * (1 + 2 * HAND.aside * hand) * (most === 0 ? 1 : 1 / leaning(frame, { width: frame.width / zoom, height: frame.height / zoom }, most))
}

/** How far a picture of `width` and `height` that leans goes to each side of its middle. */
function reach({ width, height }: { width: number, height: number }, roll: number): { x: number, y: number } {
  const [cos, sin] = [Math.cos(roll * Math.PI / 180), Math.abs(Math.sin(roll * Math.PI / 180))]
  return { x: (width * cos + height * sin) / 2, y: (width * sin + height * cos) / 2 }
}
/** How much smaller `box` must be to lean so far within the picture; 1 where it can. */
function leaning(frame: Pick<Film['frame'], 'width' | 'height'>, box: { width: number, height: number }, roll: number): number {
  const { x, y } = reach(box, roll)
  return Math.min(1, frame.width / 2 / x, frame.height / 2 / y)
}
/** `box` leaning so that nothing beside the picture is seen. */
function leant(frame: Film['frame'], box: Box, roll: number, most: number): Box {
  const less = leaning(frame, box, most)
  const [width, height] = [box.width * less, box.height * less]
  const { x, y } = reach({ width, height }, roll)
  const at = { x: bounded(box.x + box.width / 2, x, frame.width - x), y: bounded(box.y + box.height / 2, y, frame.height - y) }
  return { x: at.x - width / 2, y: at.y - height / 2, width, height }
}

/** What stands far behind is seen by, where they are seen by `box`: as if it were farther away than they are. */
function behindOf(frame: Film['frame'], box: Box, { depth, slide, slides }: Lens): Box {
  const zoom = frame.width / box.width
  const wide = frame.width / zoom ** (1 - FLAT * depth)
  const share = frame.width - box.width < 0.01 ? 1 - FLAT * depth : (frame.width - wide) / (frame.width - box.width)
  let far: Box = { x: box.x * share, y: box.y * share, width: frame.width + (box.width - frame.width) * share, height: frame.height + (box.height - frame.height) * share }
  if (slides > 0) {
    // There is room for it on both sides all along, so that it does not come nearer on its way.
    const middle = { x: far.x + far.width / 2, y: far.y + far.height / 2 }
    const free = Math.min(1, Math.min(middle.x, frame.width - middle.x) / far.width / (0.5 + SLIDES * slides))
    const less = Math.max(1 / (1 + 2 * SLIDES * slides), free)
    const [width, height] = [far.width * less, far.height * less]
    far = { x: bounded(middle.x - slide * SLIDES * slides * width - width / 2, 0, frame.width - width), y: bounded(middle.y - height / 2, 0, frame.height - height), width, height }
  }
  return far
}

/** What is seen where the camera is at `box` with `lens`. */
export function seenBy(frame: Film['frame'], box: Box, lens: Lens): View {
  const { roll, most, depth, slides } = lens
  const apart = depth > 0 || slides > 0
  if (most === 0 && !apart) return box
  const lean = (box: Box) => (most > 0 ? leant(frame, box, roll, most) : box)
  return { ...lean(box), ...(most > 0 ? { roll } : {}), ...(apart ? { behind: lean(behindOf(frame, box, lens)) } : {}) }
}

/** Where `at` of what is seen, in shares of it, is in the picture. */
export function onPicture({ x, y, width, height, roll = 0 }: View, at: { x: number, y: number }): { x: number, y: number } {
  const by = turned({ x: (at.x - 0.5) * width, y: (at.y - 0.5) * height }, -roll)
  return { x: x + width / 2 + by.x, y: y + height / 2 + by.y }
}
/** `by` turned so many degrees clockwise. */
export function turned({ x, y }: { x: number, y: number }, degrees: number): { x: number, y: number } {
  const [cos, sin] = [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}
/** Where `box` of the picture is seen: its middle where it goes to, as large as it is there. `size`: of what it is seen on. */
export function onScreen(view: View, box: Box, size: { width: number, height: number }): Box {
  const by = size.width / view.width
  const at = turned({ x: (box.x + box.width / 2 - view.x - view.width / 2) * by, y: (box.y + box.height / 2 - view.y - view.height / 2) * by }, view.roll ?? 0)
  return { x: size.width / 2 + at.x - box.width * by / 2, y: size.height / 2 + at.y - box.height * by / 2, width: box.width * by, height: box.height * by }
}
/** All of the picture that is seen somewhere in `view`: larger than it where that leans. */
export function around(view: View): Box {
  if (!view.roll) return view
  const { x, y } = reach(view, view.roll)
  return { x: view.x + view.width / 2 - x, y: view.y + view.height / 2 - y, width: 2 * x, height: 2 * y }
}
