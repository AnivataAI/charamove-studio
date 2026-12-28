// A film worked out by an AI and laid before the user: what of it would be otherwise than the film is, part by part of the
// song. The film stays as it is till the user takes the plan, or some of its parts, in one step to undo. Only what is
// otherwise is kept, not a second film: what the user changes meanwhile is in both, and where it is in the plan's way is known.

import type { Drawn } from './camera.ts'
import type { Step } from './commands.ts'
import type { Film, Known, Plan, PlanPart, Segment } from './document.ts'
import { goingBy } from '../scenes/whom.ts'
import { everyone, idOf, isAlong, lined } from './cast.ts'
import { done } from './commands.ts'
import { endOf, GIVEN, idsOf, isLaid, laneOf, SHORTEST, withLook, wrongWith } from './document.ts'

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
/** Nearer (s) than this two only touch. */
const TOUCH = 0.002
/** What lies less than this (s) in a part belongs to the one it is beside: a move, or a transition over the cut between two. */
const LITTLE = 1
/** And so much of anything: what is shorter is no piece by itself. */
const HARDLY = SHORTEST + TOUCH

/** Before what a change of the plan is about, where changes are told: it is another thing than the film's own of that id. */
export const IN_PLAN = 'plan.'

export interface Span { from: number, to: number }

/** The times of its parts, which leave none out: each goes on to the next. */
export const spansOf = ({ parts }: Pick<Plan, 'parts'>, seconds: number): Span[] =>
  parts.map(({ from }, index) => ({ from: index === 0 ? 0 : from, to: parts[index + 1]?.from ?? seconds }))

type Lying = Pick<Segment, 'start' | 'duration'>
const shared = ({ start, duration }: Lying, { from, to }: Span) => Math.min(start + duration, to) - Math.max(start, from)
const isIn = (segment: Lying, span: Span, little = HARDLY) => shared(segment, span) > Math.min(little, segment.duration / 2 - TOUCH)

const whole = new WeakMap<Film, Film>()
/** `film` as it would be with all of its plan, itself where it has none. The same one each time it is asked. */
export function planned(film: Film): Film {
  if (!film.plan) return film
  const had = whole.get(film)
  if (had) return had
  const { plan, ...rest } = film
  const scenes = { ...film.scenes, ...plan.scenes }
  // What it was made with may be gone by now: a picture, one of the figures, the film's end.
  const put = new Map(plan.put.filter(segment => wrongWith(segment, { ...film, scenes }) === null).map(segment => [segment.id, withThose(film, segment)]))
  const gone = new Set(plan.gone)
  const segments = film.segments.flatMap(segment => {
    const other = put.get(segment.id)
    put.delete(segment.id)
    return other ?? (gone.has(segment.id) ? [] : segment)
  })
  const next: Film = { ...rest, [GIVEN]: idsOf(film), ...(Object.keys(scenes).length > 0 ? { scenes } : {}), segments: [...segments, ...put.values()] }
  // It may have the first captions there are.
  withLook(next)
  whole.set(film, next)
  return next
}

/** What went with one who is gone goes with nobody. */
function withThose(film: Film, segment: Segment): Segment {
  const values = segment.values && goingBy(segment.values, id => (everyone(film).some(who => idOf(who) === id) ? id : null))
  return values === segment.values ? segment : { ...segment, values }
}

/** What `plan` has otherwise than `film` in `span`: as it would be, and what of the film is not there any more, or is another. */
function otherIn(film: Film, plan: Pick<Plan, 'put' | 'gone'>, span: Span): { put: Segment[], were: Segment[] } {
  const ids = new Set([...plan.gone, ...plan.put.map(({ id }) => id)])
  return { put: plan.put.filter(segment => isIn(segment, span)), were: film.segments.filter(segment => ids.has(segment.id) && isIn(segment, span)) }
}

function summed(value: unknown): string {
  let sum = 5381
  for (const letter of JSON.stringify(value)) sum = (Math.imul(sum, 33) ^ letter.charCodeAt(0)) >>> 0
  return sum.toString(36)
}
/** `segment` as it is in `film`, to be known again: another once anything of it is. What lasts till the film's end does so when that is elsewhere. */
function markOf(film: Pick<Film, 'seconds'>, segment: Segment): Known {
  const on = endOf(segment) > film.seconds - TOUCH
  const { start, duration, ...rest } = segment
  return { start, duration, sum: summed([start, on ? 'on' : duration, rest]) }
}
type Stood = Readonly<Record<string, string>>
/** What the film has in `span` on `rows` that `plan` leaves as it is. */
function stoodOf(film: Film, plan: Pick<Plan, 'put' | 'gone'>, rows: readonly string[], span: Span): Stood {
  const ids = new Set([...plan.gone, ...plan.put.map(({ id }) => id)])
  return Object.fromEntries(film.segments.filter(segment => rows.includes(segment.row) && !ids.has(segment.id) && isIn(segment, span)).map(segment => [segment.id, markOf(film, segment).sum]))
}
const alike = (a: Stood, b: Stood) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([id, each]) => b[id] === each)

/**
 * `film`'s plan once it is to be as `next`, with its title and parts as `said`. A part that is worked on is of the film as
 * it is now; but what the user changed since of what the plan has otherwise is known still, until just that is worked on.
 */
export function replanned(film: Film, next: Film, said: Pick<Plan, 'title' | 'idea' | 'parts'> = film.plan!): Plan {
  const now = new Map(film.segments.map(segment => [segment.id, segment]))
  const put = next.segments.filter(segment => !same(now.get(segment.id), segment))
  const stays = new Map(next.segments.map(segment => [segment.id, segment]))
  const gone = film.segments.filter(({ id }) => !stays.has(id)).map(({ id }) => id)
  const scenes = Object.fromEntries(Object.entries(next.scenes ?? {}).filter(([id]) => !film.scenes || !Object.hasOwn(film.scenes, id)))
  const { plan: old } = film
  const had = new Map(planned(film).segments.map(segment => [segment.id, segment]))
  const were = Object.fromEntries([...gone, ...put.map(({ id }) => id)].flatMap((id): [string, Known][] => {
    const known = old && same(had.get(id), stays.get(id)) ? old.were?.[id] : now.has(id) ? markOf(film, now.get(id)!) : undefined
    return known ? [[id, known]] : []
  }))
  const plan: Plan = { title: said.title, idea: said.idea, parts: [], put, gone, were, scenes }
  const [spans, before] = [spansOf(said, film.seconds), old ? spansOf(old, film.seconds) : []]
  plan.parts = said.parts.map((part, index): PlanPart => {
    const span = spans[index]
    const other = otherIn(film, plan, span)
    const at = old?.parts.findIndex(({ id }) => id === part.id) ?? -1
    const { rows: _, stood: __, take, ...plain } = part
    const said = take === undefined ? {} : { take }
    // Not worked on, it stands to the film as it did.
    if (at >= 0 && same(before[at], span) && same(otherIn(film, old!, span), other)) return { ...plain, ...(old!.parts[at].rows ? { rows: old!.parts[at].rows, stood: old!.parts[at].stood } : {}), ...said }
    const rows = [...new Set([...other.put, ...other.were].map(({ row }) => row))].sort()
    return { ...plain, ...(rows.length > 0 ? { rows, stood: stoodOf(film, plan, rows, span) } : {}), ...said }
  })
  return plan
}

/** What of the film the plan has otherwise and the user changed since: by its id how it is now, and all the places it is or was at. */
function changedIn(film: Film, { put, gone, were }: Plan): { id: string, now: string, at: readonly Lying[] }[] {
  if (!were) return []
  const segments = new Map(film.segments.map(segment => [segment.id, segment]))
  const wished = new Map(put.map(segment => [segment.id, segment]))
  return [...gone, ...wished.keys()].flatMap(id => {
    const [is, wish] = [segments.get(id), wished.get(id)]
    const now = is && markOf(film, is).sum
    // Taken out by both.
    if (now === were[id]?.sum || (!is && !wish)) return []
    return { id, now: now ?? '', at: [is, wish, were[id]].filter(each => each !== undefined) }
  })
}

export interface PartNow extends PlanPart, Span {
  /** The film was changed there since, on the rows the plan is about. */
  changed: boolean
  /** How it stands there now, in a word. */
  now: string
  /** It goes in when the plan is taken: unless it was left out, and where the film was changed only when it was asked for since. */
  on: boolean
}

/** Its parts as they stand to `film` now. */
export function partsNow(film: Film): PartNow[] {
  const { plan } = film
  if (!plan) return []
  const spans = spansOf(plan, film.seconds)
  const others = changedIn(film, plan)
  return plan.parts.map((part, index) => {
    const there = others.filter(({ at }) => at.some(each => isIn(each, spans[index])))
    const stood = stoodOf(film, plan, part.rows ?? [], spans[index])
    const now = summed([Object.entries(stood).sort(([a], [b]) => (a < b ? -1 : 1)), there.map(({ id, now }) => [id, now])])
    const changed = there.length > 0 || !alike(stood, part.stood ?? {})
    return { ...part, ...spans[index], changed, now, on: changed ? part.take === now : part.take !== false }
  })
}

/** Has the part `id` go in, or not. */
export function withPart(film: Film, id: string, on: boolean): Step[] {
  const { plan } = film
  if (!plan) return []
  const now = partsNow(film).find(part => part.id === id)
  return [{ do: 'plan', plan: { ...plan, parts: plan.parts.map(part => {
    if (part.id !== id) return part
    const { take: _, ...rest } = part
    return on ? (now?.changed ? { ...rest, take: now.now } : rest) : { ...rest, take: false as const }
  }) } }]
}

/** `plan` as the AI made it, in a word: without what the user says of it. */
export const asWorked = (plan: Plan | undefined): string => (plan ? JSON.stringify({ ...plan, parts: plan.parts.map(({ take: _, ...part }) => part) }) : '')
/** `plan` with what the user says of its parts in `now`. */
export const takenAs = (plan: Plan, now: Plan | undefined): Plan => ({ ...plan, parts: plan.parts.map(({ take: _, ...part }) => {
  const take = now?.parts.find(({ id }) => id === part.id)?.take
  return take === undefined ? part : { ...part, take }
}) })

/** `spans` with those that touch as one. */
function joined(spans: readonly Span[]): Span[] {
  const all: Span[] = []
  for (const { from, to } of spans) {
    const last = all.at(-1)
    if (last && from - last.to < TOUCH) last.to = to
    else all.push({ from, to })
  }
  return all
}

/** Whether `segment` can be cut in two and look as it did: pictures and shots, whoever is seen, and what is held for a while; half a transition is none. */
const isCut = ({ row, part, duration }: Segment) => (isLaid(row) && !(row === 'front' && duration <= 2 * LITTLE)) || row === 'camera' || row === 'show' || (row === 'her' && part !== 'gesture' && duration > 2 * LITTLE)
/** How much of it may lie in a part it is not of. */
const littleOf = (segment: Segment) => (isCut(segment) ? HARDLY : LITTLE)

/**
 * `segment` cut at `times`, each piece going on as it did: where it is cut it neither comes nor goes. Each is cut out of
 * the whole, so that a moving shot is at a cut where it was then.
 */
function cutAt(film: Film, segment: Segment, times: readonly number[], her?: Drawn): Segment[] {
  // A shot goes after whom it is of: it is cut where they are then.
  const alone = { ...film, segments: [...film.segments.filter(({ row, id }) => row === 'show' && id !== segment.id), segment] }
  const ends = [null, ...times, null]
  const by = her ? { her } : {}
  return ends.slice(1).map((to, index) => {
    const from = ends[index]
    const pieces = done(alone, [
      ...(from === null ? [] : [{ do: 'split' as const, id: segment.id, at: from, as: 'cut', ...by }]),
      ...(to === null ? [] : [{ do: 'split' as const, id: from === null ? segment.id : 'cut', at: to, as: 'rest', ...by }]),
    ], segment.source).segments
    const { fadeIn, fadeOut, ...piece } = pieces.find(({ id }) => id === (from === null ? segment.id : 'cut'))!
    return { ...piece, ...(fadeIn !== undefined && from === null ? { fadeIn } : {}), ...(fadeOut !== undefined && to === null ? { fadeOut } : {}) }
  })
}

/** What there is of one segment, of the film or of the plan, when some parts go in: what keeps it over or under those that begin when it does, and its pieces. */
interface Left { origin: Segment, index: number, pieces: Segment[] }
const under = (a: Left, b: Left) => a.origin.start - b.origin.start || a.index - b.index

/**
 * What it takes for the parts that are to go in, or those called `only`, to do so: the plan is gone then. In those the
 * film is as planned, and in the others as it was: what goes on through both is cut between them. `her`: who is in the
 * film, for a moving shot that is cut to go on where it was.
 */
export function takenIn(film: Film, { only, her }: { only?: readonly string[], her?: Drawn } = {}): Step[] {
  if (!film.plan) return []
  const next = planned(film)
  const parts = partsNow(film)
  const [on, off] = [true, false].map(wanted => joined(parts.filter(({ id, on }) => (only ? only.includes(id) : on) === wanted)))
  const taking = (segments: readonly Segment[]): Step[] => {
    const used = new Set(segments.map(({ scene }) => scene))
    return [{ do: 'plan', plan: null, take: { segments, scenes: Object.fromEntries(Object.entries(film.plan!.scenes ?? {}).filter(([id]) => used.has(id))) } }]
  }
  if (off.length === 0) return taking(next.segments)
  if (on.length === 0) return taking(film.segments)
  // One who is seen all along is so in the parts where nothing else is said of them.
  const [was, is] = [film, next].map(film => new Map(lined(film).segments.map((segment, index) => [segment.id, { segment, index }])))
  const other = (id: string) => !same(was.get(id)?.segment, is.get(id)?.segment)
  const edges = on.concat(off).map(({ from }) => from).filter(from => from > 0).sort((a, b) => a - b)
  const crossed = (segment: Segment) => edges.filter(at => at > segment.start + HARDLY && at < endOf(segment) - HARDLY)
  const cuts: { at: number, lane: string, of: Left }[] = []
  /** What of the one there goes on being there in `spans`, and not in `others`. */
  const left = (of: Film, one: { segment: Segment, index: number } | undefined, spans: readonly Span[], others: readonly Span[]): Left | null => {
    if (!one) return null
    const { segment, index } = one
    const lies = (span: Span) => isIn(segment, span, littleOf(segment))
    const middle = segment.start + segment.duration / 2
    const among = (time: number) => spans.some(({ from, to }) => time >= from && time < to)
    const all = { origin: segment, index, pieces: [segment] }
    if (!others.some(lies)) return spans.some(lies) || among(middle) ? all : null
    if (!spans.some(lies)) return null
    if (!isCut(segment)) return among(middle) ? all : null
    const times = crossed(segment)
    for (const at of times) cuts.push({ at, lane: laneOf(segment), of: all })
    return { ...all, pieces: cutAt(of, segment, times, her).filter(piece => among(piece.start + piece.duration / 2)) }
  }
  const lefts: Left[][] = [...new Set([...was.keys(), ...is.keys()])].filter(other).map(id => [left(film, was.get(id), off, on), left(next, is.get(id), on, off)].filter(each => each !== null))
  // A piece begins later than what it is of: what lay over that is cut there too, to lie over the piece.
  const stays = [...was].filter(([id]) => !other(id)).filter(([, { segment }]) => !isAlong(film, segment)).map(([id, { segment, index }]): Left => {
    const lane = laneOf(segment)
    const all = { origin: segment, index, pieces: [segment] }
    const planned = { ...all, index: is.get(id)!.index }
    const times = cuts.length === 0 || !isCut(segment) ? [] : crossed(segment).filter(at => cuts.some(cut => cut.at === at && cut.lane === lane && under(cut.of, is.get(cut.of.origin.id)?.segment === cut.of.origin ? planned : all) < 0))
    return times.length === 0 ? all : { ...all, pieces: cutAt(film, segment, times, her) }
  })
  for (const one of stays) lefts.push([one])
  // One that begins a little before a cut and lies over what goes on from there begins with it.
  for (const one of lefts.flat()) {
    const [piece] = one.pieces
    const late = cuts.find(({ at, lane, of }) => piece && piece.start < at && piece.start > at - LITTLE && endOf(piece) > at + HARDLY && lane === laneOf(piece) && under(of, one) < 0)
    if (late) one.pieces = [late.at - piece.start > HARDLY ? cutAt(film, piece, [late.at], her)[1] : { ...piece, start: late.at, duration: endOf(piece) - late.at }, ...one.pieces.slice(1)]
  }
  const named = lefts.flatMap(all => {
    let first = true
    return all.map(one => ({ ...one, pieces: one.pieces.map(piece => {
      const id = first ? one.origin.id : ''
      first = false
      return piece.id === id ? piece : { ...piece, id }
    }) }))
  })
  // Where nothing is cut all lie in the film as they did, and what is new comes after.
  const cutIn = new Set(cuts.map(({ lane }) => lane))
  const place = ({ origin }: Left) => was.get(origin.id)?.index ?? was.size + is.get(origin.id)!.index
  const lie = named.filter(({ origin }) => !cutIn.has(laneOf(origin))).sort((a, b) => place(a) - place(b))
  const cut = named.filter(({ origin }) => cutIn.has(laneOf(origin))).sort(under)
  return taking([...lie, ...cut].flatMap(({ pieces }) => pieces))
}
