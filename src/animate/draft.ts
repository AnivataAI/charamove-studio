// The first draft of what she does, by the pauses in what she says: every phrase a way to hold her
// head and a face, blinks where one looks elsewhere, now and then a hand. Not on every word: one who
// talks moves little, and what does not change for a while is held, not left. With music whose beats
// were found she goes with it: her body from side to side by the bar, a nod on a beat now and then, as
// far as it is loud there; not all along, and what is put by hand comes before it.

import type { Gestures } from '../looking.ts'
import type { Asked } from './commands.ts'
import type { Side } from './document.ts'
import type { Pulse } from './pulse.ts'
import { levelAt, nearest, partsOf } from './pulse.ts'
import { chances, NOD_PEAK } from './sample.ts'

export interface Phrase { start: number, end: number, loud: number }

/** Heads that may follow one another: from side to side and back to the middle, never twice the same. */
const HEADS = ['tilt-left', 'turn-right', 'down-left', 'tilt-right', 'turn-left', 'up-right', 'down-right', 'up-left'] as const
/** So many phrases to a gesture. */
const GESTURE_EVERY = 8
/** A phrase longer than this is halved, for something to happen in it. */
const LONG = 6

/** To and fro takes about so long (s), and a nod at least this. */
const SWAYS = 2
const NODS = 0.8
/** How far she goes with music that is quiet, as usual, and as loud as it gets. */
const FAR = [0.45, 0.75, 1] as const
/** How often there is a sway in a part of the music, likewise. */
const OFTEN = [0.6, 0.8, 0.95] as const
/** A head comes on a beat no farther than this (s) from when it would; and so long is it on its way. */
const REACH = 0.3
const COMES = 0.5

/** So many beats go to a sway from side to side and back: each side on a beat, and both within bars. */
function swayBeats({ bar, each }: Pulse): number {
  const apart = (beats: number) => Math.abs(Math.log2(beats * each / SWAYS))
  return (bar === 3 ? [6] : [2, 4, 8]).sort((a, b) => apart(a) - apart(b))[0]
}

/** Her body going with the music, part by part of it. */
function swaying(pulse: Pulse, seconds: number, chance: () => number, far: (amount: number) => number): Asked[] {
  const beats = swayBeats(pulse)
  const made: Asked[] = []
  // As if she had just been at rest: she does not begin so.
  let still = 1
  for (const part of partsOf(pulse)) {
    const { loud } = part[0]
    // At rest now and then, never for two parts.
    const [goes, other, less, more] = [chance(), chance(), chance(), chance()]
    if (goes >= OFTEN[loud] && still === 0) {
      still = 1
      continue
    }
    still = 0
    const own = part.flatMap(({ beats }) => beats)
    // The last bar may be cut short by the film's end: not by how long the part is.
    const each = own.length > 1 ? (own.at(-1)! - own[0]) / (own.length - 1) : pulse.each
    // One side on the bar's first beat, or the other; the last one is over by then.
    const last = made.at(-1)
    const early = part[0].start - each * beats / 4
    const start = other < 0.5 && early >= (last ? last.start + last.duration - 0.02 : 0) ? early : early + each * beats / 2
    let repeat = Math.floor((part.at(-1)!.end + each * beats * 0.3 - start) / (each * beats))
    if (less < 0.35 && repeat > 2) repeat -= 1
    while (repeat > 0 && start + repeat * beats * each > seconds) repeat -= 1
    if (repeat < 1) continue
    made.push({ row: 'her', part: 'body', kind: 'sway', start, duration: repeat * beats * each, repeat, amount: far(0.5 * FAR[loud] * (0.85 + 0.3 * more)), fadeIn: Math.min(1.6, each * beats * 0.75), fadeOut: Math.min(1.2, each * beats * 0.5) })
  }
  return made
}

export function draft(phrases: readonly Phrase[], { seconds, seed, lively, gestures, pulse = null }: { seconds: number, seed: number, lively: number, gestures: Gestures, pulse?: Pulse | null }): Asked[] {
  const chance = chances(seed)
  const pick = <T>(from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(chance() * from.length))]
  const between = (least: number, most: number) => least + (most - least) * chance()
  const far = (amount: number) => Math.round(Math.max(0, Math.min(1, amount * (0.4 + 0.6 * lively))) * 100) / 100
  // By chances of its own: without music the draft is what it was.
  const sways = pulse ? swaying(pulse, seconds, chances(seed + 211), far) : []
  const made: Asked[] = [...sways]
  const parts = phrases.flatMap(phrase => {
    const count = Math.max(1, Math.round((phrase.end - phrase.start) / LONG))
    const each = (phrase.end - phrase.start) / count
    return Array.from({ length: count }, (_, index) => ({ start: phrase.start + index * each, end: phrase.start + (index + 1) * each, loud: phrase.loud, first: index === 0 }))
  })
  if (parts.length === 0) return made
  /** When she goes from one way to hold her head to the next: there on a beat, where one is near. */
  const begins: number[] = []
  for (const part of parts) {
    const at = Math.max(0, part.start - 0.15)
    const beat = pulse && nearest(pulse.beats, at + COMES, REACH)
    const on = beat === null ? at : Math.max(0, beat - COMES)
    // Two short ones do not come on the same beat.
    begins.push(on - (begins.at(-1) ?? -1) < 0.6 ? at : on)
  }
  const loudest = Math.max(...parts.map(({ loud }) => loud))
  const quietest = Math.min(...parts.map(({ loud }) => loud))
  const bars = pulse?.bars.map(({ start }) => start) ?? []
  let head = Math.floor(chance() * HEADS.length)
  let sinceGesture = GESTURE_EVERY - 2 - Math.floor(chance() * 2)
  const hands = (['L', 'R'] as Side[]).filter(side => gestures[side as 'L' | 'R'].length > 0)
  for (const [index, part] of parts.entries()) {
    const next = parts[index + 1]
    const said = loudest - quietest > 2 ? (part.loud - quietest) / (loudest - quietest) : 0.5
    const level = pulse ? levelAt(pulse, part.start) : 1
    const strong = pulse ? (said + level / 2) / 2 : said
    // She turns a little before she speaks; it lasts until the next, or until she has done.
    const start = begins[index]
    const end = next && next.start - part.end < 1.5 ? begins[index + 1] : Math.min(seconds, part.end + 0.4)
    const duration = Math.max(0.6, end - start)
    // Straight again every third or so: always looking away is not talking to anyone.
    const straight = index % 3 === 2 && chance() < 0.8
    if (!straight) {
      head = (head + 1 + Math.floor(chance() * 2)) % HEADS.length
      const kind = HEADS[head]
      made.push({ row: 'her', part: 'head', kind, start, duration, amount: far(between(0.18, 0.3) + 0.08 * strong), fadeIn: pulse ? COMES : Math.min(0.7, between(0.4, 0.6)), fadeOut: 0.6 })
      if (kind !== 'tilt-left' && kind !== 'tilt-right' && chance() < 0.6) made.push({ row: 'her', part: 'gaze', kind: kind.includes('left') ? 'left' : 'right', start: Math.max(0, start - 0.08), duration: Math.min(duration, between(0.6, 1.1)), amount: far(0.4) })
    } else if (pulse) {
      made.push(...nodding(pulse, start, end, far(between(0.16, 0.26) * FAR[level] + 0.04), chance()))
    } else if (duration > 1.2) {
      made.push({ row: 'her', part: 'head', kind: 'nod', start: Math.max(0, part.start - 0.1), duration: between(0.6, 0.8), amount: far(between(0.2, 0.32)) })
    }
    if (chance() < 0.35 + 0.3 * lively && sways.every(sway => sway.start >= start + duration || sway.start + sway.duration <= start)) made.push({ row: 'her', part: 'body', kind: strong > 0.65 ? pick(['forward', 'rise'] as const) : pick(['lean-left', 'lean-right'] as const), start, duration, amount: far(between(0.2, 0.35)), fadeIn: 0.8, fadeOut: 0.8 })
    // One face for as long as it is said, the quiet ones softer.
    const face = strong > 0.75 ? pick(['smile', 'smile', 'surprised'] as const) : strong < 0.25 ? pick(['shut', 'smile', 'blush'] as const) : 'smile'
    if (part.first || chance() < 0.4) {
      const shut = face === 'shut' && duration > 1.6 && duration < 3.2
      made.push({ row: 'her', part: 'face', kind: face === 'shut' && !shut ? 'smile' : face, start: start + 0.05, duration: Math.max(0.5, duration - (face === 'surprised' ? Math.max(0, duration - 1.4) : 0.05)), amount: shut ? 1 : far(face === 'surprised' ? 0.45 : between(0.4, 0.65)), fadeIn: 0.35, fadeOut: 0.4 })
    }
    if (index > 0 && chance() < 0.7) made.push({ row: 'her', part: 'face', kind: 'blink', start: Math.max(0, start - 0.05), duration: 0.2 })
    sinceGesture += 1
    // Where the music comes to its loudest is the place for one, when the last is not just over.
    const due = GESTURE_EVERY / Math.max(0.5, lively)
    const opens = pulse !== null && level === 2 && index > 0 && levelAt(pulse, parts[index - 1].start) < 2
    if (hands.length > 0 && lively > 0.2 && sinceGesture >= (opens ? due / 2 : due) && duration > 1.6) {
      sinceGesture = 0
      const side = pick(hands)
      // Raised with a bar, where another shot may come too.
      const up = Math.max(0, start + 0.1)
      made.push({ row: 'her', part: 'gesture', kind: pick(gestures[side as 'L' | 'R']), side, start: nearest(bars, up, 0.8) ?? up, duration: Math.min(duration, between(1.8, 3.2)), amount: 1 })
    }
  }
  const last = Math.max(0, seconds - 0.05)
  return made.filter(({ start }) => start < last).map(each => ({ ...each, duration: Math.max(0.05, Math.min(each.duration, seconds - each.start)) }))
}

/** Nods on the beat from `from` to `to`, a few at most, and none where there is no room for one. */
function nodding({ bars, bar, each }: Pulse, from: number, to: number, amount: number, chance: number): Asked[] {
  // On every beat of slow music; of any other on the first and the third, as one counts it, or of three on the first.
  const every = each >= NODS ? 1 : bar === 3 ? 3 : 2
  const long = every * each
  const on = bars.flatMap(({ beats }) => beats.filter((_, index) => index % every === 0)).filter(beat => beat - long * NOD_PEAK >= from + 0.2 && beat + long * (1 - NOD_PEAK) <= to)
  if (on.length === 0) return []
  const repeat = Math.min(on.length, chance < 0.4 ? 2 : 4)
  // As they are heard there: beats that were found one by one are not quite even.
  const own = repeat > 1 ? (on[repeat - 1] - on[0]) / (repeat - 1) : long
  if (Math.abs(own / long - 1) > 0.1) return []
  return [{ row: 'her', part: 'head', kind: 'nod', start: on[0] - own * NOD_PEAK, duration: repeat * own, ...(repeat > 1 ? { repeat } : {}), amount }]
}
