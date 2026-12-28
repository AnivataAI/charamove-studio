// How one comes on screen and goes off it again, each time they are seen: across the edge of what is seen, or growing
// from their foot. The picture of them is moved whole (`carried`), and they move with it (`swung`): the head turned the
// way they go, the body behind it, and a little past where they stop, so that hair and clothes swing out.

import type { Box, Drawn } from './camera.ts'
import type { Film, Segment, Way } from './document.ts'
import { ofWhom, plainOf, showsOf, standing, visitBy } from './cast.ts'
import { endOf } from './document.ts'
import { fillsOf } from './turned.ts'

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
  const fills = fillsOf(film, her, place)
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
/** Before they are seen they turn to how they come in for so long (s), and are at rest so long after they are gone; so long before they go they turn to it. */
const READY = 0.5
const RESTS = 0.5
const TURNS = 0.3
/** As fast as this (s) they swing as far as they do; slower, less. */
const QUICK = 0.8

/** A while one is on screen: the times they are seen that follow at once, without coming or going between, are one. */
interface Stay { start: number, end: number, enter?: Way, leave?: Way, into: number, out: number }
const known = new WeakMap<Film, Stay[]>()
function staysOf(film: Film): Stay[] {
  film = plainOf(film)
  let stays = known.get(film)
  if (stays) return stays
  stays = []
  for (const visit of film.action ? [] : showsOf(film, ofWhom(film))) {
    const last = stays.at(-1)
    const [into, out] = lengths(visit)
    if (last && last.out === 0 && into === 0 && visit.start - last.end < 0.002) Object.assign(last, { end: Math.max(last.end, endOf(visit)), leave: visit.leave, out })
    else stays.push({ start: visit.start, end: endOf(visit), enter: visit.enter, leave: visit.leave, into, out })
  }
  known.set(film, stays)
  return stays
}
/** Whether what moves otherwise at `to` than at `from` is seen to: on screen at both, and all the time between. */
export function stays(film: Film, from: number, to: number): boolean {
  const all = staysOf(film)
  return all.length === 0 || all.some(({ start, end }) => start <= from + 0.0005 && to < end - 0.0005)
}

/** What the way they come or go does to their body and head at `time`, added to all else. */
export function swung(film: Film, time: number): Swing | null {
  const all = staysOf(film)
  let swing: Swing | null = null
  for (const [index, stay] of all.entries()) {
    if (!(stay.enter && stay.into > 0) && !(stay.leave && stay.out > 0)) continue
    // While they are not seen they go from how they went to how they will come.
    const [ready, rests] = [Math.min(READY, stay.start - (all[index - 1]?.end ?? -Infinity)), Math.min(RESTS, (all[index + 1]?.start ?? Infinity) - stay.end)]
    const [before, after] = [stay.start - time, time - stay.end + 0.0005]
    const share = before > 0.0005 ? (ready > 0.002 ? soft(1 - before / ready) : 0) : after >= 0 ? (rests > 0.002 ? 1 - soft(after / rests) : 0) : 1
    if (!(share > 0)) continue
    swing ??= {}
    for (const [name, value] of Object.entries(during(stay, Math.max(stay.start, Math.min(stay.end, time)))) as [keyof Swing, number][]) swing[name] = (swing[name] ?? 0) + value * share
  }
  // As in a mirror they turn the other way: it is the way they go that counts.
  if (swing && standing(film, time).stand.flip) for (const name of ['headYaw', 'headRoll', 'bodyLean'] as const) if (swing[name]) swing[name] = -swing[name]
  return swing
}

function during({ start, end, enter, leave, into, out }: Stay, time: number): Swing {
  const swing: Swing = {}
  const add = (more: Swing) => { for (const [name, value] of Object.entries(more) as [keyof Swing, number][]) swing[name] = (swing[name] ?? 0) + value }
  const since = time - start
  if (enter && into > 0) {
    const at = since / into
    /** How fast they still go; and past it, that they stop. */
    const going = Math.max(0, 1 - at) ** 2
    const stops = swell((since - 0.6 * into) / (0.4 * into + 0.55))
    const much = Math.max(0.4, Math.min(1, QUICK / into))
    if (enter === 'left' || enter === 'right') {
      const to = enter === 'left' ? 1 : -1
      add({ headYaw: to * 0.55 * (1 - soft((at - 0.4) / 0.6)), bodyLean: to * much * (0.3 * stops - 0.9 * going), headRoll: to * much * (0.28 * stops - 0.5 * going) })
    } else if (enter === 'above') {
      const lands = swell((since - FALLS * into) / (0.28 * into + 0.35))
      const falls = 1 - soft((at - FALLS + 0.15) / 0.3)
      add({ bodyLift: 0.3 * falls - 0.6 * lands, headPitch: 0.25 * falls - 0.5 * lands })
    } else {
      const far = enter === 'pop' ? 0.6 : 1
      add({ bodyLift: far * much * (0.55 * stops - 0.7 * going), headPitch: far * much * (0.25 * stops - 0.45 * going) })
    }
  }
  if (leave && out > 0) {
    const goes = time - end + out
    /** They turn to it, then are gone faster and faster. */
    const turns = soft((goes + TURNS) / (TURNS + 0.2 * out))
    const going = Math.max(0, Math.min(1, goes / out)) ** 2
    const much = Math.max(0.4, Math.min(1, QUICK / out))
    if (leave === 'left' || leave === 'right') {
      const to = leave === 'left' ? -1 : 1
      add({ headYaw: to * 0.6 * turns, bodyLean: to * much * (0.4 * turns - 1.1 * going), headRoll: to * much * (0.15 * turns - 0.5 * going) })
    } else {
      // Down they duck, and to go up too, before they are off.
      add(leave === 'above' ? { bodyLift: 1.1 * going - 0.5 * turns, headPitch: 0.6 * going - 0.35 * turns } : { bodyLift: -0.5 * turns, headPitch: -0.35 * turns })
    }
  }
  return swing
}
