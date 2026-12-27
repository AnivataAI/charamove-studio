// The parts of a song, as one hears them come: by how loud its bars are, verse and chorus are told apart, and a part
// that comes again is as it was. What is made of the first draft goes by them: the shots, and what stands behind.

import type { Pulse } from './pulse.ts'

export interface SongPart {
  start: number
  end: number
  /** 0 quiet, 1 as usual, 2 as loud as it gets. */
  loud: number
}

/** Shorter (s) is no part by itself: a bar that is louder, or a rest. */
const LEAST = 6

/** All of `seconds`, part by part; one part, as usual, where there is no music to go by. */
export function songParts(pulse: Pulse | null, seconds: number): SongPart[] {
  const parts: SongPart[] = []
  for (const { start, end, loud } of pulse?.bars ?? []) {
    const last = parts.at(-1)
    if (last?.loud === loud) last.end = end
    else {
      if (last) last.end = start
      parts.push({ start, end, loud })
    }
  }
  if (parts.length === 0) return [{ start: 0, end: seconds, loud: 1 }]
  parts[0].start = 0
  parts.at(-1)!.end = seconds
  const long = ({ start, end }: SongPart) => end - start
  while (parts.length > 1) {
    const short = parts.reduce((least, part) => (long(part) < long(least) ? part : least))
    if (long(short) >= LEAST) break
    // It goes with the one beside it that is most like it, or else is longer.
    const at = parts.indexOf(short)
    const [into] = [parts[at - 1], parts[at + 1]].filter(part => part !== undefined).sort((a, b) => Math.abs(a.loud - short.loud) - Math.abs(b.loud - short.loud) || long(b) - long(a))
    into.start = Math.min(into.start, short.start)
    into.end = Math.max(into.end, short.end)
    parts.splice(at, 1)
    for (let index = parts.length - 1; index > 0; index -= 1) {
      if (parts[index].loud !== parts[index - 1].loud) continue
      parts[index - 1].end = parts[index].end
      parts.splice(index, 1)
    }
  }
  return parts
}

/** The part `time` is in. */
export const partAt = (parts: readonly SongPart[], time: number): SongPart => parts.findLast(({ start }) => start <= time + 0.05) ?? parts[0]
