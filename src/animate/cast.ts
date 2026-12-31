// Who is in a film. The first is the film's own figure; the others stand beside her, each with their own place, moves,
// mouth and voice. What one does is told apart by a segment's `who`, nothing for the first. Whatever moves, draws or
// frames one of them is given the film as it is of that one alone (`filmOf`), and knows of no others.

import type { Film, Other, Segment } from './document.ts'
import { endOf, FIRST, SHORTEST } from './document.ts'
import { isMoved, opacityAt, standAt } from './changing.ts'
import { shareOf } from './entrances.ts'

/** Who is worked on or framed: the id of one of the others, nothing for the first. */
export type Who = string | undefined

/** The id one is called by. */
export const idOf = (who: Who) => who ?? FIRST
/** Who is called `id`. */
export const whoOf = (id: string | undefined): Who => (id === FIRST ? undefined : id)

/** Everyone in `film`, the first first. */
export const everyone = ({ figure, others }: Pick<Film, 'figure' | 'others'>): Who[] => [...(figure ? [undefined] : []), ...(others ?? []).map(({ id }) => id)]

export const otherOf = ({ others }: Pick<Film, 'others'>, who: Who): Other | undefined => (who === undefined ? undefined : others?.find(({ id }) => id === who))

/** The figure of `who`. */
export const figureOf = (film: Pick<Film, 'figure' | 'others'>, who: Who): Film['figure'] | undefined => (who === undefined ? film.figure : otherOf(film, who)?.figure)

/** What one is called: by the name of their figure, and by a number where there are two of it. */
export function callOf(film: Pick<Film, 'figure' | 'others'>, who: Who): string {
  const named = everyone(film).map(each => ({ who: each, name: figureOf(film, each)!.name }))
  const own = named.find(each => each.who === who)
  if (!own) return ''
  const same = named.filter(({ name }) => name === own.name)
  return same.length > 1 ? `${own.name} ${same.indexOf(own) + 1}` : own.name
}

/** From the farthest back to the one before all. */
export function inOrder(film: Pick<Film, 'figure' | 'others' | 'order'>): Who[] {
  const all = everyone(film)
  const place = new Map((film.order ?? []).map((id, index) => [whoOf(id), index]))
  // One that is not in it was put in since: before the others.
  return all.map((who, index) => ({ who, at: place.get(who) ?? place.size + index })).sort((a, b) => a.at - b.at).map(({ who }) => who)
}

/** The film with `who` one farther forward, or back. */
export function moved(film: Pick<Film, 'figure' | 'others' | 'order'>, who: Who, by: 1 | -1): string[] {
  const order = inOrder(film)
  const at = order.indexOf(who)
  const to = at + by
  if (at >= 0 && to >= 0 && to < order.length) [order[at], order[to]] = [order[to], order[at]]
  return order.map(idOf)
}

const hasOwnVoice = (segments: readonly Segment[], who: Who) => segments.some(segment => segment.kind === 'voice' && segment.who === who)

/** Whether `segment` is of the film as it is of `who`: theirs, or no one's. With no voice of their own, they go by the first's. */
export function isOf(segment: Segment, who: Who, segments: readonly Segment[]): boolean {
  if (segment.row === 'her' || segment.row === 'mouth') return segment.who === who
  if (segment.kind === 'voice') return segment.who === (hasOwnVoice(segments, who) ? who : undefined)
  return true
}

const wholes = new WeakMap<Film, Film>()
const views = new WeakMap<Film, Map<Who, Film>>()
/** Of whom a view is; of one that is not in it, the first. */
const whose = new WeakMap<Film, Who>()
const parts = new WeakMap<readonly Segment[], Map<Who, Segment[]>>()

/** The film that `film` is one's view of; itself when it is whole. */
export const wholeFilm = (film: Film): Film => wholes.get(film) ?? film

/** Of whom `film` is, where it is one's view; of a whole one, the first. */
export const ofWhom = (film: Film): Who => whose.get(film)
/** `next`, made of the view `film`: of the same one. */
export function alike(film: Film, next: Film): Film {
  const whole = wholes.get(film)
  if (whole) {
    wholes.set(next, whole)
    whose.set(next, whose.get(film))
  }
  return next
}

/** `film` as it is of `who` alone: with their figure, where they stand, and what they do; the others are only named. The same one each time, for the same film. */
export function filmOf(film: Film, who: Who): Film {
  const whole = wholeFilm(film)
  if (!whole.others?.length) return whole
  let known = views.get(whole)
  if (!known) views.set(whole, known = new Map())
  const there = known.get(who)
  if (there) return there
  const other = otherOf(whole, who)
  if (who !== undefined && !other) return filmOf(whole, undefined)
  let those = parts.get(whole.segments)
  if (!those) parts.set(whole.segments, those = new Map())
  let segments = those.get(who)
  if (!segments) those.set(who, segments = whole.segments.filter(segment => isOf(segment, who, whole.segments)))
  const own = other && { figure: other.figure, stand: other.stand, seed: other.seed, draft: other.draft, words: hasOwnVoice(whole.segments, who) ? other.words : whole.words }
  const view: Film = { ...whole, ...own, segments }
  wholes.set(view, whole)
  whose.set(view, who)
  known.set(who, view)
  return view
}

/** When `who` is seen, in order; none is said of one who is seen all along. */
export const showsOf = ({ segments }: Pick<Film, 'segments'>, who: Who): Segment[] => segments.filter(segment => segment.row === 'show' && segment.who === who).sort((a, b) => a.start - b.start)

const shows = new WeakMap<readonly Segment[], Map<Who, Segment[]>>()
/** As `showsOf`, kept. */
export function visitsOf(film: Pick<Film, 'segments'>, who: Who): Segment[] {
  let known = shows.get(film.segments)
  if (!known) shows.set(film.segments, known = new Map())
  let all = known.get(who)
  if (!all) known.set(who, all = showsOf(film, who))
  return all
}

/** The time `who` is seen that says where they stand at `time`: that one, or else the next, or else the last. */
export function visitBy(film: Pick<Film, 'segments'>, who: Who, time: number): Segment | undefined {
  const all = visitsOf(film, who)
  return all.find(each => time < endOf(each) - 0.0005) ?? all.at(-1)
}

const plains = new WeakMap<Film, Film>()
const stood = new WeakMap<Film, Map<string, Film>>()
/**
 * `film`, as it is of one, with them where they stand at `time`: each time they are seen may have a place of its own.
 * Not seen then, they are where they next will be, or were last. The same one each time, for the same place, but where
 * they go somewhere: what is worked out of a film is kept with `plainOf` it.
 */
export function standing(film: Film, time: number): Film {
  film = plainOf(film)
  const who = whose.get(film)
  const visit = visitBy(film, who, time)
  if (!visit || !(visit.stand || isMoved(visit))) return film
  const stand = standAt(visit, film.stand, time)
  let known = stood.get(film)
  if (!known) stood.set(film, known = new Map())
  let there = known.get(visit.id)
  if (!there || !sameStand(there.stand, stand)) {
    known.set(visit.id, there = { ...film, stand })
    wholes.set(there, wholeFilm(film))
    whose.set(there, who)
    plains.set(there, film)
  }
  return there
}

/** The film that `film` is, them standing somewhere, of. */
export const plainOf = (film: Film): Film => plains.get(film) ?? film
export const sameStand = (one: Film['stand'], other: Film['stand']) => one === other || (['x', 'y', 'size', 'angle', 'flip'] as const).every(name => one[name] === other[name])

/** Everywhere the one `film` is of stands in it. */
export const placesOf = (film: Film): Film['stand'][] => [film.stand, ...visitsOf(film, whose.get(film)).flatMap(({ stand }) => stand ?? [])]

/** Where they stand for the most of it. */
export function standsMost(film: Film): Film['stand'] {
  const long = new Map<string, { stand: Film['stand'], for: number }>()
  for (const visit of visitsOf(film, whose.get(film))) {
    const { duration } = visit
    // On the way, where they are in the middle of it.
    const stand = standAt(visit, film.stand, visit.start + duration / 2)
    const key = `${stand.x} ${stand.y} ${stand.size}`
    long.set(key, { stand: long.get(key)?.stand ?? stand, for: (long.get(key)?.for ?? 0) + duration })
  }
  return [...long.values()].sort((a, b) => b.for - a.for)[0]?.stand ?? film.stand
}

/** How much of `who` is seen at `time`, 0 to 1: they come and go as is said of when they are seen (entrances.ts). */
export function seenOf(film: Film, who: Who, time: number): number {
  const { seconds } = film
  const all = visitsOf(film, who)
  if (all.length === 0) return 1
  // Times are kept to a thousandth; the film's end is seen by what is there last.
  const at = Math.min(time, seconds - 0.001)
  let most = 0
  for (const each of all) {
    if (at < each.start - 0.0005 || at >= endOf(each) - 0.0005) continue
    most = Math.max(most, shareOf(each, at) * opacityAt(each, at))
  }
  return Math.max(0, most)
}

/** Whether `time` is one at which `who` is to be seen, though they may just be coming or going. */
export function isOnAt(film: Film, who: Who, time: number): boolean {
  const all = visitsOf(film, who)
  const at = Math.min(time, film.seconds - 0.001)
  return all.length === 0 || all.some(each => at >= each.start - 0.0005 && at < endOf(each) - 0.0005)
}

/** How long (s) before one is seen again they are moved already, to be there in time. */
const AHEAD = 1.2
/** Whether `who` is not seen at `time`, and soon will be. */
export const comes = (film: Film, who: Who, time: number): boolean => seenOf(film, who, time) === 0 && showsOf(film, who).some(({ start }) => start > time && start <= time + AHEAD)

/** The id of the segment that stands for one being seen all along, until when is said: changed, it is there. */
export const allAlong = (who: Who) => `show-${idOf(who)}`
/** What that is as a segment of `film`; null for one of whom it is said when they are seen. */
export function alongIn(film: Film, who: Who): Segment | null {
  if (!everyone(film).includes(who) || film.segments.some(segment => segment.row === 'show' && segment.who === who)) return null
  // One who had this name before may have left theirs to another.
  let id = allAlong(who)
  while (film.segments.some(segment => segment.id === id)) id += '_'
  return { id, row: 'show', kind: 'on', start: 0, duration: film.seconds, amount: 1, source: 'hand', ...(who === undefined ? {} : { who }) }
}

const lines = new WeakMap<Film, Film>()
/** `film` with a segment for everyone who is seen all along, as the timeline has it. The same one each time, for the same film. */
export function lined(film: Film): Film {
  const there = lines.get(film)
  if (there) return there
  const along = film.action ? [] : everyone(wholeFilm(film)).flatMap(who => alongIn(film, who) ?? [])
  const all = along.length === 0 ? film : { ...film, segments: [...film.segments, ...along] }
  lines.set(film, all)
  if (all !== film) {
    wholes.set(all, wholeFilm(film))
    whose.set(all, whose.get(film))
  }
  return all
}
/** Whether `segment` says no more than that one is seen all along. */
export const isAlong = (film: Film, { id }: Segment) => !wholeFilm(film).segments.some(segment => segment.id === id)

/** When one who is seen now and then comes on at `time` besides: for so long (s), or until they are seen again. */
const VISIT = 3
export function visitAt(film: Film, who: Who, time: number): { start: number, duration: number } | null {
  const all = showsOf(film, who)
  const next = all.find(({ start }) => start > time)
  const end = Math.min(film.seconds, time + VISIT, next?.start ?? Infinity)
  return all.some(each => each.start <= time && endOf(each) > time) || end - time < SHORTEST ? null : { start: time, duration: end - time }
}

/** Where the others begin across the frame when there are so many, and she had been in the middle. */
const ABREAST: Record<number, readonly number[]> = { 2: [0.3, 0.7], 3: [0.2, 0.5, 0.8] }
/** Where one more stands, and where those stand then who were where they were put by themselves: beside each other. */
export function placed(film: Film, stand: Film['stand']): { stand: Film['stand'], those: Map<Who, Film['stand']> } {
  const all = everyone(film)
  const at = (who: Who) => (who === undefined ? film.stand : otherOf(film, who)!.stand)
  const [was, now] = [ABREAST[all.length] ?? [0.5], ABREAST[all.length + 1]]
  if (now && all.every((who, index) => Math.abs(at(who).x - was[index]) < 0.001)) return { stand: { ...stand, x: now.at(-1)! }, those: new Map(all.map((who, index) => [who, { ...at(who), x: now[index] }])) }
  // Someone was put elsewhere by hand: where there is most room, and they stay.
  const free = [0.5, 0.25, 0.75, 0.1, 0.9].map(x => ({ x, near: Math.min(...all.map(who => Math.abs(at(who).x - x))) })).sort((a, b) => b.near - a.near)[0]
  return { stand: { ...stand, x: free.x }, those: new Map() }
}
