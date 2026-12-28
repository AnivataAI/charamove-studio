// Scenes as an AI writes them (../scenes/): each is read and drawn before it goes in the film, and what is wrong with it
// is told by its line. One that is wrong is kept for the AI that wrote it, so that a word of it can be put right.

import type { By, FilmStore } from './filmStore.ts'
import type { Works } from './works.ts'
import type { Bench } from './bench.ts'
import type { Step } from './commands.ts'
import type { Film, Scene, Segment } from './document.ts'
import type { Looker, Told } from './agentLook.ts'
import type { Around, Trouble } from '../scenes/scenes.ts'
import type { SceneParam, SceneValues } from '../scenes/params.ts'
import { everyone, idOf as idOfWho } from './cast.ts'
import { done, touchedBetween } from './commands.ts'
import { endOf, MOST_CODE, newId } from './document.ts'
import { NotDone } from './notDone.ts'
import { layerOver } from './layers.ts'
import { roomFor } from './room.ts'
import { wrongValue } from '../scenes/params.ts'
import { groundAt, placeFor } from '../scenes/placed.ts'
import { isPlace, isWithin } from '../scenes/places.js'
import { mostOf } from '../scenes/lights.ts'
import { partsOf } from '../scenes/parts.ts'
import { drawsNothing, usesOf } from '../scenes/uses.ts'
import { READY_SCENES, readyScene, sceneGuide, type ReadyScene } from '../scenes/ready.ts'
import { sheetOf } from '../scenes/sheet.ts'
import { cardFor } from '../scenes/card.ts'
import { knownParams, paramsOf, Scenes, troubleOf } from '../scenes/scenes.ts'
import type { Kept } from './keptScenes.ts'
import { cutUnder, joins, onlyOf, worksOn } from './sides.ts'

/** Where a scene stands, as an AI asks for it. */
export interface Place { row?: 'backdrop' | 'front', start?: number, duration?: number, into?: number, fadeIn?: number, fadeOut?: number, layer?: number, opacity?: number, blend?: Segment['blend'], mask?: string, only?: string }
type Values = Record<string, SceneValues[string] | null>
export interface Writing { scene?: string, from?: string, keep?: boolean, name?: string, code?: string, edits?: { old: string, new: string, all?: boolean }[], place?: Place, values?: Values, look?: number[], label?: string }
/** `fresh`: there was no such scene in the film when it was begun. */
interface Draft { opening: string, fresh: boolean, name: string, code: string, place?: Place, values?: Values }

/** Why a scene goes before them all, and never behind; null where it may. */
const inFront = (code: string): string | null => (usesOf(code).length > 0 ? 'It has uses, and there is nothing under the row backdrop for it to work on: f.picture and the others are null there.' : drawsNothing(code) ? 'It draws nothing, and would take the place of the backdrop there.' : null)

/** So many moments of a scene are tried, and so many shown. */
const [TRIED, SHOWN] = [6, 4]
/** Longer (ms) than this for a picture the preview does not keep up with. */
const SMOOTH = 25
/** How wide what is compared is, and how much of it (of 1) may be another by how a graphics card rounds. */
const [COMPARED, ALIKE] = [160, 0.004]

/** How one the user keeps is called here. */
const idOf = ({ id }: Kept) => `k${id.slice(0, 8)}`

export class AgentScenes {
  private readonly drafts = new Map<string, Draft>()

  constructor(private readonly bench: Bench, private readonly looker: Looker) {}

  private draft(from: number, id: string, opening: string): Draft | undefined {
    const draft = this.drafts.get(`${from} ${id}`)
    return draft?.opening === opening ? draft : undefined
  }

  /** Writes a scene anew or changes one, has it drawn, and puts it in the film when nothing is wrong with it. */
  async write({ scene: asked, from, keep, name, code, edits, place, values, look, label }: Writing, { store, read, by }: { store: Works, read: number | undefined, by: By }): Promise<{ data: Record<string, unknown>, image?: { type: string, data: string } }> {
    const { film } = store
    if (film.action) throw new NotDone('cannot_do', 'An action is she alone: scenes are for films.')
    const kept = asked === undefined ? undefined : this.draft(by.id!, asked, store.opening)
    // One the user put in meanwhile may be called the same: it is not what was written here.
    if (kept?.fresh && film.scenes?.[asked!]) {
      this.drafts.delete(`${by.id} ${asked}`)
      const id = this.newScene(film)
      this.drafts.set(`${by.id} ${id}`, kept)
      return this.write({ scene: id, keep, name, code, edits, place, values, look, label }, { store, read, by })
    }
    const had = asked === undefined ? undefined : film.scenes?.[asked]
    if (asked !== undefined && !kept && !had) throw new NotDone('not_found', `There is no scene ${asked}. Read_scene lists them; to write a new one leave scene out.`)
    if (had && !kept && (code !== undefined || edits || name !== undefined)) store.refuseScene(asked!)
    if (code !== undefined && edits) throw new NotDone('bad_value', 'Give code or edits, not both.')
    if (from !== undefined && (asked !== undefined || code !== undefined)) throw new NotDone('bad_value', 'from begins a new scene with one that is there: give no scene and no code with it.')
    const begun = from === undefined ? undefined : await this.from(from)
    const [was, whole] = [begun ?? kept ?? had, begun?.code ?? kept?.code ?? had?.code]
    if (whole === undefined && code === undefined) throw new NotDone('bad_value', 'A new scene needs code. read_scene without anything tells how one is written.')
    const next: Scene = { name: name?.trim() || was?.name || 'Scene', code: edits ? edited(whole!, edits) : code ?? whole! }
    if (next.code.length > MOST_CODE) throw new NotDone('bad_value', `A scene has ${MOST_CODE} letters at most.`)
    const id = asked ?? this.newScene(film)
    const on = film.segments.filter(({ scene }) => scene === id)
    // What of it was given before stays: only a row may be sent after a refusal.
    if (kept?.place || place) place = { ...kept?.place, ...place }
    /** Where it was asked to be put: what is taken where nothing was said is not kept, for the next try may be of another kind. */
    const asPlaced = place
    if (values) values = this.lookedAt(values, film, (place ? place.row : on[0]?.row) ?? (inFront(next.code) === null ? 'backdrop' : 'front'))
    const asWished = values
    const before = begun?.values ?? kept?.values
    if (values || before) values = { ...before, ...values }
    /** One that is there but nowhere on the timeline is only written anew: it is put there to be tried. */
    const unseen = !place && !values && on.length === 0 && film.scenes?.[id] !== undefined
    if (!place && on.length === 0) {
      if (!unseen && inFront(next.code) === null && film.segments.some(({ row }) => row === 'backdrop')) throw new NotDone('bad_value', 'Give place: row, start and duration. There is a backdrop in this film already, and what is there makes room.')
      place = {}
    }
    /** What becomes of `film` for it, and what the segment is called that is put in: while it is tried the user may put in others. */
    const added = (film: Film) => (place ? newId(film) : undefined)
    const stepsIn = (film: Film, tried = false): Step[] => {
      const steps: Step[] = [{ do: 'scene', id, scene: next }]
      if (place && (tried || !unseen)) {
        const { row = inFront(next.code) === null ? 'backdrop' : 'front', start = 0, duration = Math.max(0.1, film.seconds - start), ...more } = place
        const segment = { ...(row === 'front' ? layerOver({ ...film, scenes: { ...film.scenes, [id]: next } }, { row, kind: 'code', scene: id, start, duration, mask: more.mask, only: more.only }) : {}), ...more, id: added(film)!, row, kind: 'code', start, duration, scene: id, locked: true, ...(values ? { values: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)) as Segment['values'] } : {}) }
        steps.push({ do: 'add', segment }, ...roomFor(film, { ...segment, amount: 1, source: 'agent' }, [], true))
      } else if (values) steps.push(...on.map((segment): Step => ({ do: 'change', id: segment.id, set: { values: values as Segment['values'] } })))
      return steps
    }
    const after = done(film, stepsIn(film, true), 'agent')
    const touched = touchedBetween(film, unseen ? done(film, stepsIn(film), 'agent') : after)
    if (read !== undefined) store.refuseStale(read, by, touched)
    // What was set is kept with it only once the scene is known to have it.
    const draft: Draft = { opening: store.opening, fresh: !had, ...next, ...(asPlaced ? { place: asPlaced } : {}), ...(begun?.values ? { values: begun.values } : {}) }
    this.drafts.set(`${by.id} ${id}`, draft)
    if (inFront(next.code) !== null && (place ? place.row === 'backdrop' : on.every(({ row }) => row === 'backdrop'))) throw new NotDone('bad_value', `${inFront(next.code)} What you wrote is kept as scene ${id}: send place with row front for it.`)

    const wrong = (trouble: Trouble, said: readonly string[] = [], at?: number) => new NotDone('scene_wrong', `${had ? 'The film has the scene as it was.' : 'It is not in the film.'} What you wrote is kept as scene ${id}: send edits for it, not all of it again.${trouble.kind === 'slow' ? ' If you find no fault in it the computer may be busy: send it once more as it is.' : ''}`, { scene: id, ...told(trouble, next.code), ...(at === undefined ? {} : { at }), ...(said.length > 0 ? { console: said } : {}) })
    const params = await paramsOf(next).catch(error => { throw wrong(troubleOf(error)) })
    const segment = after.segments.find(each => each.id === (added(film) ?? (inFront(next.code) !== null ? on.find(({ row }) => row === 'front')! : on[0]).id))!
    // Those of an earlier try may be of what is no more in it.
    if (before && values) values = Object.fromEntries(Object.entries(values).filter(([key, value]) => (asWished !== undefined && Object.hasOwn(asWished, key)) || params.some(param => param.key === key && (value === null || wrongValue(param, value, id => film.media[id]?.kind === 'picture', id => everyone(film).some(who => idOfWho(who) === id)) === null))))
    this.refuseValues(params, values ?? {}, after, id)
    if (values) draft.values = values
    const found = await tryOut(this.bench, after, segment)
    if (found.trouble) throw wrong(found.trouble, found.said, found.at)
    refuseCut(by)
    const last = endOf(segment) - 1 / film.frame.fps
    const times = look ?? Array.from({ length: SHOWN }, (_, index) => segment.start + segment.duration * (0.1 + 0.8 * index / (SHOWN - 1)))
    const seen: { image?: { type: string, data: string }, moments: Told[], stopped: Stopped[] } = times.length === 0 ? { moments: [], stopped: [] } : await this.looker.look(this.bench, { times: [...new Set(times.map(time => Math.round(Math.min(look ? film.seconds : last, time) * film.frame.fps) / film.frame.fps))].sort((a, b) => a - b), view: 'whole', size: 1200, instead: after })
    // With her in it something may go wrong that does not without.
    const own = seen.stopped.find(({ segment }) => after.segments.find(({ id }) => id === segment)?.scene === id)
    if (own) throw wrong(own.trouble, [], own.at)
    refuseCut(by)
    if (!store.open) throw new Error('film-changed')
    store.perform(stepsIn(store.film), label?.trim() || next.name, { by, read })
    this.drafts.delete(`${by.id} ${id}`)
    const now = store.film.segments.find(each => each.id === segment.id && each.scene === id) ?? store.film.segments.find(each => each.scene === id)
    // It ran just now: one that was stopped before, as may be on a busy computer, is begun again.
    for (const each of store.film.segments) if (each.scene === id && this.bench.scenes.known(each.id)?.trouble) this.bench.scenes.again(each.id, store.film.scenes![id])
    // It is in the film by now: that it could not be kept too is said beside it.
    const keptAs = keep && (now || unseen) ? await (now ? this.bench.keptScenes.keep(store.film, now) : this.bench.keptScenes.keep(after, segment)).then(idOf, error => { console.error(error) }) : undefined
    return {
      data: {
        rev: `${store.opening}.${store.rev}`, scene: id, segments: store.film.segments.filter(({ scene }) => scene === id).map(({ id, row, start, duration, layer, opacity, blend, mask, only, values }) => ({ id, row, start, duration, ...(layer ? { layer } : {}), ...(opacity === undefined ? {} : { opacity }), ...(blend ? { blend } : {}), ...(mask ? { mask } : {}), ...(only ? { only } : {}), ...(values ? { values } : {}) })),
        ...(keep ? { kept: keptAs ?? 'It could not be kept; it is in the film.' } : {}),
        ...(params.length > 0 ? { params: params.map(plainParam) } : {}), ms_a_picture: Math.round(found.took * 10) / 10,
        ...(found.said.length > 0 ? { console: found.said } : {}), ...(seen.moments.length > 0 ? { moments: seen.moments.map(({ at }) => at) } : {}), ...(found.notes.length + found.facts.length > 0 ? { notes: [...found.facts, ...found.notes] } : {}),
      },
      ...(seen.image ? { image: seen.image } : {}),
    }
  }

  /** The one that is ready, or that the user keeps, called `id`. */
  private async from(id: string): Promise<Scene & { values?: Values }> {
    if (READY_SCENES.some(ready => ready.id === id)) return readyScene(id as ReadyScene)
    const kept = (await this.bench.keptScenes.read()).find(kept => idOf(kept) === id)
    if (!kept) throw new NotDone('not_found', `There is no example and nothing the user keeps called ${id}. read_scene without anything lists them.`)
    return kept.scene
  }

  private newScene(film: Film): string {
    let number = 1
    while (film.scenes?.[`x${number}`] || film.plan?.scenes?.[`x${number}`] || [...this.drafts.keys()].some(key => key.endsWith(` x${number}`))) number += 1
    return `x${number}`
  }

  /** `values`, places in them said by where they are seen in the frame (`seen_at`: when) made what they are of the picture. */
  lookedAt(values: Values, film: Film, row: Segment['row']): Values {
    const run = this.bench.state.her?.run ?? null
    const seen = (value: unknown, name: string): unknown => {
      if (Array.isArray(value)) return value.map(key => (typeof key === 'object' && key !== null && 'value' in key ? { ...key, value: seen(key.value, name) } : key))
      if (typeof value !== 'object' || value === null || !('seen_at' in value)) return value
      const { seen_at: time, ...at } = value as Record<string, unknown>
      if (typeof time !== 'number' || !(time >= 0 && time <= film.seconds)) throw new NotDone('bad_value', `${name}: seen_at is the time in the film, in seconds, of the frame its place was read of.`)
      if (!isPlace(at) || at.with !== undefined || !isWithin(at, 0.1)) throw new NotDone('bad_value', `${name}: with seen_at it is { x, y } or { x, y, width, height } in shares of the frame, 0 to 1 from its left and top, never pixels or per cent; and it goes with nobody.`)
      const { width, height } = film.frame
      return placeFor({ x: at.x * width, y: at.y * height, ...(at.width === undefined ? {} : { width: at.width * width, height: at.height! * height }) }, groundAt(film, { row }, time, run, true))
    }
    return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, seen(value, name) as Values[string]]))
  }

  private refuseValues(params: readonly SceneParam[], values: Values, film: Film, scene: string): void {
    for (const [key, value] of Object.entries(values)) {
      const param = params.find(param => param.key === key)
      if (!param) throw new NotDone('bad_value', `Scene ${scene} has no param ${key}; it has ${params.map(({ key }) => key).join(', ') || 'none'}. Nothing was done.`)
      const wrong = value === null ? null : wrongValue(param, value, id => film.media[id]?.kind === 'picture', id => everyone(film).some(who => idOfWho(who) === id))
      if (wrong) throw new NotDone('bad_value', `${wrong}. Nothing was done.`)
    }
  }

  /** `set`: what is to be set of each of these segments of `film`, seen by what their scenes say can be. */
  async refuseWrong(film: Film, set: ReadonlyMap<string, Values>): Promise<void> {
    for (const [id, values] of set) {
      const segment = film.segments.find(segment => segment.id === id)
      const scene = segment?.scene === undefined ? undefined : film.scenes?.[segment.scene]
      const params = scene && await paramsOf(scene).catch(() => null)
      if (params) this.refuseValues(params, values, film, segment!.scene!)
    }
  }

  /** How scenes are written and which there are; or one of them, whole; or one that is ready. */
  async read({ scene: id, example, kept }: { scene?: string, example?: ReadyScene, kept?: string }, store: Pick<FilmStore, 'film' | 'opening'> | null, from: number): Promise<Record<string, unknown>> {
    if (kept !== undefined) {
      const { name, code, values } = await this.from(kept)
      return { kept, source_name: name, code, ...(values ? { values } : {}), how: 'write_scene with from puts it in; edits with it change it as it goes in.' }
    }
    if (example !== undefined) return { example, code: (await readyScene(example)).code, how: 'To put it in, give write_scene this id as from, with edits for what is to be otherwise.' }
    const film = store?.film
    if (id === undefined) return { guide: await sceneGuide(), examples: READY_SCENES, ...await this.bench.keptScenes.read().then(all => (all.length > 0 ? { kept: all.map(kept => ({ id: idOf(kept), source_name: kept.scene.name, group: kept.scene.group })) } : {}), () => ({})), ...(film ? { scenes: this.list(film), lines: linesOf(film) } : {}), how: 'Then write_scene. For how one is done read an example by its id.' }
    const draft = store ? this.draft(from, id, store.opening) : undefined
    const scene = draft ?? film?.scenes?.[id]
    if (!scene) throw new NotDone('not_found', `There is no scene ${id}. There is ${Object.keys(film?.scenes ?? {}).join(', ') || 'none'}.`)
    const read = await paramsOf(scene).then(params => ({ params: params.map(plainParam) }), error => ({ stopped: told(troubleOf(error), scene.code) }))
    return { scene: id, source_name: scene.name, ...(draft ? { not_in_the_film: 'This is what you wrote last, which was not taken. Without edits for it the film keeps what it has.' } : {}), ...read, on: this.on(film!, id), code: scene.code }
  }

  private on(film: Film, id: string): object[] {
    return film.segments.filter(({ scene }) => scene === id).map(({ id, row, start, duration, into, values }) => {
      const trouble = this.bench.scenes.known(id)?.trouble
      return { id, row, start, duration, ...(into ? { into } : {}), ...(values ? { values } : {}), ...(trouble ? { stopped: told(trouble, film.scenes![film.segments.find(segment => segment.id === id)!.scene!].code) } : {}) }
    })
  }

  /** The scenes of `film`, without their code. */
  list(film: Film): object[] {
    return Object.entries(film.scenes ?? {}).map(([id, scene]) => {
      const params = knownParams(scene)
      return { id, source_name: scene.name, letters: scene.code.length, ...(params ? { params: params.map(plainParam) } : {}), on: this.on(film, id) }
    })
  }

  /** What is wrong with the scenes of `film` between two times, and when one shows what is said itself. */
  async check(film: Film, from: number, to: number, signal?: AbortSignal): Promise<{ found: Seen[], says: { from: number, to: number }[] }> {
    const [found, says]: [Seen[], { from: number, to: number }[]] = [[], []]
    for (const segment of film.segments.filter(({ kind, start }) => kind === 'code' && start < to).filter(segment => endOf(segment) > from)) {
      if (signal?.aborted) throw new Error('stopped')
      const { trouble, notes, at, own } = await tryOut(this.bench, film, segment)
      const about = { from: segment.start, to: endOf(segment), segments: [segment.id] }
      if (own) says.push(about)
      if (trouble) found.push({ what: 'scene_stopped', ...about, ...(at === undefined ? {} : { at }), ...told(trouble, film.scenes![segment.scene!].code), how: 'It is not seen, and the film cannot be exported with it. Put it right with write_scene.' })
      for (const how of notes) found.push({ what: 'scene', ...about, how })
    }
    return { found, says }
  }
}

/** Something that was measured, and when. */
export interface Seen { what: string, from: number, to: number, who?: string, how?: string }
export interface Stopped { segment: string, at: number, trouble: Trouble }

/** What is said when, in the film's time, each letter by when it begins: as scenes are told it (f.lines). */
const linesOf = (film: Film): object[] => sheetOf(film, { start: 0, duration: 0.1 }, new Map()).lines.map(({ text, under, start, end, letters }) => ({ text, ...(under ? { under } : {}), start, end, letters_at: letters.map(({ start }) => Math.round(start * 100) / 100) }))

const refuseCut = (by: By) => { if (by.signal?.aborted) throw new Error('cut') }

/** `code` with each of `edits` done, one after another; each must be told from all else in it. */
export function edited(code: string, edits: NonNullable<Writing['edits']>): string {
  return edits.reduce((now, { old, new: next, all }, index) => {
    const many = old === '' ? 0 : now.split(old).length - 1
    if (many === 0) throw new NotDone('bad_value', `edits[${index}]: old is not in the scene as it is now, letter by letter. read_scene gives it. Nothing was done.`)
    if (many > 1 && !all) throw new NotDone('bad_value', `edits[${index}]: old is in the scene ${many} times. Give more of what is around it, or all: true. Nothing was done.`)
    return now.split(old).join(next)
  }, code)
}

const KINDS: Record<Trouble['kind'], string> = {
  wrong: '', slow: 'It did not come to an end and was stopped: a loop without end, or far too much to work out for one picture.',
  held: 'It was being drawn when the studio’s window broke down, and is not begun again by itself. Write it otherwise: less memory, smaller canvases, less in a shader.', room: 'The place scenes run in could not be opened. Try once more, then tell the user.',
}
/** What went wrong, with the lines of the scene around it. */
export function told({ kind, message, line, column }: Trouble, code: string): Record<string, unknown> {
  const lines = code.split('\n')
  const near = line === undefined || line < 1 || line > lines.length ? undefined : lines.slice(Math.max(0, line - 3), line + 2).map((text, index) => `${Math.max(1, line - 2) + index}${Math.max(1, line - 2) + index === line ? ' >' : '  '} ${text.slice(0, 200)}`).join('\n')
  return { error: kind === 'wrong' ? message : `${KINDS[kind]} (${message})`, ...(line === undefined ? {} : { line, ...(column ? { column } : {}) }), ...(near ? { source: near } : {}) }
}

const plainParam = ({ name, ...param }: SceneParam) => ({ ...param, ...(typeof name === 'string' && name !== param.key ? { name } : {}) })

/** Draws `segment` at some moments all over it, and one of them again in another room: whatever goes wrong, and whether a moment is always the same. */
async function tryOut(bench: Bench, film: Film, segment: Segment): Promise<{ trouble: Trouble | null, at?: number, said: readonly string[], took: number, /** It shows what is said itself. */ own?: boolean, /** What is wrong with it, or may be. */ notes: string[], /** How it is, and nothing to do about it. */ facts: string[] }> {
  const alone: Film = { ...film, segments: film.segments.filter(({ kind, id }) => kind !== 'code' || id === segment.id) }
  // Those the page shows say where everyone is: nothing of them is drawn for it.
  const around: Around = { run: film.figure ? bench.state.her?.run ?? null : null, high: film.frame.height, card: true }
  const uses = worksOn(film, segment)
  const facts: string[] = []
  const notes = segment.row === 'backdrop' && inFront(film.scenes![segment.scene!].code) !== null ? [`It is on the row backdrop. ${inFront(film.scenes![segment.scene!].code)} Put it on the row front.`] : []
  const times = Array.from({ length: TRIED }, (_, index) => segment.start + (segment.duration - 1 / film.frame.fps) * index / (TRIED - 1)).filter(time => time >= 0)
  const small = new OffscreenCanvas(COMPARED, Math.max(1, Math.round(COMPARED * film.frame.height / film.frame.width))).getContext('2d', { willReadFrequently: true })!
  const seen = (scenes: Scenes) => {
    small.clearRect(0, 0, small.canvas.width, small.canvas.height)
    scenes.still(segment)?.draw(small, 0, 0, small.canvas.width, small.canvas.height)
    return small.getImageData(0, 0, small.canvas.width, small.canvas.height).data
  }
  const [one, other] = [new Scenes(bench, { needed: true }), new Scenes(bench, { needed: true })]
  try {
    const took: number[] = []
    let [plain, before] = [true, new Uint8ClampedArray()]
    // One that works on the picture is seen by what it makes of it.
    if (uses.length > 0) {
      const given = cardFor(uses, small.canvas.width, small.canvas.height)
      small.drawImage(given.picture!, 0, 0)
      for (const picture of Object.values(given)) picture?.close()
    }
    const card = small.getImageData(0, 0, small.canvas.width, small.canvas.height).data
    let idle = uses.length > 0
    for (const time of times) {
      await one.ready(alone, time, around)
      const known = one.known(segment.id)
      if (known?.trouble) return { trouble: known.trouble, at: Math.round(time * 1000) / 1000, said: known.said, took: 0, notes, facts }
      took.push(known?.took ?? 0)
      before = seen(one)
      plain &&= before.every((value, index) => value === before[index % 4])
      idle &&= before.every((value, index) => Math.abs(value - card[index]) < 24)
    }
    const way = one.wayOf(segment.id)
    if (way) {
      const share = (value: number) => `${Math.round(value * 1000) / 10}%`
      const far = Math.max(way.aside, way.down)
      const much = far > 0.03 || way.nearest > 1.15
      ;(much ? notes : facts).push(way.aside + way.down === 0 && way.nearest === 1 && way.farthest === 1 ? 'Its camera stays where the shots have it.' : `Its camera goes up to ${share(way.aside)} of what is seen aside, ${share(way.down)} up or down, and is ${Math.round(way.farthest * 1000) / 1000} to ${Math.round(way.nearest * 1000) / 1000} times as near.${much ? ' That is a lot for all of a film.' : ''}`)
    }
    const lit = one.lightOf(segment.id)
    if (lit) {
      const all = Object.entries(mostOf(lit))
      if (all.every(([, value]) => value < 0.01)) facts.push('As it is set its light is 0 all along: the figures are lit by what is under it.')
      else facts.push(`It lights the figures: at most ${all.map(([name, value]) => `${name} ${value}`).join(', ')}.${film.segments.some(each => each.part === 'light' && each.kind !== 'wind' && each.start < endOf(segment) && endOf(each) > segment.start) ? ' Where a light of the user’s is on one, that is seen in its place.' : ''}`)
    }
    if (plain && !drawsNothing(film.scenes![segment.scene!].code)) notes.push(`At ${times.map(time => Math.round(time * 100) / 100).join(', ')} s it is one plain colour, or nothing. Was anything drawn? What shows only what is said, or only comes at times, may be right: look where it does.`)
    if (segment.only !== undefined && joins(film, segment)) notes.push('It goes over a cut, and that is of the whole picture: only changes nothing.')
    const unread = one.known(segment.id)?.unread ?? []
    if (unread.length > 0) notes.push(`${unread.join(', ')} changes as it goes on, and the scene read it at no moment that was tried but in setup: there it is as at the beginning. Read it in draw or step, or set one value.`)
    const lacking = uses.includes('parts') ? partsOf(film.scenes![segment.scene!].code).filter(part => !bench.has(part, onlyOf(film, segment))) : []
    if (lacking.length > 0) notes.push(`No figure it is for has ${lacking.join(', ')}: that colour of parts is nowhere. get_figure tells what there is of each, in roles.`)
    if (idle) notes.push('At every moment that was tried it leaves the picture as it was: does it do anything?')
    if (uses.some(use => use === 'before' || use === 'after') && cutUnder(film, segment) === null) notes.push('Nothing changes under it: before and after are the same picture. Put it over where a shot or a backdrop begins, that about its middle.')
    const cut = uses.some(use => use === 'before' || use === 'after') ? cutUnder(film, segment) : null
    const shot = cut === null ? undefined : film.segments.find(({ row, start, fadeIn = 0 }) => row === 'camera' && Math.abs(start - cut) < 0.002 && fadeIn > 0.1)
    if (shot) notes.push(`The shot ${shot.id} that begins under it passes over by itself (fadeIn ${shot.fadeIn}): both sides look almost alike. Set its fadeIn to 0.`)
    await other.ready(alone, times.at(-1)!, around)
    const again = seen(other)
    const apart = again.reduce((many, value, index) => many + (Math.abs(value - before[index]) > 12 ? 1 : 0), 0) / again.length
    const same = (a?: Float32Array, b?: Float32Array) => a?.length === b?.length && (a?.every((value, index) => value === b![index]) ?? true)
    if (apart > ALIKE || !same(way?.told, other.wayOf(segment.id)?.told) || !same(lit?.told, other.lightOf(segment.id)?.told) || other.known(segment.id)?.trouble) notes.push('The same moment is another picture when it is come to another way: draw changes something that stays (a variable of the module, or state). So the export will not be what the preview shows. Work it out from time, or move it on in step.')
    const usual = took.slice(1).sort((a, b) => a - b)[(took.length - 1) >> 1] ?? took[0]
    if (usual > SMOOTH) notes.push(`A picture took ${Math.round(usual)} ms at the film’s size just now, whatever else the computer had to do in it. If it stays so, the preview does not keep up, and the export takes up to ${Math.ceil(usual * segment.duration * film.frame.fps / 1000)} s longer.`)
    return { trouble: null, said: one.known(segment.id)?.said ?? [], took: usual, own: one.known(segment.id)?.says ?? false, notes, facts }
  } finally {
    one.dispose()
    other.dispose()
  }
}
