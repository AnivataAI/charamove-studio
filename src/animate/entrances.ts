// How one comes on screen and goes off it again, each time they are seen: across the edge of what is seen, or growing
// from their foot. The picture of them is moved whole (`carried`), and they move with it (`swung`): the head turned the
// way they go, the body behind it, and a little past where they stop, so that hair and clothes swing out.

import type { Box, Drawn } from './camera.ts'
import type { Film, Segment, Way } from './document.ts'
import { ofWhom, visitBy } from './cast.ts'
import { endOf } from './document.ts'

/** How long each takes where it is not said, seconds: to come, and to go. */
const TAKES: Record<Way | 'fade', readonly [number, number]> = { fade: [0.4, 0.4], left: [0.7, 0.6], right: [0.7, 0.6], below: [0.7, 0.6], above: [0.75, 0.6], pop: [0.45, 0.35] }

/** What may be asked for: at once, or fading, too. */
export type Passage = 'cut' | 'fade' | Way
export const PASSAGES: readonly Passage[] = ['cut', 'fade', 'left', 'right', 'below', 'above', 'pop']
export const passageOf = ({ enter, leave, fadeIn = 0, fadeOut = 0 }: Pick<Segment, 'enter' | 'leave' | 'fadeIn' | 'fadeOut'>, out: boolean): Passage => ((out ? fadeOut : fadeIn) > 0 ? (out ? leave : enter) ?? 'fade' : 'cut')
/** What of a time they are seen says that they come, or go, by `way`; as long as is usual for it. */
export function passing(way: Passage, out: boolean): Partial<Segment> {
  const [how, long] = [way === 'cut' || way === 'fade' ? undefined : way, way === 'cut' ? undefined : TAKES[way]?.[out ? 1 : 0]]
  return out ? { leave: how, fadeOut: long } : { enter: how, fadeIn: long }
}

/** How long it takes to come and to go: both within the time they are seen. */
function lengths({ duration, fadeIn = 0, fadeOut = 0 }: Segment): [number, number] {
  const over = Math.max(1, (fadeIn + fadeOut) / duration)
  return [fadeIn / over, fadeOut / over]
}

/** A thing that grows is there after this share of its way. */
const THERE = 0.35
/** How much of one is seen at `time` of `visit`, 0 to 1. One who comes across the edge is there from the first. */
export function shareOf(visit: Segment, time: number): number {
  const { start, enter, leave } = visit
  const { fadeIn = 0, fadeOut = 0 } = visit
  const [into, out] = enter || leave ? lengths(visit) : [fadeIn, fadeOut]
  const by = (way: Way | undefined, share: number) => (way === undefined ? share : way === 'pop' ? share / THERE : 1)
  return Math.max(0, Math.min(1, into > 0 ? by(enter, (time - start) / into) : 1, out > 0 ? by(leave, (endOf(visit) - time) / out) : 1))
}

/** From above one falls for this share of it, then comes up again a little, by so much of their height. */
const FALLS = 0.72
const BOUNCE = 0.03
/** One that grows begins so large, and goes this much past where it ends. */
const SMALL = 0.55
const PAST = 1.9
/** So much of their height beyond the edge, for what swings out. */
const BEYOND = 0.04

/** Whether one is on the way at `time` of `visit`, and how far they are there: 0 not at all, 1 all. */
export function onWay(visit: Segment, time: number): { way: Passage, out: boolean, at: number } | null {
  const [into, out] = lengths(visit)
  const [since, left] = [time - visit.start, endOf(visit) - time]
  if (left < out) return { way: visit.leave ?? 'fade', out: true, at: Math.max(0, left / out) }
  return since < into ? { way: visit.enter ?? 'fade', out: false, at: Math.max(0, since / into) } : null
}

const THERE_ALREADY = (box: Box) => box
/**
 * Where on the way what is at a place in the frame is, as `film` has one at `time`: `view` is what is seen of the frame.
 * It is farther than its edge that they come from, however near the shot is.
 */
export function carried(film: Film, her: Drawn, place: Box, time: number, view: Box): (box: Box) => Box {
  const visit = film.action ? undefined : visitBy(film, ofWhom(film), time)
  const now = visit && onWay(visit, time)
  if (!now || now.way === 'fade' || now.way === 'cut') return THERE_ALREADY
  const { way, out: goes, at } = now
  if (way === 'pop') {
    // It comes a little past what it is, and goes the same way back.
    const grown = 1 + (PAST + 1) * (at - 1) ** 3 + PAST * (at - 1) ** 2
    const scale = SMALL + (1 - SMALL) * grown
    const foot = { x: place.x + place.width / 2, y: place.y + place.height }
    return box => ({ x: foot.x + (box.x - foot.x) * scale, y: foot.y + (box.y - foot.y) * scale, width: box.width * scale, height: box.height * scale })
  }
  const { x, y, width, height } = her.fills ?? { x: 0, y: 0, width: 1, height: 1 }
  const fills = { x: place.x + x * place.width, y: place.y + y * place.height, width: width * place.width, height: height * place.height }
  const beyond = BEYOND * place.height
  const far = {
    left: { x: view.x - fills.x - fills.width - beyond, y: 0 },
    right: { x: view.x + view.width - fills.x + beyond, y: 0 },
    above: { x: 0, y: view.y - fills.y - fills.height - beyond },
    below: { x: 0, y: view.y + view.height - fills.y + beyond },
  }[way]
  // Fast at the edge, slow where they stand, both ways; what falls is fastest as it lands.
  let share = (1 - at) ** 3
  let up = 0
  if (way === 'above' && !goes) {
    share = at < FALLS ? 1 - (at / FALLS) ** 2 : 0
    const back = Math.max(0, (at - FALLS) / (1 - FALLS))
    up = 4 * back * (1 - back) * BOUNCE * fills.height
  }
  return box => ({ ...box, x: box.x + far.x * share, y: box.y + far.y * share - up })
}

const soft = (value: number) => {
  const x = Math.max(0, Math.min(1, value))
  return x * x * (3 - 2 * x)
}
/** There and back while `value` goes from 0 to 1. */
const swell = (value: number) => (value > 0 && value < 1 ? Math.sin(Math.PI * value) ** 2 : 0)

export type Swing = Partial<Record<'headYaw' | 'headPitch' | 'headRoll' | 'bodyLean' | 'bodyLift', number>>
/** Before they are seen they are as they will come in; so long (s) before they go they turn to it. */
const READY = 0.5
const TURNS = 0.3
/** As fast as this (s) they swing as far as they do; slower, less. */
const QUICK = 0.8
/** What the way they come or go does to their body and head at `time`, added to all else. */
export function swung(film: Film, time: number): Swing | null {
  if (film.action) return null
  const visit = visitBy(film, ofWhom(film), time)
  if (!visit || !(visit.enter || visit.leave)) return null
  const [into, out] = lengths(visit)
  const swing: Swing = {}
  const add = (more: Swing) => { for (const [name, value] of Object.entries(more) as [keyof Swing, number][]) swing[name] = (swing[name] ?? 0) + value }
  const since = time - visit.start
  if (visit.enter && into > 0) {
    const at = since / into
    /** How fast they still go; and past it, that they stop. */
    const going = since < 0 ? soft(1 + since / READY) : Math.max(0, 1 - at) ** 2
    const stops = swell((since - 0.6 * into) / (0.4 * into + 0.55))
    const much = Math.max(0.4, Math.min(1, QUICK / into))
    if (visit.enter === 'left' || visit.enter === 'right') {
      const to = visit.enter === 'left' ? 1 : -1
      const faces = since < 0 ? going : 1 - soft((at - 0.4) / 0.6)
      add({ headYaw: to * 0.55 * faces, bodyLean: to * much * (0.45 * stops - 0.9 * going), headRoll: to * much * (0.28 * stops - 0.5 * going) })
    } else if (visit.enter === 'above') {
      const lands = swell((since - FALLS * into) / (0.28 * into + 0.35))
      const falls = since < 0 ? going : 1 - soft((at - FALLS + 0.15) / 0.3)
      add({ bodyLift: 0.3 * falls - 0.6 * lands, headPitch: 0.25 * falls - 0.5 * lands })
    } else {
      const far = visit.enter === 'pop' ? 0.6 : 1
      add({ bodyLift: far * much * (0.55 * stops - 0.7 * going), headPitch: far * much * (0.25 * stops - 0.45 * going) })
    }
  }
  if (visit.leave && out > 0) {
    const goes = time - endOf(visit) + out
    /** They turn to it, then are gone faster and faster. */
    const turns = soft((goes + TURNS) / (TURNS + 0.2 * out))
    const going = Math.max(0, Math.min(1, goes / out)) ** 2
    const much = Math.max(0.4, Math.min(1, QUICK / out))
    if (visit.leave === 'left' || visit.leave === 'right') {
      const to = visit.leave === 'left' ? -1 : 1
      add({ headYaw: to * 0.6 * turns, bodyLean: to * much * (0.4 * turns - 1.1 * going), headRoll: to * much * (0.15 * turns - 0.5 * going) })
    } else {
      // Down they duck, and to go up too, before they are off.
      add(visit.leave === 'above' ? { bodyLift: 1.1 * going - 0.5 * turns, headPitch: 0.6 * going - 0.35 * turns } : { bodyLift: -0.5 * turns, headPitch: -0.35 * turns })
    }
  }
  return swing
}
