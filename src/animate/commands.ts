// Everything that changes a film, as data: a button, a drag, a key and an agent ask for the same
// steps, a batch of them is done whole or not at all, and is one step to undo.

import type { Drawn } from './camera.ts'
import type { Captions, Curve, Fades, Fall, Film, Lettering, Media, Other, Plan, Scene, Segment, Source, Words } from './document.ts'
import type { BeatFix } from './pulse.ts'
import type { Recording } from './recording.ts'
import { comesIn, halvesOf } from './camera.ts'
import { goingBy, withIn } from '../scenes/whom.ts'
import { alongIn, everyone, idOf, moved, otherOf, whoOf } from './cast.ts'
import { parted } from './captions.ts'
import { notOfPlace, tidyChanges } from './changing.ts'
import { tidyCovers } from './covers.ts'
import { cutsIn, cutsOut } from './cuts.ts'
import { passing } from './entrances.ts'
import { captionsSince, CAST_SINCE, COVERS_SINCE, endOf, figureSince, FRAME_RATES, idsOf, intoAfter, isByFigures, isLaid, LETTERING_SINCE, LINES_SINCE, LONGEST, MOST_CAST, MOST_SCENES, MOST_SEGMENTS, MOUTH_SIZE_SINCE, MOUTH_SIZES, mayCut, mayJoin, mayShift, waves, mediaOf, mostOf, newId, partsWithin, PLAN_SINCE, sceneSince, SHORTEST, standSince, turnsSince, firstCaptions, usualCaptions, usualLettering, versionFor, wordsSince, wrongAction, wrongCaptions, wrongFalls, wrongFigureLivLiv, wrongLettering, wrongParts, wrongScene, wrongWith, wrongStand, tidyFades, wrongFades } from './document.ts'
import { tidyLivLiv } from '../livliv/toggles.ts'
import { mendable, mended } from './pulse.ts'
import { wrongRecording } from './recording.ts'
import { withoutTime, withTime } from './time.ts'

/** A segment as one asks for it: what is left out is as usual. */
export type Asked = Omit<Segment, 'id' | 'source' | 'amount'> & { id?: string, amount?: number }

export type Step =
  | { do: 'add', segment: Asked }
  | { do: 'change', id: string, set: Partial<Omit<Segment, 'id' | 'source'>>, /** It gives way to another: it stays whose it was, and its lock as it is. */ beside?: true }
  | { do: 'remove', id: string }
  | { do: 'split', id: string, at: number, /** The id of the second half; made up when left out. */ as?: string, /** Who is in the film, for a moving shot to go on where it was. */ her?: Drawn }
  /** Time put in, or taken out, and all that comes after goes with it (time.ts). */
  | { do: 'insert', at: number, seconds: number }
  | { do: 'excise', from: number, to: number }
  | { do: 'film', set: Partial<Pick<Film, 'name' | 'seconds' | 'frame' | 'seed' | 'figure' | 'stand' | 'mouthShift' | 'mouthSize' | 'draft' | 'action' | 'noShots'>> & { words?: Words | null, fades?: Fades | null, falls?: readonly Fall[] | null, captions?: Partial<Captions>, lettering?: Partial<Lettering> | null } }
  /** Another figure is in it, and one leaves it with all they do; the first gives their place to the next. */
  | { do: 'join', /** Made up when left out. */ id?: string, figure: Other['figure'], stand: Film['stand'], seed?: number }
  | { do: 'leave', who?: string }
  /** What is of one of them. */
  | { do: 'cast', who?: string, set: Partial<Pick<Film, 'figure' | 'stand' | 'draft'>> & { words?: Words | null, /** One farther forward, or back. */ step?: 1 | -1 } }
  | { do: 'media', id: string, media: Media | null }
  /** Takes in what was recorded of a face, under a name of its own. */
  | { do: 'recording', id: string, recording: Recording }
  /** Takes in a scene drawn by code, or writes the one that is called so anew. */
  | { do: 'scene', id: string, scene: Scene }
  /** Lays a plan before the user, or takes it away; `take`: with these of it in the film (plan.ts), one without an id of its own as a new one. */
  | { do: 'plan', plan: Plan | null, /** What is in the film from then on, in place of all there was; one with no id gets one. */ take?: { segments: readonly Segment[], scenes: Record<string, Scene> } }
  /** Puts right what was heard wrong of a sound's beats. */
  | { do: 'beats', media: string, fix: BeatFix }
  /** All unlocked segments of a source on these rows, replaced by others: a first draft made again. */
  | { do: 'redo', rows: readonly string[], segments: readonly Asked[], /** Of this figure alone. */ who?: string, from?: number, to?: number, /** Those given are put in wherever they begin. */ all?: true }

const wrongDraft = (draft: NonNullable<Film['draft']>) => (draft.lively >= 0 && draft.lively <= 2 && Number.isInteger(draft.take) ? null : 'draft must be lively 0 to 2 and take a whole number')
/** An id no figure of `film` has or had: what a segment or a step back says of one is not of another. */
const newWho = ({ others = [], segments }: Pick<Film, 'others' | 'segments'>) => `c${1 + Math.max(1, ...others.map(({ id }) => Number(id.slice(1))), ...segments.flatMap(({ who, only, values }) => [who, only, ...withIn(values)].flatMap(id => (id && /^c\d+$/.test(id) ? Number(id.slice(1)) : []))))}`

/** Why a batch was not done: which step, and what is wrong with it. */
export class Refused extends Error {
  constructor(readonly step: number, reason: string) {
    super(reason)
  }
}

/** How far a shot moves where it is not said. */
const A_LITTLE = 0.3
const tidy = (value: number) => Math.round(value * 1000) / 1000
const TIMES = ['start', 'duration', 'peak', 'fadeIn', 'fadeOut', 'into'] as const

/** Whether `set` makes one half of a shot cut in two one of its own: it moves otherwise, or begins or ends otherwise where it was cut. */
function isItsOwn({ start, duration, move, turn = 0, ease = 'soft', whole }: Segment, set: Partial<Segment>): boolean {
  if (('move' in set && (set.move ?? undefined) !== move) || ('turn' in set && (set.turn ?? 0) !== turn) || ('ease' in set && (set.ease ?? 'soft') !== ease)) return true
  if (Math.abs((set.duration ?? duration) - duration) < 0.001) return false
  return Math.abs((set.start ?? start) - start) < 0.001 ? whole!.after > 0 : whole!.before > 0
}

/** `segment` with times in thousandths, and none of what is not given. */
function tidied(segment: Segment): Segment {
  const next = Object.fromEntries(Object.entries(segment).filter(([, value]) => value !== undefined && value !== null)) as unknown as Segment
  for (const name of TIMES) if (typeof next[name] === 'number') next[name] = tidy(next[name])
  if (Array.isArray(next.curve)) next.curve = next.curve.map(tidy) as unknown as Curve
  if (next.place) {
    const { angle, flip, ...place } = next.place
    next.place = { ...place, ...(angle ? { angle } : {}), ...(flip ? { flip } : {}) }
  }
  if (next.look) {
    next.look = plainly(next.look)
    if (Object.keys(next.look).length === 0) delete next.look
  }
  if (next.keys) {
    next.keys = tidyChanges(next.keys)
    if (!next.keys) delete next.keys
  }
  if (next.peak !== undefined && next.peak > next.duration) next.peak = next.duration
  // A light, the wind, and a toggle have no fade or easing.
  if (next.part === 'light' || next.part === 'toggle') for (const name of ['fadeIn', 'fadeOut', 'ease'] as const) delete next[name]
  // As usual is not said.
  if (isLaid(next.row)) {
    if (next.layer === 0) delete next.layer
    if (next.opacity === 1) delete next.opacity
    if (next.dim === 0) delete next.dim
    if (next.covers !== undefined) next.covers = tidyCovers(next.covers)
    if (next.covers === undefined) delete next.covers
    if (next.contact === 0) delete next.contact
    if (String(next.blend) === 'normal') delete next.blend
    if (next.mask === 'none') delete next.mask
    if (next.only === 'all') delete next.only
    if (next.lights === 0) delete next.lights
  }
  // Coming or going some way takes a while: as long as is usual, where it is not said.
  if (next.row === 'show') {
    if (next.stand) next.stand = tidyStand(next.stand)
    if (next.opacity === 1) delete next.opacity
    if (next.dim === 0) delete next.dim
    if (next.enter && next.fadeIn === undefined) Object.assign(next, passing(next.enter, false))
    if (next.leave && next.fadeOut === undefined) Object.assign(next, passing(next.leave, true))
    if (next.fadeIn === 0) delete next.enter
    if (next.fadeOut === 0) delete next.leave
  }
  return next
}

/** `all` without what is not given, or taken away. */
const plainly = <T extends object>(all: T): T => Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined && value !== null)) as T

/** Where one stands, without what is as usual of it. */
function tidyStand({ angle, flip, ...stand }: Film['stand']): Film['stand'] {
  return { ...stand, ...(angle ? { angle } : {}), ...(flip ? { flip } : {}) }
}

/** A figure without empty `livliv` toggles/feel. */
function tidyFigure<T extends Film['figure']>(figure: T): T {
  if (!figure || figure.livliv === undefined) return figure
  const livliv = tidyLivLiv(figure.livliv)
  const { livliv: _, ...rest } = figure
  return (livliv ? { ...rest, livliv } : rest) as T
}

/** `values` with `set` of them otherwise: null takes one back to how the scene itself says it. */
function valuesWith(values: Segment['values'], set: object = {}): Segment['values'] {
  const all = Object.fromEntries(Object.entries({ ...values, ...set }).filter(([, value]) => value !== null && value !== undefined))
  return Object.keys(all).length > 0 ? all : undefined
}

/**
 * Which of the captions `were` those `put` in their place are: the ones that say the same, the nearest first, then those
 * that are where one was. They stay the same ones, and with them how their lettering is designed.
 */
function againAs(put: readonly Asked[], were: readonly Segment[]): Map<Asked, string> {
  const again = new Map<Asked, string>()
  const left = new Set(were)
  const captions = put.filter(({ row }) => row === 'caption')
  const pair = (fits: (asked: Asked, was: Segment) => boolean) => {
    const pairs = captions.flatMap(asked => (again.has(asked) ? [] : [...left].filter(was => fits(asked, was)).map(was => ({ asked, was, off: Math.abs(was.start - asked.start) }))))
    for (const { asked, was } of pairs.sort((a, b) => a.off - b.off)) {
      if (again.has(asked) || !left.delete(was)) continue
      again.set(asked, was.id)
    }
  }
  pair((asked, was) => asked.text === was.text)
  pair((asked, was) => Math.min(endOf(was), asked.start + asked.duration) - Math.max(was.start, asked.start) > 0.5 * Math.max(was.duration, asked.duration))
  return again
}

/** `segments`, of what was `was`, in a film that is `seconds` long now: what went on until its end still does. */
function toEnd(segments: readonly Segment[], was: Pick<Film, 'seconds' | 'segments'>, seconds: number): Segment[] {
  if (seconds === was.seconds) return [...segments]
  // Whoever is seen until its end, unless they are seen again after it. As with a longer film, so with a shorter one: how they go is at its end.
  const goesOn = (segment: Segment) => Math.abs(endOf(segment) - was.seconds) < 0.002 && !segments.some(other => other.row === 'show' && other.who === segment.who && other.start > segment.start)
  const seen = segments.map(segment => (segment.row === 'show' && goesOn(segment) && seconds - segment.start >= SHORTEST ? { ...segment, duration: tidy(seconds - segment.start) } : segment))
  // So does the backdrop, unless these say how long it is or another is put after it.
  const end = was.seconds - 0.002
  if (seconds < was.seconds || seen.some(({ row, start }) => row === 'backdrop' && start > end)) return seen
  return seen.map(segment => (segment.row === 'backdrop' && endOf(segment) > end && endOf(segment) < seconds && was.segments.some(({ id, start, duration }) => id === segment.id && start === segment.start && duration === segment.duration) ? { ...segment, duration: tidy(seconds - segment.start) } : segment))
}

/** `film` with `steps` done by `by`; throws Refused at the first that cannot be, and nothing is done. */
export function done(film: Film, steps: readonly Step[], by: Source): Film {
  let next = film
  const order = new Map(film.segments.map((segment, index) => [segment.id, index]))
  let segments: (Segment | null)[] = [...film.segments]
  let count = segments.length
  /** As the film was when its length was last settled. */
  let was: Pick<Film, 'seconds' | 'segments'> = film
  const taken = idsOf(film)
  const add = (asked: Asked, at: number, source: Source) => {
    if (asked.id !== undefined && taken.has(asked.id)) throw new Refused(at, `there is a segment ${asked.id} already`)
    const segment = tidied({ amount: asked.row === 'camera' ? A_LITTLE : 1, ...asked, id: asked.id ?? newId({ segments: [] }, taken), source })
    const wrong = wrongWith(segment, next)
    if (wrong) throw new Refused(at, wrong)
    taken.add(segment.id)
    order.set(segment.id, segments.push(segment) - 1)
    if (next.version < versionFor(segment)) next = { ...next, version: versionFor(segment) }
    if (segment.row === 'caption' && !next.captions) next = { ...next, captions: firstCaptions(next.frame) }
    if (++count > MOST_SEGMENTS) throw new Refused(at, `more than ${MOST_SEGMENTS} segments`)
  }
  /** One half of a shot made one of its own, that was still coming over, does so from what the other had come to; not where it begins otherwise. */
  const comingOn = (segment: Segment, { start, duration }: Partial<Segment> = {}): Partial<Segment> => {
    if (segment.fadeIn || !segment.whole?.coming || (start ?? segment.start) !== segment.start || (duration ?? segment.duration) !== segment.duration) return {}
    const fadeIn = comesIn({ segments: segments.filter(segment => segment !== null) }, segment)
    return fadeIn > 0 ? { fadeIn } : {}
  }
  const find = (id: string, at: number) => {
    if (!order.has(id)) {
      // One who is seen all along has no segment that says so until it is changed.
      const along = everyone(next).map(who => alongIn({ ...next, segments: segments.filter(segment => segment !== null) }, who)).find(along => along?.id === id)
      if (along) {
        // In a plan it may be there too: it is the same.
        taken.delete(along.id)
        add(along, at, by)
      }
    }
    const index = order.get(id)
    const segment = index === undefined ? null : segments[index]
    if (!segment) throw new Refused(at, `there is no segment ${id}`)
    return [index!, segment] as const
  }
  for (const [at, step] of steps.entries()) {
    if (step.do === 'add') {
      add(step.segment, at, by)
    } else if (step.do === 'change') {
      const [index, segment] = find(step.id, at)
      // What is changed by hand or by an agent is kept as it was put; a lock given or taken alone is only that.
      const only = Object.keys(step.set).every(name => name === 'locked')
      // Of a kind that does not go as far, it is all there is.
      // An ease that is picked takes the place of a curve.
      // Of what is set of a scene only that is changed which is given; another scene knows none of it.
      const values = step.set.values || (step.set.scene !== undefined && step.set.scene !== segment.scene) ? { values: valuesWith(step.set.scene === undefined || step.set.scene === segment.scene ? segment.values : undefined, step.set.values) } : {}
      // Of what changes, only that which is given.
      const filled = ('place' in step.set && !step.set.place) || ('stand' in step.set && !step.set.stand)
      const keys = step.set.keys || filled ? { keys: { ...(filled ? notOfPlace(segment.keys) : segment.keys), ...step.set.keys } } : {}
      // What stands behind the figures is not masked by them, nor for one of them.
      // And what is before them throws no light of its own on them.
      const behind = step.set.row === 'backdrop' ? { ...(isByFigures(segment.mask) ? { mask: undefined } : {}), only: undefined } : step.set.row === 'front' ? { lights: undefined, covers: undefined, contact: undefined } : {}
      // Another picture has nothing of it there.
      const other = typeof segment.covers === 'object' && ['media', 'scene'].some(name => step.set[name as 'media'] !== undefined && step.set[name as 'media'] !== segment[name as 'media']) ? { covers: undefined, contact: undefined } : {}
      // Nor is their shadow on what no more stands before them.
      const bare = 'covers' in step.set && !(step.set.covers && tidyCovers(step.set.covers)) ? { contact: undefined } : {}
      // What a half of a shot kept in mind of all of it is over once it moves or leans otherwise.
      const { coming: _, ...halved } = segment.whole ?? { before: 0, after: 0 }
      const kept = !segment.whole ? {} : isItsOwn(segment, step.set) ? { whole: undefined, ...comingOn(segment, step.set) } : 'fadeIn' in step.set ? { whole: halved } : {}
      const half = { ...('move' in step.set ? { slide: undefined } : {}), ...('roll' in step.set || 'turn' in step.set ? { leans: undefined } : {}), ...kept }
      const changed = tidied({ ...segment, ...behind, ...other, ...bare, ...half, ...(only ? {} : lineOf(segment)), ...(step.set.ease ? { curve: undefined } : {}), ...(step.set.ease || step.set.curve ? { shift: undefined, via: undefined } : {}), ...('shift' in step.set ? { ease: undefined, curve: undefined, fadeIn: undefined, ...(step.set.shift ? {} : { via: undefined }) } : {}), ...step.set, ...values, ...keys, ...(step.set.kind !== undefined && step.set.amount === undefined ? { amount: Math.min(segment.amount, mostOf(step.set.kind)) } : {}), id: segment.id, source: only || step.beside ? segment.source : by, ...(only || step.beside || step.set.locked !== undefined ? {} : { locked: true }) })
      // Made one that is not cut to, or that is held, it is cut no more there.
      if (changed.cut && step.set.cut === undefined && (!mayCut(changed) || (changed.then === 'hold' && changed.cut !== 'in'))) {
        if (mayCut(changed) && changed.cut === 'both') changed.cut = 'in'
        else delete changed.cut
      }
      // What it was control by control is nothing to what it is made.
      if (segment.kind === 'curves' && changed.kind !== 'curves') {
        if (!step.set.values) delete changed.values
        if (step.set.into === undefined) delete changed.into
      }
      if (changed.together && step.set.together === undefined && !mayJoin(changed)) delete changed.together
      if (changed.shift && step.set.shift === undefined && !mayShift(changed)) {
        delete changed.shift
        delete changed.via
      }
      if (!waves(changed) && changed.kind !== 'video') for (const name of ['rate', 'reach'] as const) if (step.set[name] === undefined) delete changed[name]
      if (changed.overlap !== undefined && step.set.overlap === undefined && changed.kind !== 'video') delete changed.overlap
      const wrong = wrongWith(changed, next)
      if (wrong) throw new Refused(at, wrong)
      segments[index] = changed
      if (next.version < versionFor(changed)) next = { ...next, version: versionFor(changed) }
    } else if (step.do === 'remove') {
      const [index] = find(step.id, at)
      segments[index] = null
      count -= 1
    } else if (step.do === 'split') {
      const [index, segment] = find(step.id, at)
      if (!(step.at >= segment.start + SHORTEST && step.at <= endOf(segment) - SHORTEST)) throw new Refused(at, 'at must be within the segment')
      // What a caption says goes in two with it.
      const share = (step.at - segment.start) / segment.duration
      const text = segment.row === 'caption' ? parted(segment.text!, share) : null
      const under = segment.under === undefined ? null : parted(segment.under, share)
      const half = (index: 0 | 1) => ({ ...(text ? { text: text[index] } : {}), ...(text && under ? { under: under[index] } : {}) })
      // A layer cut between its fades, like a figure that stays on screen, comes once and goes once.
      const betweenFades = isLaid(segment.row) && tidy(step.at - segment.start) >= (segment.fadeIn ?? 0) && tidy(endOf(segment) - step.at) >= (segment.fadeOut ?? 0)
      const shots: readonly Partial<Segment>[] = segment.row === 'show' || betweenFades ? [{ fadeOut: undefined, leave: undefined }, { fadeIn: undefined, enter: undefined }] : segment.cut ? [{ cut: cutsIn(segment) ? 'in' : undefined }, { cut: cutsOut(segment) ? 'out' : undefined }] as const : segment.row !== 'camera' ? [{}, {}] : step.her ? halvesOf({ ...next, segments: segments.filter(segment => segment !== null) }, step.her, segment, share) : [{ whole: undefined, ...comingOn(segment) }, { fadeIn: undefined, whole: undefined }]
      const first = tidied({ ...segment, ...lineOf(segment), ...half(0), ...shots[0], duration: step.at - segment.start, source: by, locked: true })
      segments[index] = first
      const { id: _, source: __, ...rest } = segment
      // She is there already.
      const there = segment.shift ? { shift: undefined, via: undefined, fadeIn: undefined } : {}
      add({ ...rest, ...lineOf(segment), ...half(1), ...shots[1], ...there, start: step.at, duration: endOf(segment) - step.at, peak: undefined, locked: true, ...intoAfter(shots[1].keys ? { ...segment, keys: shots[1].keys } : segment, step.at - segment.start, next), id: step.as }, at, by)
    } else if (step.do === 'film') {
      const { words, captions, lettering, fades, falls, ...set } = step.set
      const was = next.seconds
      if (set.seconds !== undefined && !(set.seconds >= SHORTEST && set.seconds <= LONGEST)) throw new Refused(at, `seconds must be ${SHORTEST} to ${LONGEST}`)
      if (set.mouthShift !== undefined && !(Math.abs(set.mouthShift) <= 0.12)) throw new Refused(at, 'mouthShift must be −0.12 to 0.12 seconds')
      if (set.mouthSize !== undefined && !(set.mouthSize >= MOUTH_SIZES[0] && set.mouthSize <= MOUTH_SIZES[1])) throw new Refused(at, `mouthSize must be ${MOUTH_SIZES.join(' to ')}`)
      if (set.frame && !(set.frame.width % 2 === 0 && set.frame.height % 2 === 0 && set.frame.width >= 16 && set.frame.height >= 16 && set.frame.width <= 3840 && set.frame.height <= 3840 && FRAME_RATES.includes(set.frame.fps) && /^#[0-9a-f]{6}$/i.test(set.frame.background))) throw new Refused(at, `frame must be even sizes of 16 to 3840, ${FRAME_RATES.join(', ')} fps, and a #rrggbb background`)
      const bad = (set.stand && wrongStand(set.stand)) || (set.draft && wrongDraft(set.draft)) || (set.figure && wrongFigureLivLiv(set.figure)) || (falls !== undefined && falls !== null && wrongFalls(falls))
      if (bad) throw new Refused(at, bad)
      if (set.figure) set.figure = tidyFigure(set.figure)
      if (falls !== undefined) next = { ...next, falls: falls && falls.length > 0 ? [...falls] : undefined }
      if (set.stand) {
        set.stand = tidyStand(set.stand)
        next = { ...next, version: Math.max(next.version, standSince(set.stand)) }
      }
      if (set.figure === null && next.others?.length) throw new Refused(at, 'the film has other figures: take the first one out with leave')
      if (set.name !== undefined && (typeof set.name !== 'string' || set.name.length > 200)) throw new Refused(at, 'name must be up to 200 letters')
      if ('action' in set && !(set.action && next.action)) throw new Refused(at, next.action ? 'an action stays one' : 'a film is an action from its beginning or never')
      if ((captions || lettering) && next.action) throw new Refused(at, 'an action has no captions')
      if (fades !== undefined) {
        const all = fades && plainly({ ...next.fades, ...fades })
        const wrong = all && (next.action ? 'an action is on nothing: it has no fades' : wrongFades(all))
        if (wrong) throw new Refused(at, wrong)
        const tidy = all ? tidyFades(all) : undefined
        next = { ...next, fades: tidy, ...(tidy ? { version: Math.max(next.version, COVERS_SINCE) } : {}) }
      }
      if (lettering) {
        const all = Object.fromEntries(Object.entries({ ...(next.lettering ?? usualLettering), ...lettering }).filter(([, value]) => value !== undefined && value !== null)) as unknown as Lettering
        const wrong = wrongLettering(all)
        if (wrong) throw new Refused(at, wrong)
        next = { ...next, lettering: all, version: Math.max(next.version, LETTERING_SINCE) }
      } else if (lettering === null) {
        next = { ...next, lettering: undefined }
      }
      let look = next.captions
      // Where they were put by themselves they go by the frame.
      if (set.frame && look && look.y === usualCaptions(next.frame).y) look = { ...look, y: usualCaptions(set.frame).y }
      if (captions) look = plainly({ ...(look ?? firstCaptions(set.frame ?? next.frame)), ...captions })
      const badly = captions && wrongCaptions(look!)
      if (badly) throw new Refused(at, badly)
      next = { ...next, ...set, ...(look === next.captions ? {} : { captions: look }), ...(captions ? { version: Math.max(next.version, versionFor({ row: 'caption' })) } : {}), ...(words === undefined ? {} : { words: words ?? undefined }), ...(words ? { letters: 'heard' as const } : {}) }
      if (next.plan && next.seconds < was) next = { ...next, plan: { ...next.plan, parts: partsWithin(next.plan.parts, next.seconds) } }
      // What goes on to the end does so in the plan as in the film.
      if (next.plan && next.seconds > was) next = { ...next, plan: { ...next.plan, put: next.plan.put.map(segment => (['camera', 'backdrop', 'show'].includes(segment.row) && Math.abs(endOf(segment) - was) < 0.002 ? { ...segment, duration: tidy(next.seconds - segment.start) } : segment)) } }
      if (set.figure?.kind) next = { ...next, version: Math.max(next.version, figureSince(set.figure)) }
      const wrong = wrongAction(next)
      if (wrong) throw new Refused(at, wrong)
      // The shot that went on to the film's end still does.
      if (set.seconds !== undefined && set.seconds > was && !segments.some(segment => segment?.row === 'camera' && segment.start > was - 0.002)) segments = segments.map(segment => (segment?.row === 'camera' && Math.abs(endOf(segment) - was) < 0.002 ? { ...segment, duration: tidy(set.seconds! - segment.start) } : segment))
    } else if (step.do === 'insert' || step.do === 'excise') {
      if (next.action?.lines) throw new Refused(at, 'dialogue is as long as its lines')
      if (next.plan) throw new Refused(at, 'there is a plan before the user, whose parts lie where the film’s are now: they take it, or put it away, first')
      const now = { ...next, segments: toEnd(segments.filter(segment => segment !== null), was, next.seconds) }
      const [from, to] = step.do === 'insert' ? [tidy(step.at), tidy(step.at + step.seconds)] : [tidy(step.from), tidy(step.to)]
      if (!(from >= 0 && from <= next.seconds && to - from >= SHORTEST - 1e-6) || (step.do === 'excise' && to > next.seconds)) throw new Refused(at, step.do === 'insert' ? `at must be 0 to ${next.seconds}, the film’s end, and seconds ${SHORTEST} at least` : `from and to must be within the film, 0 to ${next.seconds}, and to after from`)
      if (step.do === 'insert' ? next.seconds + to - from > LONGEST : next.seconds - (to - from) < SHORTEST) throw new Refused(at, `a film is ${SHORTEST} to ${LONGEST} seconds long`)
      const made = step.do === 'insert' ? withTime(now, from, to - from, taken) : withoutTime(now, from, to, taken)
      const had = new Set(now.segments)
      for (const segment of made.segments) {
        if (had.has(segment)) continue
        const wrong = wrongWith(segment, made)
        if (wrong) throw new Refused(at, `${segment.id}: ${wrong}`)
        taken.add(segment.id)
      }
      const wrong = wrongAction(made)
      if (wrong) throw new Refused(at, wrong)
      if (made.segments.length > MOST_SEGMENTS) throw new Refused(at, `more than ${MOST_SEGMENTS} segments`)
      ;[next, was, segments, count] = [made, made, [...made.segments], made.segments.length]
      order.clear()
      for (const [index, { id }] of made.segments.entries()) order.set(id, index)
    } else if (step.do === 'join') {
      if (next.action) throw new Refused(at, 'an action is of one figure alone')
      if (!next.figure) throw new Refused(at, 'the film has no figure yet: put the first one in')
      if ((next.others?.length ?? 0) + 1 >= MOST_CAST) throw new Refused(at, `a film has ${MOST_CAST} figures at most`)
      const id = step.id ?? newWho({ others: next.others, segments: segments.filter(segment => segment !== null) })
      if (everyone(next).some(who => idOf(who) === id)) throw new Refused(at, `there is a figure ${id} already`)
      const bad = wrongStand(step.stand) || wrongFigureLivLiv(step.figure)
      if (bad) throw new Refused(at, bad)
      const figure = tidyFigure(step.figure)
      next = { ...next, version: Math.max(next.version, CAST_SINCE, standSince(step.stand), figureSince(figure)), others: [...next.others ?? [], { id, figure, stand: tidyStand(step.stand), seed: step.seed ?? next.seed + 1009 * Number(id.slice(1)) }], ...(next.order ? { order: [...next.order, id] } : {}) }
    } else if (step.do === 'leave') {
      const who = whoOf(step.who)
      const { others = [] } = next
      const left = who === undefined ? others[0] : otherOf(next, who)
      if (!left) throw new Refused(at, who === undefined ? 'she is the only one in the film' : `there is no figure ${who}`)
      const rest = others.filter(each => each !== left)
      const order = next.order?.flatMap(id => (id === idOf(who) ? [] : who === undefined && id === left.id ? [idOf(undefined)] : [id]))
      next = { ...next, others: rest.length > 0 ? rest : undefined, order: rest.length > 0 ? order : undefined, ...(who === undefined ? { figure: left.figure, stand: left.stand, seed: left.seed, draft: left.draft } : {}) }
      // Taking the first one's place, a voice of their own is the film's, and what is said in it.
      if (who === undefined && segments.some(segment => segment?.kind === 'voice' && segment.who === left.id)) next = { ...next, words: left.words }
      const ownVoice = segments.some(segment => segment?.kind === 'voice' && segment.who === left.id)
      const now = (id: string) => (id === idOf(who) ? null : who === undefined && id === left.id ? idOf(undefined) : id)
      segments = segments.map(each => {
        if (!each) return null
        const segment = each.values ? { ...each, values: goingBy(each.values, now) } : each
        // The voice of the first is anyone's who has none of their own; captions stay; a shot is then of the first.
        const goes = segment.only === idOf(who) || (segment.who === who && (['show', 'her', 'mouth'].includes(segment.row) || (segment.kind === 'voice' && (who !== undefined || ownVoice))))
        if (goes) return null
        if (who === undefined && segment.only === left.id) return { ...segment, only: idOf(undefined) }
        const { who: whose, ...plain } = segment
        return whose !== undefined && whose === (who === undefined ? left.id : who) ? plain : segment
      })
      count = segments.filter(segment => segment !== null).length
    } else if (step.do === 'cast') {
      const who = whoOf(step.who)
      const { step: by, ...set } = step.set
      const bad = (set.stand && wrongStand(set.stand)) || (set.draft && wrongDraft(set.draft)) || (set.figure && wrongFigureLivLiv(set.figure))
      if (bad) throw new Refused(at, bad)
      if (who !== undefined && !otherOf(next, who)) throw new Refused(at, `there is no figure ${who}`)
      if (who === undefined && Object.keys(set).length > 0) throw new Refused(at, 'what is of the first figure is set of the film')
      if (set.figure === null) throw new Refused(at, 'one is taken out with leave')
      const { words, figure: rawFigure, ...rest } = set
      const figure = rawFigure ? tidyFigure(rawFigure) : undefined
      if (rest.stand) {
        rest.stand = tidyStand(rest.stand)
        next = { ...next, version: Math.max(next.version, standSince(rest.stand)) }
      }
      if (figure) next = { ...next, version: Math.max(next.version, figureSince(figure)) }
      if (Object.keys(set).length > 0) next = { ...next, others: next.others!.map(other => (other.id === who ? { ...other, ...rest, ...(figure ? { figure } : {}), ...(words === undefined ? {} : { words: words ?? undefined }) } : other)) }
      if (words) next = { ...next, letters: 'heard' }
      if (by !== undefined && next.others) next = { ...next, order: moved(next, who, by) }
    } else if (step.do === 'media') {
      if (step.media === null && segments.some(segment => segment && mediaOf(segment).includes(step.id))) throw new Refused(at, `${step.id} is still on the timeline`)
      const { [step.id]: _, ...others } = next.media
      next = { ...next, media: step.media ? { ...others, [step.id]: step.media } : others }
    } else if (step.do === 'recording') {
      if (next.recordings && Object.hasOwn(next.recordings, step.id)) throw new Refused(at, `there is a recording ${step.id} already`)
      const wrong = wrongRecording(step.recording)
      if (wrong) throw new Refused(at, wrong)
      next = { ...next, recordings: { ...next.recordings, [step.id]: step.recording } }
    } else if (step.do === 'scene') {
      const wrong = /^\w{1,40}$/.test(step.id) ? wrongScene(step.scene) : 'a scene’s id must be 1 to 40 letters, digits or _'
      if (wrong) throw new Refused(at, wrong)
      if (next.action) throw new Refused(at, 'an action is she alone: it has no scenes')
      if (Object.keys(next.scenes ?? {}).length >= MOST_SCENES && !Object.hasOwn(next.scenes!, step.id)) throw new Refused(at, `a film has ${MOST_SCENES} scenes at most`)
      next = { ...next, version: Math.max(next.version, sceneSince(step.scene)), scenes: { ...next.scenes, [step.id]: { name: step.scene.name, code: step.scene.code } } }
    } else if (step.do === 'plan') {
      const wrong = step.plan && (next.action ? 'an action is she alone: it has no plan' : wrongParts(step.plan, next.seconds))
      if (wrong) throw new Refused(at, wrong)
      const { plan: _, ...rest } = next
      next = { ...rest, ...(step.plan ? { plan: step.plan, version: Math.max(next.version, PLAN_SINCE, ...step.plan.put.map(versionFor)) } : {}) }
      if (!step.take) continue
      const scenes = { ...next.scenes, ...step.take.scenes }
      if (Object.keys(scenes).length > MOST_SCENES) throw new Refused(at, `a film has ${MOST_SCENES} scenes at most`)
      if (Object.keys(scenes).length > 0) next = { ...next, version: Math.max(next.version, ...Object.values(scenes).map(sceneSince)), scenes }
      if (step.take.segments.length > MOST_SEGMENTS) throw new Refused(at, `more than ${MOST_SEGMENTS} segments`)
      for (const { id } of step.take.segments) taken.add(id)
      // Whose each is goes with it: what the AI made stays the AI's to change.
      segments = step.take.segments.map(given => {
        const had = segments[order.get(given.id) ?? -1]
        if (had && (had === given || JSON.stringify(had) === JSON.stringify(given))) return had
        const segment = tidied(given.id ? given : { ...given, id: newId({ segments: [] }, taken) })
        taken.add(segment.id)
        const wrong = wrongWith(segment, next)
        if (wrong) throw new Refused(at, wrong)
        next = { ...next, version: Math.max(next.version, versionFor(segment)) }
        if (segment.row === 'caption' && !next.captions) next = { ...next, captions: firstCaptions(next.frame) }
        return segment
      })
      order.clear()
      for (const [index, segment] of segments.entries()) order.set(segment!.id, index)
      count = segments.length
    } else if (step.do === 'beats') {
      const media = next.media[step.media]
      if (!media?.beats) throw new Refused(at, `${step.media} has no beats that were found`)
      if (!mendable(media.beats, step.fix)) throw new Refused(at, `its beats cannot be put right by ${step.fix}: they are so already, or would be faster or slower than anyone counts`)
      next = { ...next, media: { ...next.media, [step.media]: { ...media, beats: mended(media.beats, step.fix) } } }
    } else if (step.do === 'redo') {
      const [from, to] = [step.from ?? 0, step.to ?? Infinity]
      const were: Segment[] = []
      for (const [index, segment] of segments.entries()) {
        if (!segment || segment.locked || segment.source !== 'auto' || !step.rows.includes(segment.row) || (segment.row !== 'camera' && segment.who !== step.who) || segment.start < from || segment.start >= to) continue
        segments[index] = null
        count -= 1
        if (segment.row === 'caption') were.push(segment)
      }
      const put = step.segments.filter(asked => step.all || (asked.start >= from && asked.start < to))
      const again = againAs(put, were)
      for (const asked of put) {
        const id = again.get(asked)
        if (id !== undefined) taken.delete(id)
        add({ ...asked, ...(id === undefined ? {} : { id }), ...(step.who === undefined ? {} : { who: step.who }) }, at, 'auto')
      }
    } else {
      throw new Refused(at, `there is no step ${String((step as { do: unknown }).do)}`)
    }
  }
  segments = segments.filter(segment => segment !== null)
  segments = toEnd(segments as Segment[], was, next.seconds)
  if (next.action?.lines && next.version < LINES_SINCE) next = { ...next, version: LINES_SINCE }
  if (next.version < wordsSince(next)) next = { ...next, version: wordsSince(next) }
  if (next.captions && next.version < captionsSince(next.captions)) next = { ...next, version: captionsSince(next.captions) }
  const turns = turnsSince({ ...next, segments: segments.filter(segment => segment !== null) })
  if (next.version < turns) next = { ...next, version: turns }
  if (next.mouthSize !== undefined && next.version < MOUTH_SIZE_SINCE) next = { ...next, version: MOUTH_SIZE_SINCE }
  /** As one wants it, by itself or with a plan. */
  const takesOut = steps.some(step => step.do === 'remove' || step.do === 'excise' || (step.do === 'plan' && step.take !== undefined))
  const shots = (among: readonly (Segment | null)[]) => among.some(segment => segment?.row === 'camera')
  if (shots(segments)) {
    if (next.noShots) next = { ...next, noShots: false }
  } else if (shots(film.segments) && takesOut) {
    next = { ...next, noShots: true }
  }
  const same = segments.length === film.segments.length && segments.every((segment, index) => segment === film.segments[index])
  if (!same && next.captions) {
    const some = (among: readonly (Segment | null)[]) => among.some(segment => segment?.row === 'caption')
    if (some(segments)) {
      const { out, ...captions } = next.captions
      if (out) next = { ...next, captions }
    } else if (next.words && some(film.segments) && takesOut) {
      next = { ...next, captions: { ...next.captions, out: true } }
    }
  }
  return { ...next, segments: same ? film.segments : segments as Segment[] }
}

/** What a caption made by itself said, kept with it once it is changed. */
const lineOf = ({ row, source, of, text, start }: Segment): Pick<Segment, 'of'> => (row === 'caption' && of === undefined && source === 'auto' ? { of: { text: text!, start } } : {})

/** What a scene is called among what was touched, before its id. */
export const SCENE = 'scene.'

/** Which segments, scenes (`scene.x1`), and which of the film's own fields (`film.name`), differ between two of its states. */
export function touchedBetween(before: Film, after: Film): string[] {
  const touched: string[] = []
  if (before.segments !== after.segments) {
    const was = new Map(before.segments.map(segment => [segment.id, segment]))
    for (const segment of after.segments) {
      const old = was.get(segment.id)
      if (old !== segment && JSON.stringify(old) !== JSON.stringify(segment)) touched.push(segment.id)
      was.delete(segment.id)
    }
    touched.push(...was.keys())
  }
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<Exclude<keyof Film, symbol>>) {
    if (name === 'scenes') {
      const [was, is] = [before.scenes ?? {}, after.scenes ?? {}]
      if (was !== is) for (const id of new Set([...Object.keys(was), ...Object.keys(is)])) if (was[id]?.code !== is[id]?.code || was[id]?.name !== is[id]?.name) touched.push(`${SCENE}${id}`)
    } else if (name !== 'segments' && before[name] !== after[name] && JSON.stringify(before[name]) !== JSON.stringify(after[name])) touched.push(`film.${name}`)
  }
  // Listened to for the first time it is as it was put in.
  if (Object.entries(after.media).some(([id, { beats }]) => before.media[id]?.beats && JSON.stringify(before.media[id].beats) !== JSON.stringify(beats))) touched.push('film.beats')
  return touched
}
