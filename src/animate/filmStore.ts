// The film being made and how it came to be so, outside the page's components: the page and an
// agent change it at the same moment without either reading an old one. Every change is a step with
// who made it; the page undoes them in turn, an agent only its own.

import { withIn } from '../scenes/whom.ts'
import { everyone, idOf } from './cast.ts'
import type { Step } from './commands.ts'
import type { Film, Media, Segment, Source } from './document.ts'
import { done, SCENE, touchedBetween } from './commands.ts'
import { withLook, wrongAction } from './document.ts'
import { GAP, linesIn } from './lines.ts'
import { asWorked, IN_PLAN, takenAs } from './plan.ts'

/** Who makes a change: the user, or an agent by the name it gave. */
export interface By {
  source: 'hand' | 'agent'
  name?: string
  /** Which one it is: two of the same name are not the same. */
  id?: number
  /** Aborted once it may not go on. */
  signal?: AbortSignal
}

/**
 * Lines of dialogue lie one after another: where the step from `before` to `after` put one in, took one out or made it
 * longer, those after it moved. Of what was changed `since`, what lies there now: undone, the lines would go and it stay.
 */
function movedUnder(before: Film, after: Film, now: Film, since: readonly string[]): string[] {
  if (!now.action?.lines) return []
  const lines = (film: Film) => new Map(linesIn(film).map(line => [line.id, line]))
  const [was, are] = [lines(before), lines(after)]
  const apart = [...new Set([...was.keys(), ...are.keys()])].flatMap(id => {
    const [a, b] = [was.get(id), are.get(id)]
    return a?.start === b?.start && a?.duration === b?.duration ? [] : [Math.min(a?.start ?? Infinity, b?.start ?? Infinity)]
  })
  const from = Math.min(...apart) - GAP / 2
  return now.segments.filter(({ id, start }) => since.includes(id) && start >= from).map(({ id }) => id)
}

const same = (a: By, b: By) => a.source === b.source && a.id === b.id

interface Made {
  before: Film
  after: Film
  by: By
  label: string
  rev: number
  touched: string[]
  /** For a change that goes on, a drag: what it is made to and when, to join the next one to it. */
  key?: string
  at: number
  /** It is an agent taking back a change of its own: what that was called. */
  back?: string
  /** It is one doing again what it took back. */
  again?: true
}

/** What was asked for touches what another changed since it was read. */
export class Conflict extends Error {
  constructor(readonly rev: number, readonly changed: { id: string, by: string, label: string }[]) {
    super('conflict')
  }
}

const RUN_GAP = 1000
/** What sounds and pictures there are: each has a name of its own, so two who add some are not in each other's way, and one no longer used may be meant by another's segment. */
const MEDIA = 'film.media'
/** So it is with what was recorded. */
const RECORDINGS = 'film.recordings'
const ADDED: ReadonlySet<string> = new Set([MEDIA, RECORDINGS])
/** What was heard in one of them, put right: that is changed where it is. */
const BEATS = 'film.beats'
const STEPS_KEPT = 200

/** What was taken back in `mine`, one's changes in order, and can be done again, the next one last: a change made since ends that. */
export function undoneIn<T extends { back?: unknown, again?: unknown }>(mine: readonly T[]): T[] {
  const undone: T[] = []
  for (const made of mine) {
    if (made.back) undone.push(made)
    else if (made.again) undone.pop()
    else undone.length = 0
  }
  return undone
}

export class FilmStore {
  /** Counts the film's states, since it was opened: `opening` tells one time of that from another. */
  rev = 1
  readonly opening = Math.random().toString(36).slice(2, 6).padEnd(4, '0')
  film: Film
  private past: Made[] = []
  private future: Made[] = []
  private log: { rev: number, by: By, label: string, touched: string[] }[] = []
  private readonly told = new Set<() => void>()

  constructor(film: Film) {
    this.film = film
  }

  readonly subscribe = (tell: () => void) => {
    this.told.add(tell)
    return () => { this.told.delete(tell) }
  }

  readonly snapshot = () => this.film

  /** The packages the figure is or was in the film as it is, and in what it can be stepped back or on to. */
  get packages(): readonly string[] {
    return [this.film, ...[...this.past, ...this.future].flatMap(({ before, after }) => [before, after])].flatMap(({ figure, others = [] }) => [figure, ...others.map(({ figure }) => figure)]).flatMap(figure => figure?.package ?? [])
  }

  get undoable(): Pick<Made, 'by' | 'label'> | null { return this.past.at(-1) ?? null }
  get redoable(): Pick<Made, 'by' | 'label'> | null { return this.future.at(-1) ?? null }
  /** The latest changes, newest last. */
  get recent(): readonly { rev: number, by: By, label: string, touched: string[] }[] { return this.log.slice(-20) }

  /**
   * Does `steps` as one change. `read`: the revision they were made for; when another has since changed what they
   * touch, nothing is done and Conflict thrown. `key`: what goes on with, a drag or a key held: each is done to the
   * film as it was before the first (`from`), so that what one passes over on the way is there again. Gives what was
   * touched.
   */
  perform(steps: readonly Step[], { by, label, key, read, also = [], auto, now = 0 }: { by: By, label: string, key?: string, read?: number, /** What of the plan it changes, by names of their own. */ also?: readonly string[], auto?: boolean, now?: number }): string[] {
    const source: Source = auto ? 'auto' : by.source
    const goesOn = this.goesOn(key, by, now)
    const before = goesOn ? this.past.at(-1)!.before : this.film
    const after = done(before, steps, source)
    const touched = touchedBetween(this.film, after)
    if (touched.length === 0) return touched
    touched.push(...also)
    if (read !== undefined) this.refuseStale(read, by, touched)
    const all = goesOn ? [...new Set([...this.past.pop()!.touched, ...touched])] : touched
    this.past.push({ before, after, by, label, key, at: now, rev: this.rev + 1, touched: all })
    if (this.past.length > STEPS_KEPT) this.past.shift()
    this.future = []
    this.put(after, by, label, touched)
    return touched
  }

  /** The film the next change with `key` is done to. */
  from(key: string, now: number, by: By = { source: 'hand' }): Film {
    return this.goesOn(key, by, now) ? this.past.at(-1)!.before : this.film
  }

  private goesOn(key: string | undefined, by: By, now: number): boolean {
    const last = this.past.at(-1)
    return key !== undefined && last?.key === key && same(last.by, by) && now - last.at < RUN_GAP && this.future.length === 0
  }

  /** Undoes the last change, whoever made it, and tells whose it was. */
  undo(): Pick<Made, 'by' | 'label'> | null {
    const last = this.past.pop()
    if (!last) return null
    this.future.push(last)
    this.put(last.before, { source: 'hand' }, 'undo', last.touched)
    return last
  }

  redo(): Pick<Made, 'by' | 'label'> | null {
    const next = this.future.pop()
    if (!next) return null
    this.past.push(next)
    this.put(next.after, { source: 'hand' }, 'redo', next.touched)
    return next
  }

  /**
   * Undoes the last change `by` made that is still as it left it, as a step of its own, whatever others changed
   * elsewhere since. Null when there is none; Conflict when others changed the same. `again`: does again what `by`
   * took back last, as long as it has changed nothing after that.
   */
  undoOwn(by: By, again = false): string | null {
    const mine = this.past.filter(made => same(made.by, by))
    const made = again ? undoneIn(mine).at(-1) : mine.findLast(({ back, rev }) => back === undefined && !this.taken.has(rev))
    if (!made || this.taken.has(made.rev)) return null
    const since = touchedBetween(made.after, this.film)
    // Which parts of a plan go in the user says, and that is said still.
    const only = asWorked(made.after.plan) === asWorked(this.film.plan)
    const clash = made.touched.filter(id => !ADDED.has(id) && since.includes(id) && !(id === 'film.plan' && only))
    if (clash.length > 0) throw new Conflict(this.rev, clash.map(id => this.lastOn(id)))
    const beside = movedUnder(made.before, made.after, this.film, since)
    if (beside.length > 0) throw new Conflict(this.rev, beside.map(id => this.lastOn(id)))
    const own = new Set(made.touched)
    // Each is where it was among the others: of two pictures that begin at once the later lies over the other.
    const stay = this.film.segments.filter(({ id }) => !own.has(id))
    const staying = new Set(stay.map(({ id }) => id))
    /** What comes back right after each that stays, and before them all. */
    const after = new Map<string | null, Segment[]>()
    let under: string | null = null
    for (const segment of made.before.segments) {
      if (staying.has(segment.id)) under = segment.id
      else if (own.has(segment.id)) after.set(under, [...after.get(under) ?? [], segment])
    }
    const segments = [...after.get(null) ?? [], ...stay.flatMap(segment => [segment, ...after.get(segment.id) ?? []])]
    const next = { ...this.film, segments }
    for (const id of made.touched) if (id.startsWith('film.') && !ADDED.has(id) && id !== BEATS) Object.assign(next, { [id.slice(5)]: made.before[id.slice(5) as keyof Film] })
    // Words put in since are gone by as they are heard, whatever was before those taken back.
    const wordsIn = ({ words, others = [] }: Film) => new Map([['', words], ...others.map(({ id, words }) => [id, words] as const)].map(([id, words]) => [id, JSON.stringify(words)]))
    const wordsWere = wordsIn(made.before)
    if (this.film.letters && !next.letters && [...wordsIn(next)].some(([id, words]) => words !== undefined && words !== wordsWere.get(id))) next.letters = this.film.letters
    if (made.touched.includes('film.plan') && next.plan) next.plan = takenAs(next.plan, this.film.plan)
    // A scene written anew is as it was; one that came with it stays, for others may show it by now.
    for (const id of made.touched) {
      const was = id.startsWith(SCENE) ? made.before.scenes?.[id.slice(SCENE.length)] : undefined
      if (was) next.scenes = { ...next.scenes, [id.slice(SCENE.length)]: was }
    }
    // Sounds and pictures stay; what was put right of one's beats is as it was.
    for (const [id, media] of Object.entries(made.after.media)) {
      const was = made.before.media[id]
      const alike = (a: Media, b: Media | undefined) => JSON.stringify(a.beats) === JSON.stringify(b?.beats)
      if (!was || alike(media, was)) continue
      if (!alike(media, this.film.media[id])) throw new Conflict(this.rev, [this.lastOn(MEDIA)])
      next.media = { ...next.media, [id]: { ...this.film.media[id], beats: was.beats } }
    }
    // What was put in since may be called as what comes back: of the plan and of the film each is another.
    const twice = (film: Film) => [
      ...film.plan?.put.filter(({ id }) => !id.startsWith('show-') && film.plan!.were?.[id] === undefined && film.segments.some(segment => segment.id === id)).map(({ id }) => id) ?? [],
      ...Object.keys(film.plan?.scenes ?? {}).filter(id => film.scenes?.[id]).map(id => `${SCENE}${id}`),
    ]
    const had = twice(this.film)
    const both = twice(next).filter(id => !had.includes(id))
    if (both.length > 0) throw new Conflict(this.rev, both.map(id => this.lastOn(id)))
    // Captions that others put in since stay seen.
    withLook(next, this.film.captions)
    // Each may be free and the two not go together: how long it is now, and that it goes round.
    if (wrongAction(next)) throw new Conflict(this.rev, ['film.action', 'film.seconds', 'film.frame'].filter(id => since.includes(id)).map(id => this.lastOn(id)))
    // What is done by one who is not in the film then would be done by another; nor is there one it could be for alone.
    // The first is always one there may be: a scene can be put in before they are.
    const there = [undefined, ...everyone(next)].map(idOf)
    // A place that went with nobody before may do so still.
    const lost = new Set(this.film.segments.flatMap(({ id, values }) => { const now = [undefined, ...everyone(this.film)].map(idOf); return [...withIn(values)].filter(whom => !now.includes(whom)).map(whom => `${id} ${whom}`) }))
    const gone = next.segments.filter(({ id, who, only, values }) => (who !== undefined && !there.includes(who)) || [...withIn(values)].some(whom => !there.includes(whom) && !lost.has(`${id} ${whom}`)) || (only !== undefined && !there.includes(only)))
    if (gone.length > 0) throw new Conflict(this.rev, gone.map(({ id }) => this.lastOn(since.includes(id) ? id : 'film.others')))
    // Another is the first by it: what was given to the first since is not theirs.
    if (made.before.seed !== made.after.seed) {
      const later = this.film.segments.filter(({ id, row, kind, who }) => who === undefined && (['show', 'her', 'mouth'].includes(row) || kind === 'voice') && made.after.segments.every(had => had.id !== id))
      if (later.length > 0) throw new Conflict(this.rev, later.map(({ id }) => this.lastOn(id)))
    }
    this.taken.add(made.rev)
    const label = made.back ?? made.label
    this.past.push({ before: this.film, after: next, by, label: again ? label : 'undo', at: 0, rev: this.rev + 1, touched: made.touched, ...(again ? { again } : { back: label }) })
    this.future = []
    this.put(next, by, again ? label : 'undo', made.touched)
    return label
  }

  private readonly taken = new Set<number>()

  /** The next change is a step of its own. */
  settle(): void {
    const last = this.past.at(-1)
    if (last) last.key = undefined
  }

  private put(film: Film, by: By, label: string, touched: string[]) {
    this.rev += 1
    this.film = film
    this.log = [...this.log, { rev: this.rev, by, label, touched }].slice(-400)
    for (const tell of this.told) tell()
  }

  private lastOn(id: string) {
    const entry = this.log.findLast(({ touched }) => touched.includes(id))
    return { id: id.startsWith(IN_PLAN) ? id.slice(IN_PLAN.length) : id, by: entry?.by.name ?? entry?.by.source ?? 'hand', label: entry?.label ?? '' }
  }

  /** Throws Conflict when others than `by` changed any of `touched` after revision `read`; without `touched`, anything. */
  refuseStale(read: number, by: By, touched?: readonly string[]): void {
    // Older than what is remembered: whatever is touched may have been changed.
    if (read < (this.log[0]?.rev ?? this.rev + 1) - 1 && this.log.length >= 400) throw new Conflict(this.rev, (touched ?? this.log.at(-1)!.touched).map(id => this.lastOn(id)))
    const others = new Set(this.log.filter(entry => entry.rev > read && !same(entry.by, by)).flatMap(({ touched }) => touched))
    for (const id of ADDED) others.delete(id)
    const clash = touched ? touched.filter(id => others.has(id)) : [...others]
    if (clash.length > 0) throw new Conflict(this.rev, clash.map(id => this.lastOn(id)))
  }
}
