// Where the letters of a cut go so that no face is under them: a design has one place for all of the film, while each
// shot has the faces elsewhere. Only cuts that would lie over a face are put elsewhere.

import type { Box, Drawn } from './camera.ts'
import type { Film } from './document.ts'
import { everyone, filmOf, otherOf, wholeFilm, type Who } from './cast.ts'
import { faceSeen } from './checking.ts'
import { shotsOf } from './camera.ts'
import { endOf } from './document.ts'

export interface Zone { x: number, y: number, w: number, h: number, side?: string }

/** How each package is drawn, once a figure of it was made ready (bench.ts): that never changes. */
const known = new Map<string, Drawn>()
export const know = (id: string, { size, face, leans, rises }: Drawn): void => { known.set(id, { size: { ...size }, face, leans, rises }) }
const drawnAs = (film: Film, who: Who) => { const id = (otherOf(film, who)?.figure ?? film.figure)?.package; return id === undefined ? undefined : known.get(id) }

const numbers = new WeakMap<object, number>()
let count = 0
/** A number for each thing, the same while it is the same. */
const numberOf = (each: object | undefined) => { if (!each) return 0; if (!numbers.has(each)) numbers.set(each, ++count); return numbers.get(each)! }
/** What `headsIn` goes by beside the segments. */
export function knownOf(film: Film): string {
  film = wholeFilm(film)
  return JSON.stringify([film.frame.width, film.frame.height, film.seconds, film.seed, film.stand, film.others?.map(({ id, stand, seed }) => [id, stand, seed]), everyone(film).map(who => numberOf(drawnAs(film, who)))])
}

/** The faces that are seen at `time`, with the hair about them, in shares of the frame. */
function facesAt(film: Film, time: number): Box[] {
  // Each knows of all, as they do on the bench: a shot is of whoever it says, whoever's face is asked for.
  const cast = new Map<Who, Drawn>()
  for (const who of everyone(film)) { const one = drawnAs(film, who); if (one) cast.set(who, { ...one, cast }) }
  const first = cast.get(undefined) ?? [...cast.values()][0]
  if (!first) return []
  const { width, height } = film.frame
  return [...cast].flatMap(([who, one]) => {
    const face = faceSeen(filmOf(film, who), time, cast.size > 1 ? one : { ...one, cast: undefined }, who)
    return face ? [{ x: (face.x - 0.3 * face.width) / width, y: (face.y - 0.45 * face.height) / height, width: 1.6 * face.width / width, height: 1.55 * face.height / height }] : []
  }).filter(({ x, y, width, height }) => x < 1 && y < 1 && x + width > 0 && y + height > 0)
}

/** A shot seen for less than this (s), and for less than a third of the time, counts for nothing: one has hardly come to it. */
const PASSING = 0.4
export const isPassing = (seen: number, all: number) => seen < Math.min(PASSING, all / 3)

/** So long (s) after a shot, or before it, where a face is still goes by it: it comes over from the last one. Who is there, and what they hold, may go by what is far off. */
const STILL = 12
/** What was worked out last: while a film is changed most of it stays. */
const heads = new Map<string, { faces: Box[], head: Box | null }>()
const KEPT = 2000

/** What of the frame the faces have from `from` to `to`, in every shot there. */
export const headsIn = (film: Film, from: number, to: number): Box | null => lookedAt(film, from, to).head
/** Where each of them is by itself, at several times. */
export const facesIn = (film: Film, from: number, to: number): readonly Box[] => lookedAt(film, from, to).faces

function lookedAt(film: Film, from: number, to: number) {
  film = wholeFilm(film)
  const by = film.segments.filter(({ row, part, start, duration }) => row === 'show' || (row === 'her' && (part === 'head' || part === 'body')) || (row === 'camera' && start < to + STILL && start + duration > from - STILL))
  const key = JSON.stringify([from, to, knownOf(film), by.map(numberOf)])
  let found = heads.get(key)
  if (!found) {
    const faces = lookedFor(film, from, to)
    heads.set(key, found = { faces, head: aboutAll(faces) })
    if (heads.size > KEPT) heads.delete(heads.keys().next().value!)
  }
  return found
}

function lookedFor(film: Film, from: number, to: number): Box[] {
  const changes = [...new Set([...shotsOf(film), ...film.segments.filter(({ row }) => row === 'show')].flatMap(each => [each.start, endOf(each)]))].filter(time => time > from && time < to).sort((a, b) => a - b)
  const parts = [from, ...changes].map((start, at) => [start, changes[at] ?? to] as const)
  const long = parts.filter(([start, end]) => !isPassing(end - start, to - from))
  const times = (long.length > 0 ? long : parts).flatMap(([start, end]) => [start + 0.01, (start + end) / 2, end - 0.01])
  return times.flatMap(time => facesAt(film, time))
}

function aboutAll(all: readonly Box[]): Box | null {
  if (all.length === 0) return null
  const [left, top] = [Math.max(0, Math.min(...all.map(({ x }) => x))), Math.max(0, Math.min(...all.map(({ y }) => y)))]
  return { x: left, y: top, width: Math.min(1, Math.max(...all.map(({ x, width }) => x + width))) - left, height: Math.min(1, Math.max(...all.map(({ y, height }) => y + height))) - top }
}

/** The least room for half a line, and the most it is given, in shares of the frame; the least above or below. */
const [LEAST, MOST, ALONE, LOW] = [0.24, 0.42, 0.6, 0.2]

/** Two places that leave `head` free, of a frame `W` by `H`; null where there is no such room. */
export function roomAbout(head: Box, [W, H]: readonly [number, number]): Zone[] | null {
  const [left, right, over, below] = [head.x, 1 - head.x - head.width, head.y, 1 - head.y - head.height]
  const zone = (x: number, y: number, w: number, h: number, side: string): Zone => ({ x: Math.round(x * W), y: Math.round(y * H), w: Math.round(w * W), h: Math.round(h * H), side })
  const tall = H > W * 1.1
  if (!tall && left >= LEAST && right >= LEAST) return [zone(0, 0, Math.min(MOST, left), 1, 'left'), zone(1 - Math.min(MOST, right), 0, Math.min(MOST, right), 1, 'right')]
  if (!tall && Math.max(left, right) >= LEAST) {
    const w = Math.min(ALONE, Math.max(left, right))
    const x = left > right ? Math.max(0, left - w) : 1 - Math.max(0, right - w) - w
    return [zone(x, 0, w, 0.5, 'top'), zone(x, 0.5, w, 0.5, 'bottom')]
  }
  if (over >= LOW && below >= LOW) return [zone(0, 0, 1, over, 'top'), zone(0, 1 - below, 1, below, 'bottom')]
  if (Math.max(over, below) < 1.5 * LOW) return null
  return over > below ? [zone(0, 0, 1, over / 2, 'top'), zone(0, over / 2, 1, over / 2, 'bottom')] : [zone(0, 1 - below, 1, below / 2, 'top'), zone(0, 1 - below / 2, 1, below / 2, 'bottom')]
}

/** The largest place that leaves `head` free, for words that are not parted. */
export function largestAbout(head: Box, [W, H]: readonly [number, number]): Zone | null {
  const [right, below] = [head.x + head.width, head.y + head.height]
  const places = [[0, below, 1, 1 - below], [0, 0, head.x, 1], [right, 0, 1 - right, 1], [0, 0, 1, head.y]].filter(([, , w, h]) => w >= LEAST && h >= LOW)
  // Words are wide: of two as large, the one all across.
  const [best] = places.sort((a, b) => b[2] * b[3] * (b[2] === 1 ? 1.3 : 1) - a[2] * a[3] * (a[2] === 1 ? 1.3 : 1))
  return best ? { x: Math.round(best[0] * W), y: Math.round(best[1] * H), w: Math.round(best[2] * W), h: Math.round(best[3] * H) } : null
}

/** So much of a head under a zone is seen: the letters are mostly in its middle. */
const OVER = 0.18
/** Whether letters in `zone` lie over `head`. */
export function liesOver({ x, y, w, h }: Zone, head: Box, [W, H]: readonly [number, number]): boolean {
  const across = Math.min(x + w, (head.x + head.width) * W) - Math.max(x, head.x * W)
  const down = Math.min(y + h, (head.y + head.height) * H) - Math.max(y, head.y * H)
  return across > 0 && down > 0 && across * down > OVER * head.width * W * head.height * H
}
