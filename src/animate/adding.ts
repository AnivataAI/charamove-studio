// What a move is when it is put on the timeline and nothing more is said of it: how long and how far.

import type { Asked } from './commands.ts'
import type { Film, Part, Segment } from './document.ts'
import { CAPTION_FADE } from './captions.ts'
import { comingOf } from './camera.ts'
import { endOf, laneOf, SHORTEST } from './document.ts'
import { lineAt } from './lines.ts'
import { ARM_TIME, FADES, peakOf } from './sample.ts'

const USUAL: Record<Part, { duration: number, amount: number }> = {
  head: { duration: 1.6, amount: 0.5 },
  body: { duration: 2.4, amount: 0.5 },
  face: { duration: 2.4, amount: 0.8 },
  gaze: { duration: 1.2, amount: 0.8 },
  gesture: { duration: 2.4, amount: 1 },
  light: { duration: 4, amount: 1 },
}
const OWN: Record<string, Partial<Asked>> = {
  nod: { duration: 0.7, amount: 0.45 },
  shake: { duration: 1.1, amount: 0.4, repeat: 2 },
  sway: { duration: 4, amount: 0.4, repeat: 2 },
  blink: { duration: 0.2 },
  shut: { duration: 1.2, amount: 1 },
}

export function usual(part: Part, kind: string, start: number): Asked {
  return { row: 'her', part, kind, start, ...USUAL[part], ...OWN[kind] }
}

/** The same of every part, and of the kinds that are otherwise, in seconds and shares; and how long each takes to come and to go. */
export const usuals = () => ({
  ...Object.fromEntries((Object.keys(USUAL) as Part[]).map(part => [part, { ...USUAL[part], fadeIn: FADES[part][0], fadeOut: FADES[part][1] }])),
  ...OWN,
})

/** When a segment is best looked at: a drawn arm is up later than it is asked for, and a caption or a shot is there once it has come. */
export function seenAt(segment: Segment): number {
  if (segment.row === 'caption') return segment.start + Math.min((segment.fadeIn ?? CAPTION_FADE) + 0.02, segment.duration / 2)
  if (segment.row === 'camera') return segment.start + Math.min(comingOf(segment), segment.duration - SHORTEST / 2)
  return segment.part === 'gesture' ? segment.start + Math.min(ARM_TIME + 0.1, segment.duration / 2) : peakOf(segment)
}

/** Whether the two are of one thing, of which the one that begins later is seen. */
const over = (a: Segment, b: Segment) => laneOf(a) === laneOf(b) || (a.part === 'gesture' && b.part === 'gesture' && (!a.side || !b.side || a.side === 'both' || b.side === 'both'))

/**
 * Where `asked` begins so that it is at its fullest at `time`, and when it then is: later than `time` where there
 * is no room for it to come before. It does not begin before another of its kind that begins by then, which
 * would hide it. In dialogue it is in the line that `time` belongs to, and ends with it: `duration`.
 */
export function addedAt(film: Pick<Film, 'segments' | 'seconds' | 'action'>, asked: Asked, time: number): { start: number, seen: number, duration: number } {
  const line = film.action?.lines && lineAt(film, time)
  const [begins, ends] = line ? [line.start, endOf(line)] : [0, film.seconds]
  const now = Math.max(begins, Math.min(time, ends - SHORTEST))
  const one = { amount: 1, ...asked, id: '', source: 'hand', start: 0 } as Segment
  const lead = seenAt(one)
  // An arm is lowered before the next gesture raises it.
  const clear = asked.part === 'gesture' ? lead + ARM_TIME : lead
  let start = Math.max(begins, now - lead)
  for (const other of film.segments.filter(other => other.row === 'her' && over(one, other)).sort((a, b) => a.start - b.start)) {
    if (other.start <= now || other.start < start + clear) start = Math.max(start, other.start)
  }
  const duration = line ? Math.min(asked.duration, Math.max(0.3, ends - start)) : asked.duration
  return { start, seen: Math.min(ends, start + lead), duration }
}
