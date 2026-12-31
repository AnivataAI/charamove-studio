// What she is set to at a moment of a film: a pure function of the film and the time, so that the
// preview, the export and what an agent looks at are the same. The figure goes to what she is set
// to in her own time, a little late: what is asked here is asked that much ahead (LEADS).

import type { Anime25DDriver } from '@charamove/player'
import type { Film, Part, Segment } from './document.ts'
import type { Faces } from '../faces.ts'
import type { Curve } from './recording.ts'
import type { Mouth } from './mouthShapes.ts'
import { ARM_VARIANT_DRIVERS } from '@charamove/player/internals'
import { isWhole, USUAL } from '../faces.ts'
import { drawingsOf, EYES_TAKEN, isLook, lives, lookAt, lookInLoop } from '../looks.ts'
import { actOf, isAct, isAdded } from '../livliv/acts.ts'
import { addedBy, fullestAt, isOnce, secondsOf } from '../moves.ts'
import { shifting, shiftSeconds, shiftShare, startOf } from '../shifts.ts'
import { SLANTED, withinReach } from '../looking.ts'
import { BREATH, endOf, goesAlong, intoLook, isWink, laneOf, wayOf as shiftOf } from './document.ts'
import { curveAt } from './curve.ts'
import { AS_ONE, cutAfter, cutsIn, cutsOf, cutsOut, STEP, stepOf } from './cuts.ts'
import { swung } from './entrances.ts'
import { lineAt, partOf } from './lines.ts'
import { around, loops, once } from './loop.ts'
import type { Control, ControlName } from './motion.ts'
import { askedOf, AT_EASE, CONTROL_NAMES, CONTROLS, hasLids, isRecorded } from './motion.ts'
import { mouthOf, PAUSE, SHUT } from './mouthShapes.ts'
import { limited, recordedAt, restOf } from './recording.ts'

/** How long (s) each part takes to go to what is asked and back, where a segment does not say. */
export const FADES: Record<Part, readonly [number, number]> = {
  performance: [0.3, 0.3],
  head: [0.3, 0.4],
  body: [0.45, 0.6],
  face: [0.2, 0.3],
  gaze: [0.08, 0.12],
  motion: [0.2, 0.3],
  // The player raises a drawn arm in its own time (ARM_TIME), whatever is asked.
  gesture: [0.3, 0.3],
  light: [0.4, 0.4],
  toggle: [0, 0],
}
/** An eye shuts for a wink sooner than a face comes. */
const WINK_FADES = [0.08, 0.14] as const
/** How long the player takes to raise or lower a drawn arm, seconds. */
export const ARM_TIME = 0.3
/** How late the player is with each part, seconds. */
const LEADS: Record<Part, number> = { performance: 0, head: 0.05, body: 0.07, face: 0.03, gaze: 0, motion: 0, gesture: 0, light: 0, toggle: 0 }
/** And how much later with what goes to and fro all along, which it never quite catches up with. */
export const SWING_LEADS: Partial<Record<Part, number>> = { head: 0.09, body: 0.07 }

/** What was recorded is of these parts, each control with how late the player is with it as it goes on moving, seconds, as measured. */
const RECORDED: Record<'head' | 'face' | 'gaze', readonly (readonly [Exclude<Curve, 'here'>, number])[]> = {
  head: [['headYaw', 0.11], ['headPitch', 0.11], ['headRoll', 0.11]],
  face: [['lidL', 0.055], ['lidR', 0.055], ['browLift', 0.055], ['eyeSmile', 0.055], ['eyeWide', 0.055], ['lipCurve', 0.085], ['jaw', 0.06], ['mouthWide', 0.045], ['mouthRound', 0.045]],
  gaze: [['gazeX', 0.02], ['gazeY', 0.02]],
}
/** However little of what was recorded is asked for, eyes that are shut are: all the way from this much on. */
const LIDS_FROM = 0.25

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
/** Those of a face that are of one side of it. */
const SIDED: Record<string, Values> = { 'wink-left': { lidL: 0 }, 'wink-right': { lidR: 0 }, 'brow-left': { browLiftL: 1 }, 'brow-right': { browLiftR: 1 } }
const GAZES: Record<string, Values> = { left: { gazeX: -1 }, right: { gazeX: 1 }, up: { gazeY: -1 }, down: { gazeY: 1 } }
/** What a value is while nothing asks for it, where it is not 0. */
const RESTS: Values = { lidL: 1, lidR: 1, irisScale: 1, mouthScale: 1 }
/** What goes from −1 to 1; all else begins at 0. */
const BOTH_WAYS: ReadonlySet<string> = new Set<keyof Values>(['headYaw', 'headPitch', 'headRoll', 'bodyLean', 'bodyPitch', 'bodyLift', 'gazeX', 'gazeY', 'lipCurve', 'browLift', 'browLiftL', 'browLiftR', 'browTilt', 'browTiltL', 'browTiltR', 'mouthCY', 'mouthCAng', 'armRaiseL', 'armRaiseR'])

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
  // What is done once begins and ends at rest by itself.
  if (isAdded(segment.kind)) return [0, 0]
  const [usually, out] = isWink(segment.kind) ? WINK_FADES : FADES[segment.part ?? 'head']
  const way = shiftOf(segment)
  const into = way ? shiftSeconds(way) : usually
  const [a, b] = [cutsIn(segment) ? 0 : segment.fadeIn ?? into, cutsOut(segment) ? 0 : segment.fadeOut ?? out]
  const over = segment.then === 'hold' ? 1 : (a + b) / segment.duration
  return over > 1 ? [a / over, b / over] : [Math.min(a, segment.duration), b]
}

/** Whether `kind` goes to and fro, rather than somewhere. */
export const swings = (kind: string) => kind === 'nod' || kind === 'shake' || kind === 'sway' || isAdded(kind)

/** When `segment` is at its fullest, seconds into the film: what is put on a beat or a word. */
export function peakOf(segment: Segment): number {
  if (segment.peak !== undefined) return segment.start + segment.peak
  const each = segment.duration / (segment.repeat ?? 1)
  if (segment.kind === 'nod') return segment.start + each * NOD_PEAK
  if (isAct(segment.kind)) return segment.start + actOf(segment.kind).fullest / actOf(segment.kind).seconds * each
  if (isOnce(segment.kind)) return segment.start + fullestAt(segment.kind) * segment.duration / (segment.repeat ?? 1)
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
  // What was recorded is put by where it begins.
  if (segment.row !== 'her' || segment.part === 'performance') return segment.start
  return segment.start + fadesOf(segment)[0]
}
/** How far into a nod she is lowest. */
export const NOD_PEAK = 0.4

/** Whether `next` begins right after `segment`, so that she passes from the one into the other. */
const follows = (next: Segment, segment: Segment) => next.start <= endOf(segment) + 0.1

/** One that is held: how much of it, and how long it takes to come. */
type Held = { segment: Segment, share: number, into: number }
/** How long `segment` takes to come. A way of its own is not hurried where it is held, or where another comes right after: it goes on into that. */
const comingOf = (segment: Segment, passes: boolean) => ((passes || segment.then === 'hold') && shiftOf(segment) ? segment.fadeIn ?? shiftSeconds(shiftOf(segment)!) : fadesOf(segment)[0])

/** What a lane's segments hold at `time`: each with its share, the later over the earlier. By a curve it may be below 0 or over 1. `within`: one takes the place of another only where it is there whole when that is over; else each comes and goes by itself. */
function active(lane: readonly Segment[], time: number, within = false): Held[] {
  const found: Held[] = []
  const nextOf = (index: number) => { const segment = lane[index]; return within ? lane.find((each, at) => at > index && (each.then === 'hold' || endOf(each) - fadesOf(each)[1] >= endOf(segment) - 1e-6)) : lane[index + 1] }
  /** Held, or with the next one right after it, it stays until that one is all there. */
  const passesOn = (segment: Segment, next: Segment | undefined) => next !== undefined && !cutsOut(segment) && (segment.then === 'hold' || follows(next, segment))
  for (const [index, segment] of lane.entries()) {
    if (segment.start > time) break
    const next = nextOf(index)
    const out = fadesOf(segment)[1]
    const passes = passesOn(segment, next)
    const into = comingOf(segment, passes)
    // One that is cut out of at the next one's start is there until that, if the two are rounded apart.
    const until = passes ? Math.max(endOf(segment), next!.start + comingOf(next!, passesOn(next!, nextOf(lane.indexOf(next!))))) : segment.then === 'hold' ? Infinity : next && next.start - endOf(segment) < AS_ONE ? Math.max(endOf(segment), next.start) : endOf(segment)
    if (time >= until) continue
    const way = shiftOf(segment)
    const coming = into <= 0 || time >= segment.start + into ? 1 : way ? shiftShare(way, (time - segment.start) / into * shiftSeconds(way)) : eased((time - segment.start) / into, segment)
    const left = passes || segment.then === 'hold' || out <= 0 ? 1 : (until - time) / out
    // By a curve it goes back to rest as it came: what is quick at first and goes past its end does so both ways.
    const going = segment.curve ? 1 - eased(1 - left, segment) : eased(left, segment.ease === 'crisp' ? { ease: 'soft' } : segment)
    // It has come before it goes: one of them is 1.
    found.push({ segment, share: coming === 1 ? going : coming, into })
  }
  return found
}

/** What `segment` asks for at `time`, at its fullest. */
function asks(segment: Segment, time: number, faces: Faces, round?: number): Values {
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
  // A look has besides what the figure was drawn for.
  const full = part === 'gaze' ? GAZES[kind] : part === 'face' ? SIDED[kind] ?? { ...lookOf(segment, time, round), ...faces[kind] } : POSES[kind]
  return Object.fromEntries(Object.entries(full ?? {}).map(([name, value]) => {
    const rest = RESTS[name as keyof Values] ?? 0
    return [name, rest + ((value as number) - rest) * (isWhole(faces, name) && amount > 0 ? 1 : amount)]
  }))
}

/** Whether the look `segment` is there all the way round a loop of `round` seconds. */
const goesRound = ({ duration, then }: Segment, round: number | undefined): round is number => round !== undefined && (duration >= round - 0.01 || then === 'hold')
/** A look, as long as she has made it at `time`; all the way round a loop it goes on from its end to its beginning. */
function lookOf(segment: Segment, time: number, round: number | undefined): Values | null {
  const { kind, start } = segment
  const into = intoLook(segment)
  return !isLook(kind) ? null : !lives(kind) ? lookAt(kind) : goesRound(segment, round) ? lookInLoop(kind, time, round) : lookAt(kind, into + time - start)
}

/** What was recorded, of `part`, as `segment` has it at `time`. */
function recorded(film: Film, segment: Segment, part: keyof typeof RECORDED, time: number): Values {
  const recording = film.recordings![segment.recording!]
  const into = (segment.into ?? 0) + time - segment.start
  const wanted: Values = {}
  for (const [name, late] of RECORDED[part]) {
    const by = name === 'lidL' || name === 'lidR' ? Math.min(1, segment.amount / LIDS_FROM) : segment.amount
    wanted[name] = limited(name, restOf(name) + (recordedAt(recording, name, into + late) - restOf(name)) * by)
  }
  return wanted
}

/** What was made by itself gives way to what was recorded; what was put there, or is kept, goes over it. */
const yields = ({ source, locked }: Segment) => source === 'auto' && !locked
/** What of a part's `lane` goes over `performance`: one that was held before it began is over then. */
const ontop = (lane: readonly Segment[], performance: Segment) => lane.filter(each => !yields(each) && (each.then !== 'hold' || each.start >= performance.start))

/** A lane of faces. One that comes right after another of its kind is that one, still going on: it does not come anew. */
function livesOn(lane: readonly Segment[]): Segment[] {
  const all: Segment[] = []
  for (const segment of lane) {
    const before = all.at(-1)
    const goesOn = before && !segment.into && lives(segment.kind) && before.kind === segment.kind && before.amount > 0 && follows(segment, before)
    all.push(goesOn ? { ...segment, into: Math.max(0, intoLook(before) + segment.start - before.start) } : segment)
  }
  return all
}

/** A film's segments by lane, in time; the same for the same segments. */
interface Lanes {
  performances: Segment[]
  parts: Record<'head' | 'body' | 'face' | 'gaze' | 'light', Segment[]>
  /** What goes on together with those, each kind of it by itself. */
  joined: Record<'head' | 'body' | 'face' | 'gaze', Segment[][]>
  /** What is asked of her control by control: of each, what asks for it. */
  motions: ReadonlyMap<ControlName, Segment[]>
  hands: Record<'L' | 'R', Segment[]>
  /** The small moves done once, and what she does as she changes her face. */
  once: Segment[]
  /** Those of LivLiv's own (../livliv/acts.ts). */
  acts: Segment[]
  starts: Segment[]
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
  const alone = (segment: Segment) => film.segments.every(other => other.id === segment.id || laneOf(other) !== laneOf(segment))
  // A face that is there all the way round is not gone to anew each time.
  const her = sorted.filter(({ row }) => row === 'her').map(each => (each.shift && goesRound(each, way === 'round' ? film.seconds : undefined) && alone(each) ? { ...each, shift: undefined, via: undefined, fadeIn: undefined } : each))
  const all = (part: Part) => her.filter(each => each.part === part && each.kind !== 'blink' && each.kind !== 'open' && each.kind !== 'wind')
  const of = (part: Part) => all(part).filter(each => !goesAlong(each))
  const performances = of('performance')
  const shut = her.filter(({ kind }) => kind === 'shut' || kind === 'laugh' || kind === 'beam' || EYES_TAKEN.has(kind))
  // Where no face was seen, or nothing of it is wanted, she does as she does by herself.
  const during = (at: number) => performances.some(each => each.amount > 0 && at > each.start - 0.4 && at < endOf(each) + 0.1 && recordedAt(film.recordings![each.recording!], 'here', (each.into ?? 0) + Math.max(0, Math.min(at - each.start, each.duration))) > 0.5)
  const asked = her.filter(({ kind }) => kind === 'blink')
  // A blink that was recorded is known by when the eyes are shut.
  const seen = performances.flatMap(each => (each.amount === 0 ? [] : film.recordings![each.recording!].blinks.map(at => at - (each.into ?? 0)).filter(at => at >= 0 && at <= each.duration).map(at => each.start + at - UNTIL_SHUT * STEP)))
  const hidden = (at: number, by = shut) => by.some(each => at >= each.start - 0.3 && at <= endOf(each) + 0.3)
  const firm = shut.filter(each => !yields(each))
  // Eyes that are to stay open do, and what is cut to is seen with open eyes.
  const open = her.filter(({ kind, values }) => kind === 'open' || isWink(kind) || hasLids(values))
  const cuts = cutsOf(film)
  const seenOpen = (at: number) => open.some(each => at > each.start - 0.25 && at < endOf(each)) || cuts.some(cut => at > cut - 0.25 && at < cut + 0.6)
  const lanes: Lanes = {
    performances,
    parts: { head: of('head'), body: of('body'), face: livesOn(of('face')), gaze: of('gaze'), light: of('light') },
    joined: Object.fromEntries((['head', 'body', 'face', 'gaze'] as const).map(part => [part, [...Map.groupBy(all(part).filter(each => goesAlong(each) && !isAdded(each.kind)), laneOf).values()].map(lane => (part === 'face' ? livesOn(lane) : lane))])) as Lanes['joined'],
    motions: new Map(CONTROL_NAMES.flatMap(name => { const those = of('motion').filter(({ values }) => values?.[name] !== undefined); return those.length > 0 ? [[name, those] as const] : [] })),
    hands: { L: of('gesture').filter(({ side }) => side !== 'R'), R: of('gesture').filter(({ side }) => side !== 'L') },
    once: her.filter(({ kind }) => isOnce(kind)),
    acts: her.filter(({ kind }) => isAct(kind)),
    starts: her.filter(each => { const way = shiftOf(each); return way !== null && startOf(way) !== null }),
    winds: her.filter(({ kind }) => kind === 'wind'),
    blinks: [...asked.filter(each => !(yields(each) && (during(each.start) || seenOpen(each.start)))).map(({ start }) => start), ...seen.filter(at => asked.every(each => yields(each) || Math.abs(each.start - at) > 0.3) && !hidden(at, firm)), ...ownBlinks(film).filter(at => asked.every(each => Math.abs(each.start - at) > 1.2) && !hidden(at) && !during(at) && !seenOpen(at))].map(at => (film.action ? seenShut(at, fps) : at)).sort((a, b) => a - b),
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

/** The mouth at `time`: its shape and how far open, `size` times as far as usual; null when nothing is said about then. */
function mouthAt(mouth: Lanes['mouth'], time: number, size = 1): { set: ReturnType<typeof mouthOf>, shape: Mouth | null } | null {
  if (mouth.length === 0) return null
  const now = mouth[lastBefore(mouth, time, ({ on }) => on)]
  if (!now || time >= now.off) return { set: SHUT, shape: null }
  const { segment, on } = now
  const since = time - on
  const opening = Math.min(1, 0.6 + 0.4 * since / OPENING)
  const held = now.off === Infinity ? 1 : 1 - (1 - HELD_SHARE) * Math.max(0, Math.min(1, (since - LONG) / 0.3))
  return { set: mouthOf(segment.kind as Mouth, segment.amount * opening * held * size), shape: segment.kind as Mouth }
}

export interface Moment {
  driver: Driver
  /** The light on her, by its name; null for none. */
  light: string | null
  mouth: Mouth | null
  /** How the drawings of a drawn face move; null: as they were drawn. */
  drawings: ReturnType<typeof drawingsOf>
  /** How much of the mouth what is said has, 0 to 1, where a drawn face would have it. */
  talks: number
}

/** How much there is of each face at `time`, `whole` when it has fully come: for one whose faces are pictures. As one comes the one before it goes. */
export function facesAt(film: Film, time: number, whole: (segment: Segment) => number): ReadonlyMap<string, number> {
  const lanes = lanesOf(film)
  const now = Math.min(time + LEADS.face, cutAfter(film, time) - 1e-3)
  const over = (lane: readonly Segment[], faces: Map<string, number>, within = false) => {
    for (const { segment, share } of active(lane, now, within)) {
      const mine = segment.amount > 0 ? bounded(share, 0) : 0
      for (const [kind, had] of faces) faces.set(kind, had * (1 - mine))
      // One that follows another of its own kind, as round a loop, takes over from it without a dip.
      faces.set(segment.kind, (faces.get(segment.kind) ?? 0) + mine * whole(segment))
    }
    return faces
  }
  const faces = over(lanes.parts.face, new Map())
  // Of what was recorded there is a picture of the smile: as far as it goes with open eyes, which are recorded too.
  const performances = performedAt(film, lanes, time)
  const taken = performances.reduce((sum, { by }) => sum + by, 0)
  for (const [kind, had] of faces) faces.set(kind, had * Math.max(0, 1 - taken))
  for (const { segment, by } of performances) {
    const smile = Math.max(0, Math.min(1, recorded(film, segment, 'face', time).lipCurve ?? 0)) * whole({ ...segment, kind: 'smile', amount: 0 })
    for (const [kind, share] of over(ontop(lanes.parts.face, segment), new Map([['smile', smile]]))) faces.set(kind, (faces.get(kind) ?? 0) + share * by)
  }
  // Faces that go on together with those are there besides.
  for (const lane of lanes.joined.face) {
    const more = new Map([...over(lane, new Map(), true)].map(([kind, share]) => [kind, share * Math.max(0, 1 - taken)]))
    for (const { segment, by } of performances) for (const [kind, share] of over(ontop(lane, segment), new Map(), true)) more.set(kind, (more.get(kind) ?? 0) + share * by)
    for (const [kind, share] of more) faces.set(kind, Math.max(faces.get(kind) ?? 0, share))
  }
  return faces
}

/** How the drawings of the drawn faces move at `time`: each as long as it has been there. */
function drawnMoves(film: Film, lanes: Lanes, time: number, round: number | undefined): Moment['drawings'] {
  const those = [...lanes.parts.face, ...lanes.joined.face.flat()].filter(({ kind, amount }) => amount > 0 && lives(kind))
  if (those.length === 0) return null
  const now = Math.min(time + LEADS.face, cutAfter(film, time) - 1e-3)
  const there = facesAt(film, time, ({ amount }) => amount)
  return drawingsOf([...there].flatMap(([kind, share]) => {
    const segment = those.findLast(each => each.kind === kind && each.start <= now)
    return segment ? [{ kind, share, seconds: goesRound(segment, round) ? now : intoLook(segment) + now - segment.start, ...(goesRound(segment, round) ? { loop: round } : {}) }] : []
  }))
}

/** What was recorded that she does at `time`, and how much of her is each one's: a later one takes from the earlier, whether a face is seen in it yet or not. */
function performedAt(film: Film, lanes: Lanes, time: number): { segment: Segment, by: number }[] {
  const found: { segment: Segment, by: number }[] = []
  for (const { segment, share } of active(lanes.performances, time)) {
    for (const each of found) each.by *= 1 - share
    found.push({ segment, by: share * recordedAt(film.recordings![segment.recording!], 'here', (segment.into ?? 0) + time - segment.start) })
  }
  return found
}

/** What only the looks set, at rest. */
const BESIDE: Values = { browTilt: 0, browTiltL: 0, browTiltR: 0, irisScale: 1, mouthCY: 0, mouthCAng: 0, speechless: 0, silly: 0, lovestruck: 0, eyeCry: 0, eyeDizzy: 0, accentNotes: 0, accentQuestion: 0, accentSleep: 0, accentSparkle: 0, armRaiseL: 0, armRaiseR: 0 }
const NONE: Segment[] = []
/** How long a mouth that was recorded takes to pass to the one that is said, seconds. */
const MOUTH_PASS = 0.25
const NOTHING: Lanes = { performances: [], parts: { head: [], body: [], face: [], gaze: [], light: [] }, joined: { head: [], body: [], face: [], gaze: [] }, motions: new Map(), hands: { L: [], R: [] }, once: [], acts: [], starts: [], winds: [], blinks: [], mouth: [] }

/** Has `own` go to what is `wanted`, `share` of the way; what is not said there goes to what is `under` it, or to rest. */
function laid(own: Values, wanted: Values, under: Values, share: number): void {
  for (const name of new Set([...Object.keys(own), ...Object.keys(wanted)]) as Set<keyof Values>) {
    const rest = RESTS[name] ?? 0
    const from = own[name] ?? rest
    own[name] = from + ((wanted[name] ?? under[name] ?? rest) - from) * share
  }
}

/** The same of `segment`, a face gone to in a way of its own: while she is on it, each control goes by itself. */
function came(own: Values, segment: Segment, wanted: Values, share: number, into: number, time: number): void {
  const way = shiftOf(segment)
  if (!way || time >= segment.start + into) return laid(own, wanted, {}, share)
  Object.assign(own, shifting(own, wanted, way, (time - segment.start) / into * shiftSeconds(way), segment.amount))
}

/** Those of LivLiv's own moves that are there at `time`. */
export const actsAt = (film: Film, time: number): readonly Segment[] => lanesOf(film).acts.filter(each => time >= each.start && time < endOf(each))

/** From so far off what is said a mouth is free to do something else, and altogether, seconds. */
const FREE = [0.15, 0.3] as const
/** How much of her mouth is free at `time`, 0 while something is said or it is a recorded one, 1 well before and after. */
export function quietAt(film: Film, time: number): number {
  const lanes = lanesOf(film)
  const taken = performedAt(film, lanes, time).reduce((sum, { by }) => sum + by, 0)
  let off = Infinity
  for (const each of lanes.mouth) off = Math.min(off, Math.max(each.on - time, time - each.off, 0))
  return Math.max(0, 1 - taken) * Math.max(0, Math.min(1, (off - FREE[0]) / (FREE[1] - FREE[0])))
}

/** How much curves have of each control of hers at `time`, by what it is of the driver: they take the place of all else in it. */
export function heldAt(film: Film, time: number): ReadonlyMap<string, number> {
  const held = new Map<string, number>()
  const lanes = lanesOf(film)
  const performances = performedAt(film, lanes, time)
  const taken = Math.min(1, performances.reduce((sum, { by }) => sum + by, 0))
  const leftBy = (lane: readonly Segment[]) => active(lane, time, true).reduce((left, { share }) => left * (1 - bounded(share, 0)), 1)
  for (const [control, lane] of lanes.motions) {
    // As in `momentOf`: where she does what was recorded, only the curves over it count.
    const left = isRecorded(control) ? performances.reduce((sum, { segment, by }) => sum + leftBy(ontop(lane, segment)) * by, leftBy(lane) * (1 - taken)) : leftBy(lane)
    if (left < 1) held.set(CONTROLS[control].of, 1 - left)
  }
  return held
}

/** By how much what she does once at `time` moves each control. */
function onceAt({ once, starts }: Lanes, time: number): [keyof Values, number][] {
  return [
    ...once.filter(({ start }) => start <= time).flatMap(segment => {
      const { kind, amount, repeat: count = 1, side } = segment
      // As long as it is there, however long it takes by itself.
      const whole = isOnce(kind) ? secondsOf({ kind, count, tempo: 1 }) : 0
      return time < endOf(segment) && isOnce(kind) ? Object.entries(addedBy({ kind, amount, count, tempo: 1, side: side === 'L' ? 'left' : side === 'both' ? 'both' : 'right' }, (time - segment.start) / segment.duration * whole)) : []
    }),
    ...starts.filter(({ start }) => start <= time).flatMap(segment => {
      const move = startOf(shiftOf(segment)!)!
      return Object.entries(addedBy({ ...move, amount: move.amount * segment.amount }, time - segment.start))
    }),
  ] as [keyof Values, number][]
}

/** Has `own` be what it is in each of the performances, as far as she does that: `taken` of it altogether. */
function shared(own: Values, whole: readonly { set: Values, by: number }[], taken: number): void {
  for (const name of new Set([own, ...whole.map(({ set }) => set)].flatMap(set => Object.keys(set))) as Set<keyof Values>) {
    const rest = RESTS[name] ?? 0
    own[name] = whole.reduce((sum, { set, by }) => sum + (set[name] ?? rest) * by, (own[name] ?? rest) * (1 - taken))
  }
}

/** Her own slow sway, each `[control, how far, how fast (radians a second), from where]`. */
const SWAYS = [['headYaw', 0.1, 0.42, 0], ['headYaw', 0.04, 1.13, 0], ['headPitch', 0.07, 0.31, 1.7], ['headRoll', 0.1, 0.23, 0.5], ['bodyLean', 0.14, 0.19, 2.1]] as const

/** What she is set to at `time` of `film`. `faces`: hers. */
export function momentOf(film: Film, time: number, faces: Faces = USUAL, /** With how they come on screen and go off it. */ passes = true): Moment {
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
  const round = way === 'round' ? film.seconds : undefined
  const values: Values = { ...AT_EASE, ...BESIDE, headYaw: 0, headPitch: 0, headRoll: 0, bodyLean: 0, bodyPitch: 0, bodyLift: 0, gazeX: 0, gazeY: 0, lidL: 1, lidR: 1, eyeSmile: 0, eyeWide: 0, lipCurve: 0, browLift: 0, browLiftL: 0, browLiftR: 0, anger: 0, accentBlush: 0, eyeSqueeze: 0, maniac: 0, ...SHUT, ...HANDS_DOWN }
  let moved = 0
  /** As far as she rises or sinks, past 1 only when that was asked for: a curve goes over what it goes to. It passes from one move to the next as they do. */
  let risen = 1
  const performances = performedAt(film, lanes, time)
  // She does not begin what she is cut to before it is seen.
  const last = cutAfter(film, time) - 1e-3
  /** How much of her is recorded, and how much with its own mouth. */
  const taken = Math.min(1, performances.reduce((sum, { by }) => sum + by, 0))
  const mouthed = Math.min(1, performances.reduce((sum, { segment, by }) => sum + (segment.mouth === 'own' ? by : 0), 0))
  for (const part of ['head', 'body', 'face', 'gaze'] as const) {
    const at = Math.min(time + LEADS[part], last)
    // Each part by itself, over rest; then what two parts both move is added.
    const own: Values = {}
    for (const { segment, share, into } of active(lanes.parts[part], at)) {
      const wanted = asks(segment, at, faces, round)
      came(own, segment, wanted, share, into, at)
      if (part === 'head' || part === 'body') moved = Math.max(moved, bounded(share))
      if (part === 'body') risen += (Math.max(1, Math.abs(wanted.bodyLift ?? 0)) - risen) * bounded(share, 0)
    }
    // As far as she does what was recorded, it is that with what is put over it, and nothing of what is under it.
    if (part !== 'body' && performances.length > 0) {
      const whole = performances.map(({ segment, by }) => {
        const wanted = recorded(film, segment, part, time)
        const set = { ...wanted }
        for (const each of active(ontop(lanes.parts[part], segment), at)) laid(set, asks(each.segment, at, faces, round), wanted, each.share)
        return { set, by }
      })
      shared(own, whole, taken)
    }
    for (const [name, value] of Object.entries(own) as [keyof Values, number][]) values[name] = (values[name] ?? 0) + (name === 'bodyLift' ? within(value, risen) : bounded(value, BOTH_WAYS.has(name) ? -1 : 0)) - (RESTS[name] ?? 0)
    // And what goes on together with it is added, as far as it goes from rest.
    for (const lane of lanes.joined[part]) {
      const more: Values = {}
      let there = 0
      for (const { segment, share, into } of active(lane, at, true)) {
        const wanted = asks(segment, at, faces, round)
        came(more, segment, wanted, share, into, at)
        there = Math.max(there, bounded(share, 0))
        if (part === 'body') risen += (Math.max(risen, Math.abs(wanted.bodyLift ?? 0)) - risen) * bounded(share, 0)
      }
      if (part === 'head' || part === 'body') moved = Math.max(moved, there)
      if (part !== 'body' && performances.length > 0) {
        shared(more, performances.map(({ segment, by }) => {
          const set: Values = {}
          for (const each of active(ontop(lane, segment), at, true)) laid(set, asks(each.segment, at, faces, round), {}, each.share)
          return { set, by }
        }), taken)
      }
      for (const [name, value] of Object.entries(more) as [keyof Values, number][]) {
        const sum = values[name]! + value - (RESTS[name] ?? 0)
        values[name] = name === 'bodyLift' ? within(sum, risen) : bounded(sum, BOTH_WAYS.has(name) ? -1 : 0)
      }
    }
  }

  // The small moves are added to whatever she does, however she is held.
  const now = Math.min(time, last)
  for (const [name, by] of onceAt(lanes, Math.min(time + LEADS.body, last))) {
    const sum = (values[name] ?? RESTS[name] ?? 0) + by
    values[name] = name === 'bodyLift' ? within(sum, risen) : bounded(sum, BOTH_WAYS.has(name) ? -1 : 0)
  }

  // What is asked control by control takes the place of all that, each control by itself.
  /** How much of the mouth's opening a curve has. */
  let held = 0
  for (const [control, lane] of lanes.motions) {
    const { of, way, min, max, group }: Control = CONTROLS[control]
    const name = of as keyof Values
    const was = values[name]!
    const over = (those: readonly { segment: Segment, share: number }[]) => those.reduce((value, { segment, share }) => value + (askedOf(control, segment.values, (segment.into ?? 0) + now - segment.start, segment.amount) - value) * share, was)
    const all = active(lane, now, true)
    const value = !isRecorded(control) || performances.length === 0 ? over(all) : performances.reduce((sum, { segment, by }) => sum + over(active(ontop(lane, segment), now, true)) * by, over(all) * (1 - taken))
    if (control === 'open' || control === 'mouthSize') held = Math.max(held, ...all.map(({ share }) => bounded(share, 0)))
    // What goes past its end by its curve does so only as far as she can.
    values[name] = Math.max(Math.min(was, way ? -max : min), Math.min(Math.max(was, way ? -min : max), value))
    if (group === 'head' || group === 'body') moved = Math.max(moved, ...all.map(({ share }) => bounded(share, 0)))
  }

  // Her own slow sway, most of it gone while she is moved.
  const [swayed, turn] = [1 - (1 - SWAY_LEFT) * moved, film.seed * 0.7]
  // A head that was recorded sways as it did.
  const sway = (name: string) => (name === 'bodyLean' ? swayed : swayed * (1 - taken))
  if (way === 'stops') {
    for (const [name, far, fast, from] of SWAYS) values[name]! += sway(name) * far * Math.sin(time * fast + from + (fast === 1.13 ? 2 : 1) * turn)
  } else if (way === 'round') {
    // Whole times to and fro in a loop, as fast as else and so not as far, from rest and back to it.
    for (const [name, far, fast, from] of SWAYS) {
      const round = Math.max(1, Math.round(fast * film.seconds / (2 * Math.PI))) * 2 * Math.PI / film.seconds
      values[name]! += sway(name) * far * Math.min(1, fast / round) * (Math.sin(time * round + from + turn) - Math.sin(from + turn))
    }
  }

  // What is said shapes the mouth, over what a face would do with it; its corners stay the face's.
  const said = mouthAt(lanes.mouth, time, film.mouthSize)
  let talks = 0
  if (said && (said.shape !== null || lanes.mouth.some(({ on, off }) => time > on - 1 && time < off + 1))) {
    // A mouth that was recorded, or that a curve opens, may be moving there: it passes to the voice's and back.
    const near = taken > 0 || held > 0 ? Math.max(...lanes.mouth.map(({ on, off }) => Math.min(time - on + 1, off + 1 - time))) : MOUTH_PASS
    const share = (1 - mouthed) * (1 - Math.max(taken, held) * (1 - Math.max(0, Math.min(1, near / MOUTH_PASS))))
    for (const [name, value] of Object.entries({ ...said.set, maniac: 0 }) as [keyof Values, number][]) values[name] = values[name]! + (value - values[name]!) * share
    // A mouth that is a drawing cannot say it: it goes as the first is about to be said, and is back once the last was.
    if (values.silly! > 0) talks = share * Math.min(1, 4 * Math.max(...lanes.mouth.map(({ on, off }) => Math.min(time - on + 1, off + 1 - time))))
  }

  for (const side of ['L', 'R'] as const) {
    const lane = lanes.hands[side]
    // On its way down it waves as it did.
    const waving = lane.findLast(({ start }) => start <= time)
    values[`handWaveRate${side}`] = waving?.rate ?? 1
    values[`handWaveReach${side}`] = waving?.reach ?? 1
    for (const [index, segment] of lane.entries()) {
      const name = ARM_VARIANT_DRIVERS[side][segment.kind as keyof typeof ARM_VARIANT_DRIVERS['L']]
      // Lowered before its end, or before the next one is raised.
      // Held all the way round a loop too: the player has a hand held up sway in its own time, which would not meet there.
      const next = lane[index + 1]
      const held = segment.then === 'hold' || (next && (cutsIn(next) ? next.start <= endOf(segment) + 0.1 : cutsOut(segment) && next.start - endOf(segment) < AS_ONE))
      const until = Math.min(held ? Infinity : endOf(segment) - (cutsOut(segment) ? 0 : ARM_TIME), next ? next.start - (cutsIn(next) || cutsOut(segment) ? 0 : ARM_TIME) : Infinity)
      values[name] = Math.max(values[name] ?? 0, time >= segment.start && time < Math.max(until, segment.start + 0.05) ? 1 : 0)
    }
  }
  // How they come on screen, or go off it, goes with all they do.
  if (passes) for (const [name, by] of Object.entries(swung(film, time) ?? {}) as [keyof Values, number][]) {
    values[name] = within(values[name]! + by, name === 'bodyLift' ? risen : 1)
  }
  const head = withinReach({ headYaw: bounded(values.headYaw!), headPitch: bounded(values.headPitch!) })
  const light = lanes.parts.light.findLast(({ start }) => start <= time)
  return {
    driver: { ...values, ...head, headRoll: bounded(values.headRoll!), idleSway: false, autoBlink: false, breathing: way !== 'stays' || film.seconds >= BREATH, talking: false, hairWind: way !== 'round' && lanes.winds.some(wind => time >= wind.start && time < endOf(wind)) },
    light: light && (light.then === 'hold' || time < endOf(light)) ? light.kind : null,
    mouth: mouthed > 0.5 ? null : said?.shape ?? null,
    drawings: drawnMoves(film, lanes, time, round),
    talks,
  }
}

const within = (value: number, most: number) => Math.max(-most, Math.min(most, value))
const bounded = (value: number, least = -1) => Math.max(least, Math.min(1, value))
