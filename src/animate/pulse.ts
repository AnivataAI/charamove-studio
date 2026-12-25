// The beats of a film's backing, on the film's own time: what is drawn, caught on and moved to. They
// are kept with the sound they are in, so they go with it wherever it is put; and since beats found by
// listening are now and then half a beat aside, twice as many, or begin the bar on another, each of
// those is put right by one step.

import type { Beats } from './beats.ts'
import type { Phrase } from './draft.ts'
import type { Film } from './document.ts'
import { endOf } from './document.ts'

/** What is wrong with beats as they were found: the bar begins one later, all are half a beat aside, there are twice as many or half, a bar has three or four. */
export const BEAT_FIXES = ['next', 'half', 'twice', 'slower', 'three', 'four'] as const
export type BeatFix = (typeof BEAT_FIXES)[number]

export interface Bar {
  start: number
  end: number
  /** Its beats, seconds into the film. */
  beats: number[]
  /** 0 quiet, 1 as usual, 2 as loud as it gets. */
  loud: number
}
export interface Pulse {
  beats: number[]
  /** Whole bars, but for the last of a sound. */
  bars: Bar[]
  /** Beats in a bar, and seconds between two, as usual. */
  bar: number
  each: number
}

const usual = (at: readonly number[]) => at.slice(1).map((time, index) => time - at[index]).sort((a, b) => a - b)[(at.length - 1) >> 1] ?? 0.5
/** How many there are a minute; whole where it as good as is. */
export const perMinute = (each: number) => { const exact = 60 / each; return Math.abs(exact - Math.round(exact)) < 0.3 ? Math.round(exact) : Math.round(exact * 10) / 10 }
export const usualGap = ({ at }: Pick<Beats, 'at'>) => usual(at)

/** The beats of what goes with the voice in `film`; null when there is nothing, or none could be found in it. */
export function pulseOf(film: Pick<Film, 'segments' | 'media' | 'seconds'>): Pulse | null {
  const made: Pulse = { beats: [], bars: [], bar: 4, each: 0.5 }
  let until = 0
  for (const segment of film.segments.filter(({ kind }) => kind === 'backing').sort((a, b) => a.start - b.start)) {
    const beats = film.media[segment.media!]?.beats
    if (!beats) continue
    const by = segment.start - (segment.into ?? 0)
    // Two at once have no beat to go by: the one there first has it, and the next from where that ends.
    const [from, to] = [Math.max(segment.start, until) - 0.001, Math.min(endOf(segment), film.seconds)]
    if (to <= from) continue
    until = to
    ;[made.bar, made.each] = [beats.bar, usual(beats.at)]
    for (const at of beats.at) if (at + by >= from && at + by < to) made.beats.push(at + by)
    for (let index = beats.first, bar = 0; index < beats.at.length; index += beats.bar, bar += 1) {
      const own = beats.at.slice(index, index + beats.bar)
      const end = beats.at[index + beats.bar] ?? own.at(-1)! + made.each
      if (own[0] + by >= from && own[0] + by < to) made.bars.push({ start: own[0] + by, end: Math.min(to, end + by), beats: own.map(at => at + by).filter(at => at < to), loud: beats.loud[bar] ?? 1 })
    }
  }
  return made.beats.length > 1 ? made : null
}

/** The one of `times`, which are in order, nearest to `time`, when it is within `reach`. */
export function nearest(times: readonly number[], time: number, reach: number): number | null {
  let [low, high] = [0, times.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (times[middle] < time) low = middle + 1
    else high = middle
  }
  const best = [times[low - 1], times[low]].filter(each => each !== undefined).sort((a, b) => Math.abs(a - time) - Math.abs(b - time))[0]
  return best !== undefined && Math.abs(best - time) <= reach ? best : null
}

/** `beats` with one thing put right. */
export function mended(beats: Beats, fix: BeatFix): Beats {
  const levels = (next: Omit<Beats, 'loud'>): Beats => ({
    ...next,
    // As loud as it was there, however the bars are counted now.
    loud: next.at.filter((_, index) => index >= next.first && (index - next.first) % next.bar === 0).map(time => beats.loud[Math.max(0, beats.at.filter((at, index) => index >= beats.first && (index - beats.first) % beats.bar === 0 && at <= time + 0.05).length - 1)] ?? 1),
  })
  const { at, bar, first } = beats
  const tidy = (time: number) => Math.round(time * 1000) / 1000
  switch (fix) {
    case 'next': return levels({ at, bar, first: (first + 1) % bar })
    case 'half': {
      const gap = usual(at)
      // On or back by where they are, so that twice is as it was; where the sound begins is no edge of it.
      const way = (at[0] / gap) % 1
      return (at[0] < gap ? way >= 0.5 : way >= 0.47 && way < 0.97) ? levels({ at: at.map((time, index) => tidy(index === 0 ? time - gap / 2 : (time + at[index - 1]) / 2)), bar, first }) : levels({ at: at.map((time, index) => tidy((time + (at[index + 1] ?? time + gap)) / 2)), bar, first })
    }
    case 'twice': return levels({ at: at.flatMap((time, index) => (index + 1 < at.length ? [time, tidy((time + at[index + 1]) / 2)] : [time])), bar, first: (first * 2) % bar })
    case 'slower': return levels({ at: at.filter((_, index) => index % 2 === first % 2), bar, first: ((first - first % 2) / 2) % bar })
    case 'three': return levels({ at, bar: 3, first: first % 3 })
    case 'four': return levels({ at, bar: 4, first })
  }
}

/** Whether `beats` can be so: faster or slower than anyone counts they cannot. */
export const mendable = ({ at, bar }: Beats, fix: BeatFix): boolean => (fix === 'twice' ? usual(at) >= 0.499 : fix === 'slower' ? usual(at) < 0.9 && at.length > 8 : fix === 'three' ? bar !== 3 : fix === 'four' ? bar !== 4 : true)

/** Beats read from a file; undefined for what is none, null for a sound that has none to be sure of. */
export function beatsIn(value: unknown): Beats | null | undefined {
  if (value === null) return null
  const { at, bar, first, loud } = (value ?? {}) as Partial<Beats>
  const isTime = (time: unknown, index: number, all: unknown[]) => typeof time === 'number' && Number.isFinite(time) && time >= 0 && (index === 0 || time > (all[index - 1] as number))
  if (!Array.isArray(at) || at.length < 2 || at.length > 10000 || !at.every(isTime) || (bar !== 3 && bar !== 4) || !Number.isInteger(first) || first! < 0 || first! >= bar || !Array.isArray(loud) || !loud.every(level => [0, 1, 2].includes(level))) return undefined
  return { at, bar, first: first!, loud }
}

/** So long (s) without a word is music by itself; it is taken in parts of about this many bars, whole seconds enough to see. */
const ALONE = 3
const PART = 4
const LONG_BAR = 2.6

/** Whole bars that go together: as loud as each other, four of them, or two where they are long. */
export function partsOf({ bars }: Pulse): Bar[][] {
  const parts: Bar[][] = []
  for (const bar of bars) {
    const last = parts.at(-1)
    const most = bar.end - bar.start > LONG_BAR ? PART / 2 : PART
    if (last && last.length < most && last[0].loud === bar.loud && Math.abs(last.at(-1)!.end - bar.start) < 0.05) last.push(bar)
    else parts.push([bar])
  }
  return parts
}

/** `phrases`, and between them where there is only music that music's own, part by part: she and the picture go on there too. */
export function withMusic(phrases: readonly Phrase[], pulse: Pulse, seconds: number): Phrase[] {
  const louds = phrases.map(({ loud }) => loud)
  const [least, most] = louds.length > 0 ? [Math.min(...louds), Math.max(...louds)] : [0, 6]
  const gaps: [number, number][] = []
  let at = 0
  for (const { start, end } of [...phrases, { start: seconds, end: seconds }]) {
    if (start - at >= ALONE) gaps.push([at, start])
    at = Math.max(at, end)
  }
  const music = partsOf(pulse).flatMap(part => {
    const [start, end] = [part[0].start, part.at(-1)!.end]
    return gaps.flatMap(([from, to]) => {
      const [a, b] = [Math.max(start, from + 0.3), Math.min(end, to - 0.3)]
      return b - a >= 1.5 ? [{ start: a, end: b, loud: least + (most - least) * part[0].loud / 2 }] : []
    })
  })
  return [...phrases, ...music].sort((a, b) => a.start - b.start)
}

/** How loud the music is at `time`. */
export const levelAt = ({ bars }: Pulse, time: number): number => (bars.findLast(({ start }) => start <= time + 0.05) ?? bars[0])?.loud ?? 1
