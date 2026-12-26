// What she is set to at a moment of a film: a pure function of the film and the time, so that the
// preview, the export and what an agent looks at are the same. The figure goes to what she is set
// to in her own time, a little late: what is asked here is asked that much ahead (LEADS).

import type { Anime25DDriver } from '@myriad-you/figure-player'
import type { Film, Part, Segment } from './document.ts'
import type { Faces } from '../faces.ts'
import type { Mouth } from './mouthShapes.ts'
import { ARM_VARIANT_DRIVERS } from '@myriad-you/figure-player/internals'
import { DRAWN_WHOLE, USUAL } from '../faces.ts'
import { SLANTED, withinReach } from '../looking.ts'
import { BREATH, endOf } from './document.ts'
import { curveAt } from './curve.ts'
import { lineAt, partOf } from './lines.ts'
import { around, loops, once } from './loop.ts'
import { mouthOf, PAUSE, SHUT } from './mouthShapes.ts'
import { STEP, stepOf } from './runUp.ts'

/** How long (s) each part takes to go to what is asked and back, where a segment does not say. */
export const FADES: Record<Part, readonly [number, number]> = {
  head: [0.3, 0.4],
  body: [0.45, 0.6],
  face: [0.2, 0.3],
  gaze: [0.08, 0.12],
  // The player raises a drawn arm in its own time (ARM_TIME), whatever is asked.
  gesture: [0.3, 0.3],
  light: [0.4, 0.4],
}
/** How long the player takes to raise or lower a drawn arm, seconds. */
export const ARM_TIME = 0.3
/** How late the player is with each part, seconds. */
const LEADS: Record<Part, number> = { head: 0.05, body: 0.07, face: 0.03, gaze: 0, gesture: 0, light: 0 }
/** And how much later with what goes to and fro all along, which it never quite catches up with. */
export const SWING_LEADS: Partial<Record<Part, number>> = { head: 0.09, body: 0.07 }

/** How long before it is heard a vowel's shape is asked for; rounded lips take longer, the first after a pause longest. */
const VOWEL_LEAD = 0.07
const ROUND_LEAD = 0.1
const FIRST_LEAD = 0.12
/** Lips are shut early and stay so until just before they burst open. */
const SHUT_LEAD = 0.05
const SHUT_TAIL = 0.015
/** A vowel opens within this long; held longer than LONG, it comes down a little. */
const OPENING = 0.15
const LONG = 0.35
const HELD_SHARE = 0.85

/** How much of her idle sway is left while her head or body is moved. */
const SWAY_LEFT = 0.2

type Driver = Partial<Anime25DDriver>
type Values = { [Name in keyof Anime25DDriver as Anime25DDriver[Name] extends number ? Name : never]?: number }

const POSES: Record<string, Values> = {
  'turn-left': { headYaw: -1 }, 'turn-right': { headYaw: 1 },
  up: { headPitch: 1 }, down: { headPitch: -1 },
  'up-left': { headYaw: -SLANTED, headPitch: SLANTED }, 'up-right': { headYaw: SLANTED, headPitch: SLANTED },
  'down-left': { headYaw: -SLANTED, headPitch: -SLANTED }, 'down-right': { headYaw: SLANTED, headPitch: -SLANTED },
  'tilt-left': { headRoll: -1 }, 'tilt-right': { headRoll: 1 },
  'lean-left': { bodyLean: -1 }, 'lean-right': { bodyLean: 1 },
  forward: { bodyPitch: 1 }, back: { bodyPitch: -1 }, rise: { bodyLift: 1 }, sink: { bodyLift: -1 },
}
const GAZES: Record<string, Values> = { left: { gazeX: -1 }, right: { gazeX: 1 }, up: { gazeY: -1 }, down: { gazeY: 1 } }
/** What a value is while nothing asks for it, where it is not 0. */
const RESTS: Values = { lidL: 1, lidR: 1 }
/** What goes from −1 to 1; all else begins at 0. */
const BOTH_WAYS: ReadonlySet<string> = new Set<keyof Values>(['headYaw', 'headPitch', 'headRoll', 'bodyLean', 'bodyPitch', 'bodyLift', 'gazeX', 'gazeY', 'lipCurve', 'browLift'])

const HANDS_DOWN: Values = Object.fromEntries(Object.values(ARM_VARIANT_DRIVERS).flatMap(side => Object.values(side).map(name => [name, 0])))

function eased(share: number, { ease, curve }: Pick<Segment, 'ease' | 'curve'>): number {
  const x = Math.max(0, Math.min(1, share))
  if (curve) return curveAt(curve, x)
  if (ease === 'even') return x
  // Crisp: there soon, and settling; soft: slow at both ends.
  return ease === 'crisp' ? 1 - (1 - x) ** 3 : x * x * (3 - 2 * x)
}

/** How long `segment` takes to come and to go, seconds; together no longer than it is. */
export function fadesOf(segment: Segment): [number, number] {
  const [into, out] = FADES[segment.part ?? 'head']
  const [a, b] = [segment.fadeIn ?? into, segment.fadeOut ?? out]
  const over = segment.then === 'hold' ? 1 : (a + b) / segment.duration
  return over > 1 ? [a / over, b / over] : [Math.min(a, segment.duration), b]
}

/** Whether `kind` goes to and fro, rather than somewhere. */
export const swings = (kind: string) => kind === 'nod' || kind === 'shake' || kind === 'sway'

/** When `segment` is at its fullest, seconds into the film: what is put on a beat or a word. */
export function peakOf(segment: Segment): number {
  if (segment.peak !== undefined) return segment.start + segment.peak
  const each = segment.duration / (segment.repeat ?? 1)
  if (segment.kind === 'nod') return segment.start + each * NOD_PEAK
  if (swings(segment.kind)) {
    // Fullest at a quarter and at three of each time: the first of those it has all come by, or the one it is most there at.
    const [into, going] = fadesOf(segment)
    const out = segment.then === 'hold' ? 0 : going
    let [best, most] = [0, -1]
    for (let at = each / 4; at < segment.duration; at += each / 2) {
      const share = Math.min(1, into > 0 ? at / into : 1, out > 0 ? (segment.duration - at) / out : 1)
      if (share > most + 0.001) [best, most] = [at, share]
      if (share === 1) break
    }
    return segment.start + best
  }
  if (segment.row !== 'her') return segment.start
  return segment.start + fadesOf(segment)[0]
}
/** How far into a nod she is lowest. */
export const NOD_PEAK = 0.4

/** What a lane's segments hold at `time`: each with its share, the later over the earlier. By a curve it may be below 0 or over 1. */
function active(lane: readonly Segment[], time: number): { segment: Segment, share: number }[] {
  const found: { segment: Segment, share: number }[] = []
  for (const [index, segment] of lane.entries()) {
    if (segment.start > time) break
    const next = lane[index + 1]
    const [into, out] = fadesOf(segment)
    // Held, or with the next one right after it, it stays until that one is all there.
    const passes = next && (segment.then === 'hold' || next.start <= endOf(segment) + 0.1)
    const until = passes ? Math.max(endOf(segment), next.start + fadesOf(next)[0]) : segment.then === 'hold' ? Infinity : endOf(segment)
    if (time >= until) continue
    const coming = into > 0 ? eased((time - segment.start) / into, segment) : 1
    const left = passes || segment.then === 'hold' || out <= 0 ? 1 : (until - time) / out
    // By a curve it goes back to rest as it came: what is quick at first and goes past its end does so both ways.
    const going = segment.curve ? 1 - eased(1 - left, segment) : eased(left, segment.ease === 'crisp' ? { ease: 'soft' } : segment)
    // It has come before it goes: one of them is 1.
    found.push({ segment, share: coming === 1 ? going : coming })
  }
  return found
}

/** What `segment` asks for at `time`, at its fullest. */
function asks(segment: Segment, time: number, faces: Faces): Values {
  const { part, kind, amount } = segment
  if (swings(kind)) {
    const times = segment.repeat ?? 1
    const u = Math.max(0, Math.min(1, (time + (SWING_LEADS[part!] ?? 0) - segment.start) / segment.duration)) * times
    const way = u - Math.floor(u)
    if (kind === 'shake') return { headYaw: amount * Math.sin(2 * Math.PI * way) }
    if (kind === 'sway') return { bodyLean: amount * Math.sin(2 * Math.PI * way), headRoll: 0.35 * amount * Math.sin(2 * Math.PI * way) }
    const lowest = segment.peak !== undefined ? Math.max(0.15, Math.min(0.85, segment.peak * times / segment.duration)) : NOD_PEAK
    return { headPitch: -amount * Math.sin(Math.PI / 2 * (way < lowest ? way / lowest : (1 - way) / (1 - lowest))) ** 2 }
  }
  const full = part === 'gaze' ? GAZES[kind] : part === 'face' ? faces[kind] : POSES[kind]
  return Object.fromEntries(Object.entries(full ?? {}).map(([name, value]) => {
    const rest = RESTS[name as keyof Values] ?? 0
    return [name, rest + ((value as number) - rest) * (DRAWN_WHOLE.has(name) && amount > 0 ? 1 : amount)]
  }))
}

/** A film's segments by lane, in time; the same for the same segments. */
interface Lanes {
  parts: Record<'head' | 'body' | 'face' | 'gaze' | 'light', Segment[]>
  hands: Record<'L' | 'R', Segment[]>
  winds: Segment[]
  blinks: readonly number[]
  mouth: { segment: Segment, on: number, off: number, first: boolean }[]
}
const kept = new WeakMap<readonly Segment[], { seed: number, seconds: number, shift: number, way: string, fps: number, lanes: Lanes }>()
/** How a film ends: it stops, goes round, or stays where it is. */
const wayOf = ({ action }: Film) => (!action ? 'stops' : action.loop ? 'round' : 'stays')

function lanesOf(film: Film): Lanes {
  const [had, shift, way, { fps }] = [kept.get(film.segments), film.mouthShift ?? 0, wayOf(film), film.frame]
  if (had && had.seed === film.seed && had.seconds === film.seconds && had.shift === shift && had.way === way && had.fps === fps) return had.lanes
  const sorted = [...around(film, 1, 1)].sort((a, b) => a.start - b.start)
  const her = sorted.filter(({ row }) => row === 'her')
  const of = (part: Part) => her.filter(each => each.part === part && each.kind !== 'blink' && each.kind !== 'wind')
  const asked = her.filter(({ kind }) => kind === 'blink').map(({ start }) => start)
  const shut = her.filter(({ kind }) => kind === 'shut' || kind === 'laugh')
  const lanes: Lanes = {
    parts: { head: of('head'), body: of('body'), face: of('face'), gaze: of('gaze'), light: of('light') },
    hands: { L: of('gesture').filter(({ side }) => side !== 'R'), R: of('gesture').filter(({ side }) => side !== 'L') },
    winds: her.filter(({ kind }) => kind === 'wind'),
    blinks: [...asked, ...ownBlinks(film).filter(at => asked.every(each => Math.abs(each - at) > 1.2) && shut.every(each => at < each.start - 0.3 || at > endOf(each) + 0.3))].map(at => (film.action ? seenShut(at, fps) : at)).sort((a, b) => a - b),
    mouth: mouthTimes(sorted.filter(({ row }) => row === 'mouth'), shift, way === 'stays' ? film.seconds : Infinity),
  }
  kept.set(film.segments, { seed: film.seed, seconds: film.seconds, shift, way, fps, lanes })
  return lanes
}

/** So many steps after a blink begins both lids are shut, though one trails the other. */
const UNTIL_SHUT = 5
/**
 * A blink at about `at`, so that one of the frames of an action has both eyes shut. Few as its frames are, a blink
 * between two of them would be a wink that is held, or eyes half shut.
 */
export function seenShut(at: number, fps: number): number {
  // In the middle between two it is the later, each time round.
  const frame = Math.round((at + UNTIL_SHUT * STEP) * fps + 1e-6)
  return (Math.round(frame / fps / STEP) - UNTIL_SHUT) * STEP
}

/** When each shape of the mouth is asked for and let go of; one that goes on to `stays` is not. */
function mouthTimes(segments: readonly Segment[], shift: number, stays: number): Lanes['mouth'] {
  const times = segments.map((segment, index) => {
    const first = index === 0 || segment.start - endOf(segments[index - 1]) >= PAUSE
    const lead = segment.kind === 'closed' ? SHUT_LEAD : first ? FIRST_LEAD : segment.kind === 'u' || segment.kind === 'o' ? ROUND_LEAD : VOWEL_LEAD
    return { segment, first, on: segment.start + shift - lead, off: endOf(segment) + shift - (segment.kind === 'closed' ? SHUT_TAIL : 0.03) }
  })
  for (const [index, each] of times.entries()) {
    const next = times[index + 1]
    if (!next) break
    // Shut lips are kept until they burst; any other gives way as soon as the next is asked for.
    if (each.segment.kind === 'closed') next.on = Math.max(next.on, each.off)
    next.on = Math.max(next.on, each.on + 0.02)
    if (!next.first) each.off = next.on
    else each.off = Math.min(each.off, next.on)
  }
  const last = times.at(-1)
  if (last && endOf(last.segment) >= stays - 0.001) last.off = Infinity
  return times
}

/** A small generator of even numbers from 0 to 1: the same for the same seed. */
export function chances(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** When she blinks by herself: every three to six seconds, now and then twice; in a loop not where its ends meet. */
function ownBlinks(film: Film): number[] {
  const { seed, seconds, action } = film
  if (action && !action.loop) return []
  const chance = chances(seed)
  const blinks: number[] = []
  if (action) {
    for (let at = 0.8 + 1.6 * chance(); at < seconds - 0.8; at += 2.6 + 3.4 * chance()) blinks.push(at)
    return [-seconds, 0, seconds].flatMap(by => blinks.map(at => at + by))
  }
  for (let at = 1 + 2 * chance(); at < seconds; at += 2.6 + 3.4 * chance()) {
    blinks.push(at)
    if (chance() < 0.12) blinks.push(at + 0.32)
  }
  return blinks
}

/**
 * Whether she blinks after `from` and by `to`. The player shuts the lids itself then: asked for as a pose, they are
 * eased, and in so short a time never shut.
 */
export function blinksIn(film: Film, from: number, to: number): boolean {
  if (film.action?.lines) {
    const line = lineAt(film, to)
    return line !== undefined && to <= endOf(line) && blinksIn(partOf(film, line), ...[from, to].map(time => Math.round((time - line.start) * 1e6) / 1e6) as [number, number])
  }
  const { blinks } = lanesOf(film)
  if (loops(film)) {
    // By whole steps: of times taken round, one would be passed over now and then.
    const [round, begun, ended] = [film.seconds, from, to].map(stepOf)
    return blinks.some(blink => { const since = (ended - Math.ceil(blink / STEP - 1e-6)) % round; return (since + round) % round < ended - begun })
  }
  const last = blinks[lastBefore(blinks, to, at => at)]
  return last !== undefined && last > from
}

/** The last of `sorted` that is not after `time`, by when it begins; −1 for none. */
function lastBefore<T>(sorted: readonly T[], time: number, at: (value: T) => number): number {
  let [low, high] = [0, sorted.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (at(sorted[middle]) <= time) low = middle + 1
    else high = middle
  }
  return low - 1
}

/** The mouth at `time`: its shape and how far open; null when nothing is said about then. */
function mouthAt(mouth: Lanes['mouth'], time: number): { set: ReturnType<typeof mouthOf>, shape: Mouth | null } | null {
  if (mouth.length === 0) return null
  const now = mouth[lastBefore(mouth, time, ({ on }) => on)]
  if (!now || time >= now.off) return { set: SHUT, shape: null }
  const { segment, on } = now
  const since = time - on
  const opening = Math.min(1, 0.6 + 0.4 * since / OPENING)
  const held = now.off === Infinity ? 1 : 1 - (1 - HELD_SHARE) * Math.max(0, Math.min(1, (since - LONG) / 0.3))
  return { set: mouthOf(segment.kind as Mouth, segment.amount * opening * held), shape: segment.kind as Mouth }
}

export interface Moment {
  driver: Driver
  /** The light on her, by its name; null for none. */
  light: string | null
  mouth: Mouth | null
}

/** How much there is of each face at `time`, `whole` when it has fully come: for one whose faces are pictures. As one comes the one before it goes. */
export function facesAt(film: Film, time: number, whole: (segment: Segment) => number): ReadonlyMap<string, number> {
  const faces = new Map<string, number>()
  const now = time + LEADS.face
  for (const { segment, share } of active(lanesOf(film).parts.face, now)) {
    const mine = segment.amount > 0 ? bounded(share, 0) : 0
    for (const [kind, had] of faces) faces.set(kind, had * (1 - mine))
    faces.set(segment.kind, Math.max(faces.get(segment.kind) ?? 0, mine * whole(segment)))
  }
  return faces
}

const NONE: Segment[] = []
const NOTHING: Lanes = { parts: { head: [], body: [], face: [], gaze: [], light: [] }, hands: { L: [], R: [] }, winds: [], blinks: [], mouth: [] }

/** Her own slow sway, each `[control, how far, how fast (radians a second), from where]`. */
const SWAYS = [['headYaw', 0.1, 0.42, 0], ['headYaw', 0.04, 1.13, 0], ['headPitch', 0.07, 0.31, 1.7], ['headRoll', 0.1, 0.23, 0.5], ['bodyLean', 0.14, 0.19, 2.1]] as const

/** What she is set to at `time` of `film`. `faces`: hers. */
export function momentOf(film: Film, time: number, faces: Faces = USUAL): Moment {
  if (film.action?.lines) {
    // What the line does as an action of its own; she is at rest between two. Her breath goes on, or it would jump there.
    const line = lineAt(film, time)
    const moment = momentOf(line ? partOf(film, line) : { ...film, segments: NONE, action: { clip: 'rest', loop: false } }, line && time < endOf(line) ? Math.round((time - line.start) * 1e6) / 1e6 : 0, faces)
    return { ...moment, driver: { ...moment.driver, breathing: true } }
  }
  const way = wayOf(film)
  time = once(film, time)
  // An action that does not go round begins at rest, whatever is asked for ahead: a game goes from one to another there.
  const lanes = way === 'stays' && time <= 0 ? NOTHING : lanesOf(film)
  const values: Values = { headYaw: 0, headPitch: 0, headRoll: 0, bodyLean: 0, bodyPitch: 0, bodyLift: 0, gazeX: 0, gazeY: 0, lidL: 1, lidR: 1, eyeSmile: 0, eyeWide: 0, lipCurve: 0, browLift: 0, anger: 0, browTilt: 0, browTiltL: 0, browTiltR: 0, accentBlush: 0, eyeSqueeze: 0, maniac: 0, ...SHUT, ...HANDS_DOWN }
  let moved = 0
  for (const part of ['head', 'body', 'face', 'gaze'] as const) {
    const at = time + LEADS[part]
    // Each part by itself, over rest; then what two parts both move is added.
    const own: Values = {}
    for (const { segment, share } of active(lanes.parts[part], at)) {
      const wanted = asks(segment, at, faces)
      for (const name of new Set([...Object.keys(own), ...Object.keys(wanted)]) as Set<keyof Values>) {
        const rest = RESTS[name] ?? 0
        const from = own[name] ?? rest
        own[name] = from + ((wanted[name] ?? rest) - from) * share
      }
      if (part === 'head' || part === 'body') moved = Math.max(moved, bounded(share))
    }
    for (const [name, value] of Object.entries(own) as [keyof Values, number][]) values[name] = (values[name] ?? 0) + bounded(value, BOTH_WAYS.has(name) ? -1 : 0) - (RESTS[name] ?? 0)
  }

  // Her own slow sway, most of it gone while she is moved.
  const [sway, turn] = [1 - (1 - SWAY_LEFT) * moved, film.seed * 0.7]
  if (way === 'stops') {
    for (const [name, far, fast, from] of SWAYS) values[name]! += sway * far * Math.sin(time * fast + from + (fast === 1.13 ? 2 : 1) * turn)
  } else if (way === 'round') {
    // Whole times to and fro in a loop, as fast as else and so not as far, from rest and back to it.
    for (const [name, far, fast, from] of SWAYS) {
      const round = Math.max(1, Math.round(fast * film.seconds / (2 * Math.PI))) * 2 * Math.PI / film.seconds
      values[name]! += sway * far * Math.min(1, fast / round) * (Math.sin(time * round + from + turn) - Math.sin(from + turn))
    }
  }

  // What is said shapes the mouth, over what a face would do with it; its corners stay the face's.
  const said = mouthAt(lanes.mouth, time)
  if (said && (said.shape !== null || lanes.mouth.some(({ on, off }) => time > on - 1 && time < off + 1))) Object.assign(values, said.set, { maniac: 0 })

  for (const side of ['L', 'R'] as const) {
    const lane = lanes.hands[side]
    for (const [index, segment] of lane.entries()) {
      const name = ARM_VARIANT_DRIVERS[side][segment.kind as keyof typeof ARM_VARIANT_DRIVERS['L']]
      // Lowered before its end, or before the next one is raised.
      // Held all the way round a loop too: the player has a hand held up sway in its own time, which would not meet there.
      const until = Math.min(segment.then === 'hold' ? Infinity : endOf(segment), lane[index + 1]?.start ?? Infinity) - ARM_TIME
      values[name] = Math.max(values[name] ?? 0, time >= segment.start && time < Math.max(until, segment.start + 0.05) ? 1 : 0)
    }
  }
  const head = withinReach({ headYaw: bounded(values.headYaw!), headPitch: bounded(values.headPitch!) })
  const light = lanes.parts.light.findLast(({ start }) => start <= time)
  return {
    driver: { ...values, ...head, headRoll: bounded(values.headRoll!), idleSway: false, autoBlink: false, breathing: way !== 'stays' || film.seconds >= BREATH, talking: false, hairWind: way !== 'round' && lanes.winds.some(wind => time >= wind.start && time < endOf(wind)) },
    light: light && (light.then === 'hold' || time < endOf(light)) ? light.kind : null,
    mouth: said?.shape ?? null,
  }
}

const bounded = (value: number, least = -1) => Math.max(least, Math.min(1, value))
