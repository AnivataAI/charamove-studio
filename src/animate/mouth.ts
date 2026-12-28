// The mouth's row made from a voice: with what is said, each sound where it is heard; without it, by
// the sound alone; without a voice, by when an LRC says each line is.

import type { Heard, Within } from './align.ts'
import type { LineHeard } from './captions.ts'
import type { Asked } from './commands.ts'
import type { Mouth } from './mouthShapes.ts'
import type { Line, Said } from './speech.ts'
import { align, HOP } from './align.ts'
import { PAUSE } from './mouthShapes.ts'
import { timedOf } from './speech.ts'

/** Lips are seen shut for this long, and no shape is shorter than the other, seconds. */
const SHUT_FOR = 0.1
const LEAST = 0.08
/** A line without a voice to go by: how long a vowel may be. */
const MORA = 0.32
/** Nothing is heard under this, dB under the loud parts. */
const QUIET = -34
/** How late the reading by sound alone is with a change of shape, seconds. */
const LATE = 0.05
/** A line may begin so long before an LRC has it, and go on so long into the next, seconds. */
const EARLY = 0.4
const OVER = 0.1

interface Shaped { shape: Mouth, start: number, end: number, text?: string }

/** How wide a shape is opened by how loud it is. */
function amountOf(loud: Float64Array | null, start: number, end: number): number {
  if (!loud) return 0.8
  let most = -60
  for (let t = Math.floor(start / HOP); t < end / HOP && t < loud.length; t += 1) most = Math.max(most, loud[t])
  return Math.round(Math.max(0.35, Math.min(1, 1 + most / 28)) * 100) / 100
}

/** Makes the row readable: shut lips keep their time, those too short give way, the same twice is one. */
export function settled(shapes: readonly Shaped[]): Shaped[] {
  let row = shapes.filter(({ start, end }) => end > start).map(each => ({ ...each }))
  // Shut lips take what they lack from the vowel before, then from the one after.
  for (const [index, each] of row.entries()) {
    if (each.shape !== 'closed' || each.end - each.start >= SHUT_FOR) continue
    const before = row[index - 1]
    const after = row[index + 1]
    let lacks = SHUT_FOR - (each.end - each.start)
    if (!before || before.end < each.start - 0.001) {
      const room = Math.min(lacks, each.start - (before?.end ?? 0))
      each.start -= room
      lacks -= room
    } else {
      const spare = Math.min(lacks, Math.max(0, before.end - before.start - LEAST))
      each.start -= spare
      before.end = each.start
      lacks -= spare
    }
    if (lacks > 0.001 && after && after.start <= each.end + 0.001) {
      const spare = Math.min(lacks, Math.max(0, after.end - after.start - LEAST))
      each.end += spare
      after.start = each.end
    } else if (lacks > 0.001 && !after) {
      each.end += lacks
    }
  }
  const merge = () => {
    const next: Shaped[] = []
    for (const each of row) {
      const last = next.at(-1)
      if (last && last.shape === each.shape && each.shape !== 'closed' && each.start - last.end < 0.03) {
        last.end = each.end
        last.text = [last.text, each.text].filter(Boolean).join('') || undefined
      } else {
        next.push(each)
      }
    }
    row = next
  }
  merge()
  // Too short to be seen: a hiss first, then a vowel; its time goes to its neighbour.
  for (const hisses of [true, false]) {
    row = row.filter((each, index) => {
      if (each.end - each.start >= LEAST - 0.001 || each.shape === 'closed' || (each.shape === 'narrow') !== hisses) return true
      const after = row[index + 1]
      const before = row[index - 1]
      // What was written there goes along.
      if (after && after.start - each.end < 0.03 && after.shape !== 'closed') {
        after.start = each.start
        after.text = `${each.text ?? ''}${after.text ?? ''}` || undefined
      } else if (before && each.start - before.end < 0.03 && before.shape !== 'closed') {
        before.end = each.end
        before.text = `${before.text ?? ''}${each.text ?? ''}` || undefined
      } else {
        return true
      }
      return false
    })
  }
  merge()
  return row
}

function asSegments(shapes: readonly Shaped[], loud: Float64Array | null): Asked[] {
  return settled(shapes).map(({ shape, start, end, text }) => ({
    row: 'mouth', kind: shape, start: Math.max(0, start), duration: Math.max(0.04, end - Math.max(0, start)), amount: shape === 'closed' ? 1 : amountOf(loud, start, end), ...(text ? { text } : {}),
  }))
}

/** The shapes of `said`, each from where it begins to where the next does. */
function shaped(said: readonly Said[], at: readonly number[]): Shaped[] {
  const shapes: Shaped[] = []
  for (const [index, { sound, shape, text }] of said.entries()) {
    const [start, end] = [at[index], at[index + 1]]
    if (end <= start) continue
    const last = shapes.at(-1)
    if (shape !== null) shapes.push({ shape, start, end, text })
    // What has no shape of its own goes on as it was, a short gap too; in a pause the mouth rests.
    else if (last && Math.abs(last.end - start) < 0.001 && (sound !== '_' || end - start < 0.12) && last.shape !== 'closed') last.end = end
  }
  return shapes
}

/** When each line of `said` is heard, by when each of its sounds is. */
function linesHeard(said: readonly Said[], at: readonly number[]): LineHeard[] {
  const lines = new Map<number, LineHeard & { end: number }>()
  for (const [index, { sound, line }] of said.entries()) {
    if (sound === '_' || at[index + 1] <= at[index]) continue
    const one = lines.get(line)
    if (one) one.end = at[index + 1]
    else lines.set(line, { line, start: at[index], end: at[index + 1] })
  }
  return [...lines.values()]
}

/** The mouth, and when each line is heard. */
export interface Mouthed { mouth: Asked[], lines: LineHeard[] }

/** By what is said, laid along the voice. With an LRC's times its lines are looked for about their own. */
export function mouthByWords(heard: Heard, said: readonly Said[], lines: readonly Line[]): Mouthed {
  const total = heard.frames.length * HOP
  const timed = timedOf(lines, total)
  if (timed.length === 0) {
    const at = align(heard, said)
    return { mouth: asSegments(shaped(said, at), heard.loud), lines: linesHeard(said, at) }
  }
  const { units, at } = laidByTimes(heard, said, timed)
  return { mouth: asSegments(shaped(units, at), heard.loud), lines: linesHeard(units, at) }
}

/** What is sung of an LRC's lines, and where each sound of it is: a line about its own time, and all in turn. */
export function laidByTimes(heard: Heard, said: readonly Said[], timed: ReturnType<typeof timedOf>): { units: Said[], at: number[] } {
  const total = heard.frames.length
  const units: Said[] = []
  const within: Within[] = []
  /** When all so far can be over, in frames. */
  let gone = 0
  const pauseOf = (line: number): Said => ({ sound: '_', usual: 0.1, least: 1, skip: 0, shape: null, line })
  for (const { at, until, first, past } of timed) {
    const own = said.filter(({ line }) => line >= first && line < past)
    const [from, to] = [Math.max(0, Math.floor((at - EARLY) / HOP)), Math.min(total, Math.ceil((until + OVER) / HOP))]
    const sung = own.filter(({ sound }, place) => sound !== '_' || (place > 0 && place < own.length - 1))
    // One with no time for all its sounds has them shorter than they are said, or is left out: the others are not to suffer.
    const begun = Math.max(gone, from)
    const least = sung.reduce((sum, unit) => sum + unit.least, 0)
    const hurried = begun + least > to
    if (sung.length === 0 || (hurried && begun + sung.length > to)) continue
    gone = begun + (hurried ? sung.length : least)
    const [begins, ends] = [Math.min(total, Math.round(at / HOP)), Math.min(total, Math.round(until / HOP))]
    for (const unit of [pauseOf(first), ...sung]) {
      units.push(hurried ? { ...unit, least: 1 } : unit)
      within.push({ line: first, from, to, begins, ends })
    }
  }
  if (units.length === 0) return { units, at: [0] }
  units.push(pauseOf(units.at(-1)!.line))
  within.push({ ...within.at(-1)!, to: total })
  return { units, at: align(heard, units, 12, within) }
}

/** By an LRC alone, for a song whose voice is not to be had by itself: each line's sounds spread over its time. */
export function mouthByTimes(said: readonly Said[], lines: readonly Line[], seconds: number): Mouthed {
  const shapes: Shaped[] = []
  const found: LineHeard[] = []
  for (const { at, until, first, past } of timedOf(lines, seconds)) {
    const own = said.filter(({ line, sound }) => line >= first && line < past && sound !== '_')
    const lengths = own.map(({ sound, usual }) => ('aiueo'.includes(sound) ? usual : usual / 0.3))
    const all = lengths.reduce((sum, length) => sum + length, 0)
    const each = Math.min(MORA, Math.max(0.1, (until - at - 0.15) / Math.max(1, all)))
    const times = [at]
    for (const length of lengths) times.push(times.at(-1)! + length * each)
    shapes.push(...shaped(own, times))
    // How long it really is sung is not known: only the mouth ends here.
    found.push(...linesHeard(own, times).map(line => ({ ...line, end: null })))
  }
  return { mouth: asSegments(shapes.filter(({ start }) => start < seconds), null), lines: found }
}

/** By the sound alone. Lips shut for m, b and p make no sound of their own, so they are not here. */
export function mouthBySound({ loud, shapes }: Heard): Asked[] {
  const kinds = ['a', 'i', 'u', 'e', 'o', 'narrow'] as const
  const reading: ((t: number) => number)[] = [
    t => shapes[t].open - 0.5 * shapes[t].round - 0.4 * shapes[t].wide,
    t => shapes[t].wide - 0.6 * shapes[t].open,
    t => shapes[t].round * 0.8 - 0.4 * shapes[t].open + shapes[t].wide * 0.1,
    t => Math.min(shapes[t].open, shapes[t].wide) + 0.3 * shapes[t].wide,
    t => Math.min(shapes[t].open, shapes[t].round) + 0.3 * shapes[t].round,
    t => shapes[t].narrow * 1.2,
  ]
  // The likeliest way through, changes costing; quiet is a state of its own, the last.
  const [rest, change] = [kinds.length, 1.6]
  let best = new Float64Array(rest + 1)
  const back: Uint8Array[] = []
  for (let t = 0; t < loud.length; t += 1) {
    const next = new Float64Array(rest + 1)
    const from = new Uint8Array(rest + 1)
    let most = 0
    for (let kind = 1; kind <= rest; kind += 1) if (best[kind] > best[most]) most = kind
    for (let kind = 0; kind <= rest; kind += 1) {
      const stay = best[kind] >= best[most] - change
      from[kind] = stay ? kind : most
      next[kind] = (stay ? best[kind] : best[most] - change) + (kind === rest ? (loud[t] < QUIET ? 1 : -1) : loud[t] < QUIET ? -1 : reading[kind](t))
    }
    best = next
    back.push(from)
  }
  let now = best.indexOf(Math.max(...best))
  const path = new Uint8Array(loud.length)
  for (let t = loud.length - 1; t >= 0; t -= 1) {
    path[t] = now
    now = back[t][now]
  }
  const found: Shaped[] = []
  for (let t = 0; t < path.length;) {
    let end = t
    while (end < path.length && path[end] === path[t]) end += 1
    if (path[t] !== rest) found.push({ shape: kinds[path[t]], start: Math.max(0, t * HOP - (found.length > 0 && path[t - 1] !== rest ? LATE : 0)), end: end * HOP - (path[end] !== undefined && path[end] !== rest ? LATE : 0) })
    t = end
  }
  return asSegments(found, loud)
}

/**
 * What is said without a pause for longer than so many seconds is more than one phrase where it stops for so long:
 * lips that shut within a word are quicker than the first, and are gone by only in what is far too long.
 */
const RUNS: readonly [number, number][] = [[7, 0.12], [4.5, 0.2]]
const STOP = 0.12
/** Each of them is so long at least. */
const BIT = 1

/** Where something is said: from one pause to the next, seconds. One who hardly stops between sentences is still heard to. */
export function phrases({ loud }: Pick<Heard, 'loud'>, pause = PAUSE + 0.05): { start: number, end: number, loud: number }[] {
  const said: { start: number, end: number }[] = []
  for (let t = 0; t < loud.length; t += 1) {
    if (loud[t] < QUIET + 4) continue
    const [time, last] = [t * HOP, said.at(-1)]
    if (last && time - last.end < STOP) last.end = time + HOP
    else said.push({ start: time, end: time + HOP })
  }
  const together: (typeof said)[] = []
  for (const each of said) {
    const last = together.at(-1)
    if (last && each.start - last.at(-1)!.end < pause) last.push(each)
    else together.push([each])
  }
  const apart = (bits: typeof said): { start: number, end: number, loud: number }[] => {
    const [start, end] = [bits[0].start, bits.at(-1)!.end]
    const least = RUNS.find(([long]) => end - start > long)?.[1]
    let [at, widest] = [0, 0]
    if (least !== undefined) {
      for (let next = 1; next < bits.length; next += 1) {
        const gap = bits[next].start - bits[next - 1].end
        if (gap > widest && gap > least - HOP / 2 && bits[next - 1].end - start >= BIT && end - bits[next].start >= BIT) [at, widest] = [next, gap]
      }
    }
    return at === 0 ? [{ start, end, loud: 0 }] : [...apart(bits.slice(0, at)), ...apart(bits.slice(at))]
  }
  const found = together.flatMap(apart)
  return found.filter(({ start, end }) => end - start > 0.12).map(each => {
    let [sum, count] = [0, 0]
    for (let t = Math.round(each.start / HOP); t < each.end / HOP && t < loud.length; t += 1, count += 1) sum += Math.max(-40, loud[t])
    return { ...each, loud: sum / Math.max(1, count) }
  })
}
