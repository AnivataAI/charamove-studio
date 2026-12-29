// The scenes of a film as they are drawn: each that is seen has a room of its own (room.ts), is told of the moment
// that is wanted and gives its picture. One that goes wrong or takes too long is stopped, and said so; it is begun again
// once it is changed or the user asks for it.

import type { Film, Scene, Segment } from '../animate/document.ts'
import type { Sounds } from '../animate/sounds.ts'
import type { Shown } from '../animate/compose.ts'
import type { Backdrops } from '../animate/backdrops.ts'
import type { Context, Still } from '../animate/backdrops.ts'
import type { Levels } from './levels.ts'
import type { SceneParam } from './params.ts'
import type { Moment, Pictures, Placed } from './room.ts'
import type { Lit } from './lights.ts'
import type { Way } from './steer.ts'
import { comingOf, shotsOf, shotViewAt, viewAt } from '../animate/camera.ts'
import { around, type View } from '../animate/lens.ts'
import { givenTo, isSeen } from '../animate/compose.ts'
import { endOf, isArranged, isTune } from '../animate/document.ts'
import { alsoAt, cutOf, drawnOn, frontAt, onlyOf, seenAt, sidesFor, worksOn, type Of } from '../animate/sides.ts'
import { cardFor } from './card.ts'
import { codeOf, hashOf } from './code.ts'
import { figuresAt } from './figures.ts'
import { behindIn, shotOf } from './placed.ts'
import { withIn } from './whom.ts'
import { levelsOf } from './levels.ts'
import { Room, SceneSlow, SceneWrong } from './room.ts'
import { roomsOf, sheetOf, zeroOf } from './sheet.ts'
import { lights } from './lights.ts'
import { apart, nearestBy, steer, steered } from './steer.ts'
import { drawsNothing } from './uses.ts'

export interface Trouble {
  /** `wrong`: there is a mistake in it; `slow`: it did not come to an end; `held`: it was on when the studio's window broke down; `room`: it could not be begun. */
  kind: 'wrong' | 'slow' | 'held' | 'room'
  message: string
  line?: number
  column?: number
}
/** What is known of a scene once it ran. */
export interface Known { params: readonly SceneParam[], /** The last of what it wrote to its console. */ said: readonly string[], /** How long (ms) its last picture took. */ took: number, /** It shows what is said itself. */ says: boolean, /** What is set to change of it and was read at no moment so far but in getting ready. */ unread: readonly string[], trouble: Trouble | null }

/** How the film is looked at: who is drawn in it, how high (px) the whole picture is, and whether it plays. */
export interface Around {
  run: Shown | null
  high: number
  playing?: boolean
  /** Another whenever the picture may be, though film and time are as they were: what works on it does so again. */
  look?: string
  /** What stands behind them, for what works on the whole picture. */
  stills?: Pick<Backdrops, 'still' | 'says'> & Partial<Pick<Backdrops, 'mask'>>
  /** What works on the picture is only tried: on one that is always the same; `soft`: on one to look at. */
  card?: boolean | 'soft'
}

export interface Kept {
  sounds: Sounds
  pictures: ReadonlyMap<string, ImageBitmap>
  /** Has the film's picture `id` read, if there is one. */
  want?: (id: string) => Promise<unknown>
}

/** So long (ms) the first picture may take, for which it gets ready; and each after it: while it is looked at, and where each must be there. */
const FIRST_WITHIN = 10000
const NEXT_WITHIN = { looked: 3000, needed: 10000 }
/** Where a film is to be had whole, one that took too long is begun again for so long (ms) since it was first asked for, so long after it was stopped: the computer may only have been busy.
 * One without end is given up well before the export is held to stand still (exportFilm.ts). */
const AGAIN_WITHIN = 12000
const AGAIN_AFTER = 1000
/** Drawn larger than the film is where a shot is near, up to so much, and up to so many pixels along its longer side. */
const NEARER = 2
const LONGEST = 3840
/** So long (s) before it is seen a scene is begun while the film plays. */
const SOON = 1.5

/** So far (s) ahead it is asked for at most while the film plays. */
const AHEAD = 0.1

/** What was on when the window broke down, by its code: not begun by itself again. */
const held = new Set<string>()
const MARK = 'scenes-on'
const on = new Map<string, number>()
const mark = () => { try { localStorage.setItem(MARK, JSON.stringify([...new Set([...held, ...on.keys()])])) } catch { /* It is only not known then. */ } }
/** The window broke down and was opened again: what was drawn then is not drawn by itself. */
export function cameBack(): void {
  try { for (const hash of JSON.parse(localStorage.getItem(MARK) ?? '[]')) held.add(String(hash)) } catch { /* There was none. */ }
}
const begins = (hash: string) => { on.set(hash, (on.get(hash) ?? 0) + 1); mark() }
const ends = (hash: string) => { const left = (on.get(hash) ?? 1) - 1; if (left > 0) on.set(hash, left); else on.delete(hash); mark() }

/** How many times larger than the frame `segment` is drawn: as the nearest shot over it needs. */
function nearnessOf(film: Film, segment: Segment, run: Shown | null): number {
  if (segment.row !== 'backdrop' || !run) return 1
  const times = shotsOf(film).filter(shot => shot.start < endOf(segment) && endOf(shot) > segment.start).flatMap(shot => [shot.start, shot.start + comingOf(shot), endOf(shot) - 0.001])
  // By quarters: a shot moved a little does not have it all drawn anew.
  return Math.min(NEARER, Math.ceil(Math.max(1, ...times.map(time => film.frame.width / behindIn(shotViewAt(film, time, run)).width)) * nearestBy(film, segment.start, endOf(segment)) * 4) / 4)
}

/** What the one that draws `segment` goes by; for a side of a cut there is one more. */
const keyFor = ({ id }: Segment, of?: Of) => (of ? `${id} ${of.over.id} ${of.side}` : id)

let films = 0
const numbers = new WeakMap<Film, number>()
/** A number of its own for each film as it is. */
function numberOf(film: Film): number {
  let number = numbers.get(film)
  if (number === undefined) numbers.set(film, number = ++films)
  return number
}

/** Whether everyone stands alike in both: they are the same but for what is drawn by code. */
function standAlike(one: Film, other: Film): boolean {
  if (one === other) return true
  const [these, those] = [one, other].map(({ segments }) => segments.filter(({ kind }) => kind !== 'code'))
  const keys = new Set([...Object.keys(one), ...Object.keys(other)] as (keyof Film)[])
  for (const key of ['scenes', 'segments', 'version'] as const) keys.delete(key)
  return [...keys].every(key => one[key] === other[key]) && these.length === those.length && these.every((segment, index) => segment === those[index])
}

/** What of the film a scene is told but for its moment, as one text: it is told again once that is another. */
const about = new WeakMap<Film, { said: string, near: Map<string, number>, steered: number }>()
function aboutOf(film: Film) {
  let had = about.get(film)
  if (!had) {
    const heard = film.segments.filter(({ row, kind }) => isTune({ row, kind }) || row === 'caption' || row === 'mouth').map(({ kind, row, start, duration, into, gain, keys, media, who, text, under, strong, look }) => [row, kind, start, duration, into, gain, keys, media, who, text, under, strong, row === 'caption' && isArranged(film, { look })])
    about.set(film, had = { said: hashOf(JSON.stringify([film.seconds, film.frame.width, film.frame.height, film.seed, heard, film.letters ?? null, film.words?.readings, film.others?.map(({ words }) => words?.readings), Object.entries(film.media).map(([id, { hash, beats }]) => [id, hash, beats])])), near: new Map(), steered: steered() })
  }
  return had
}

/** Where there is room beside them, for a scene that asks: others are not begun again as they are moved. */
const roomsFor = (film: Film, scene: Scene) => (scene.code.includes('rooms') ? JSON.stringify(roomsOf(film)) : '')

/** `nearnessOf`, worked out once. */
function nearerOf(film: Film, segment: Segment, run: Shown | null): number {
  const about = aboutOf(film)
  const { near } = about
  if (about.steered !== steered()) {
    near.clear()
    about.steered = steered()
  }
  const key = `${segment.id} ${run !== null}`
  let nearer = near.get(key)
  if (nearer === undefined) near.set(key, nearer = nearnessOf(film, segment, run))
  return nearer
}

/** `work`: of what works on the picture, which picture it is, and how to have it, null once another moment is looked at; `warm`: it only gets ready. */
interface Wanted { film: Film, segment: Segment, scene: Scene, time: number, around: Around, work?: { look: string, give: (across: number, down: number) => Pictures | null | undefined }, warm?: boolean }

/** One scene where it stands on the timeline. */
class Running {
  shown: { picture: ImageBitmap, time: number, key: string, seen: string, look?: string } | null = null
  known: Known = { params: [], said: [], took: 0, says: false, unread: [], trouble: null }
  /** A picture it draws with cannot be read. */
  lost = false
  private room: Room | null = null
  private code: string | null = null
  private hash = ''
  private tuned = ''
  private failed: { code: string, key: string } | null = null
  /** How large it was drawn last, and which pictures it was given. */
  private sized = ''
  private given = new Map<string, ImageBitmap>()
  /** Where it takes the camera, set as it is. */
  way: Way | null = null
  /** How it lights the figures, so set. */
  lit: Lit | null = null
  private first = true
  /** What it got ready for. */
  private warmed = ''
  private wanted: Wanted | null = null
  private going = false
  private gone = false
  private waiting: (() => void)[] = []
  /** Since when a picture of it is asked for in vain. */
  private since: number | null = null

  constructor(private readonly kept: Kept, private readonly within: number, private readonly tell: () => void, /** Where one that took too long is begun again: the codes of those given up for it, which are not. */ private readonly spent?: Set<string>) {}

  /** Whether the picture of that moment is there; if not, it is being got, before any other. */
  at(wanted: Wanted): boolean {
    // While it plays, that of a little later: by when it is there it is wanted so.
    if (wanted.around.playing && !wanted.work && !wanted.warm) wanted = { ...wanted, time: Math.min(endOf(wanted.segment) - 0.001, wanted.time + Math.min(AHEAD, (this.known.took + 8) / 1000)) }
    this.wanted = wanted
    // Another film may have the same of it, and says so of a segment of its own.
    if ((this.way || this.lit) && this.code === wanted.scene.code && this.tuned === this.tuningOf(wanted)) this.say(wanted)
    if (this.stopped(wanted)) return true
    if (this.isShown(wanted)) return true
    void this.go()
    return false
  }

  more(): Promise<void> {
    return new Promise(resolve => { this.waiting.push(resolve) })
  }

  again(): void {
    this.failed = null
    this.put({ trouble: null })
  }

  private stopped({ scene, ...wanted }: Wanted): boolean {
    if (!this.failed) return false
    // What never ends does not for being set otherwise; a mistake may be of how it is set.
    if (this.failed.code === scene.code && (this.known.trouble?.kind !== 'wrong' || this.failed.key === this.keyOf({ scene, ...wanted }))) return true
    this.failed = null
    return false
  }

  /** What its picture goes by but for the time. */
  private keyOf({ film, segment, scene, around }: Wanted): string {
    const { start, duration, into, values, row } = segment
    return JSON.stringify([around.run !== null, around.high, nearerOf(film, segment, around.run), start, duration, into, values, row, codeOf(scene)]) + this.sound(film) + aboutOf(film).said + roomsFor(film, scene)
  }

  /** Of that all but how large it is. */
  private tuningOf({ film, segment, scene }: Omit<Wanted, 'time' | 'around'>): string {
    return JSON.stringify([segment.start, segment.duration, segment.into, segment.values]) + this.sound(film) + aboutOf(film).said + roomsFor(film, scene)
  }

  /** Whether that is the picture of `wanted`. */
  private isShown(wanted: Wanted): boolean {
    if (wanted.warm) return this.warmed === this.keyOf(wanted)
    return this.shown?.time === wanted.time && this.shown.look === wanted.work?.look && this.shown.key === this.keyOf(wanted) && this.shown.seen === this.seenOf(wanted)
  }

  /** Where everyone is in it, and what the shot shows: they may be moved while the time stays. */
  private seenOf({ film, segment, time, around }: Wanted): string {
    const { figures, view, shot, faces } = this.momentOf(film, segment, time, around, 1, 1)
    return JSON.stringify([figures, view, shot, faces])
  }

  /** Which of the sounds and pictures there are: they come one after another. */
  private sound(film: Film): string {
    return Object.keys(film.media).filter(id => this.kept.sounds.has(id) || this.kept.pictures.has(id)).join()
  }

  private async go(): Promise<void> {
    if (this.going) return
    this.going = true
    try {
      while (this.wanted && !this.gone) {
        const wanted = this.wanted
        const key = this.keyOf(wanted)
        if (this.stopped(wanted) || this.isShown(wanted)) break
        const since = this.since ??= performance.now()
        try {
          await this.get(wanted, key)
          this.since = null
        } catch (error) {
          if (this.gone) return
          if (this.spent && tookLong(error)) {
            if (performance.now() - since < AGAIN_WITHIN && !this.spent.has(wanted.scene.code)) {
              this.leave()
              await new Promise(resolve => { setTimeout(resolve, AGAIN_AFTER) })
              continue
            }
            this.spent.add(wanted.scene.code)
          }
          this.since = null
          this.fail(error, wanted, key)
        }
        for (const wake of this.waiting.splice(0)) wake()
      }
    } finally {
      this.going = false
      for (const wake of this.waiting.splice(0)) wake()
    }
  }

  /** Reads it, and tells it how it is set; gives whether that was needed. */
  async tune(wanted: Omit<Wanted, 'time' | 'around'>): Promise<boolean> {
    const { film, segment, scene } = wanted
    if (this.code !== scene.code || !this.room) {
      this.leave()
      const hash = codeOf(scene)
      if (held.has(hash)) throw new Held()
      ;[this.hash, this.code, this.room, this.tuned, this.given, this.way, this.lit] = [hash, scene.code, new Room(), '', new Map(), null, null]
      begins(hash)
      const params = await this.room.load(scene.code)
      if (this.gone) return false
      declares.set(hash, Promise.resolve(params))
      declared.set(hash, params)
      this.put({ params, says: this.room.says, trouble: null })
    }
    const { room } = this
    const tuning = this.tuningOf(wanted)
    if (tuning === this.tuned) return false
    // Until all of it is done it is set as nothing.
    this.tuned = ''
    await room.tune(await this.placed(film, segment))
    if (this.gone) return false
    if (room.steers) {
      const way = await room.way(segment.duration)
      if (this.gone) return false
      this.way = way
    }
    if (room.lights) {
      const lit = await room.lit(segment.duration)
      if (this.gone) return false
      this.lit = lit
    }
    this.say(wanted)
    this.tuned = tuning
    return true
  }

  private say({ segment, scene }: Pick<Wanted, 'segment' | 'scene'>): void {
    if (this.way) steer(segment, scene, this.way)
    if (this.lit) lights.put(segment, scene, this.lit)
  }

  private async get(wanted: Wanted, key: string): Promise<void> {
    const { film, segment, time, around } = wanted
    if (await this.tune(wanted)) this.first = true
    if (this.gone) return
    const room = this.room!
    // Of what draws nothing there is nothing to have large; what works on the picture gives all of it back.
    const [across, down] = room.draws || worksOn(film, segment).length > 0 ? this.sizeOf(film, segment, around) : [1, 1]
    // It gets ready anew for another size, too.
    if (this.sized !== `${across} ${down}`) [this.sized, this.first] = [`${across} ${down}`, true]
    const seen = this.seenOf(wanted)
    const pictures = wanted.work ? wanted.work.give(across, down) : wanted.warm ? cardFor(worksOn(film, segment), 16, 9) : undefined
    if (pictures === null) {
      // They stand as at another moment by now: it is asked for again when that is there.
      if (this.wanted === wanted) this.wanted = null
      return
    }
    const { took, picture, unread } = await room.draw(this.momentOf(film, segment, time, around, across, down), this.first ? FIRST_WITHIN : this.within, pictures)
    if (this.gone) return picture.close()
    this.first = false
    if (wanted.warm) {
      this.warmed = key
      return picture.close()
    }
    this.shown?.picture.close()
    this.shown = { picture, time, key, seen, look: wanted.work?.look }
    const other = unread.join() !== this.known.unread.join()
    this.known = { ...this.known, took, unread, said: room.said }
    // It is said beside what is set of it.
    if (this.known.trouble || other) this.put({ trouble: null })
  }

  private sizeOf(film: Film, segment: Segment, { high, run }: Around): [number, number] {
    const { width, height } = film.frame
    const scale = Math.min(high / height * nearerOf(film, segment, run), Math.max(LONGEST / Math.max(width, height), high / height))
    return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
  }

  private async placed(film: Film, segment: Segment): Promise<Placed> {
    const levels = new Map<string, Levels>()
    for (const { row, kind, media } of film.segments) {
      const sound = isTune({ row, kind }) ? this.kept.sounds.get(media!) : undefined
      if (sound && !levels.has(media!)) levels.set(media!, await levelsOf(sound))
    }
    const named = this.known.params.flatMap(param => (param.kind === 'image' ? [segment.values?.[param.key] ?? param.value] : [])).filter(id => typeof id === 'string' && film.media[id]?.kind === 'picture') as string[]
    const images: (readonly [string, ImageBitmap])[] = []
    this.lost = false
    for (const id of new Set(named)) {
      if (!this.kept.pictures.has(id)) await this.kept.want?.(id)
      const picture = this.kept.pictures.get(id)
      if (!picture) this.lost = true
      else if (this.given.get(id) !== picture) {
        images.push([id, await createImageBitmap(picture)])
        this.given.set(id, picture)
      }
    }
    const { width, height } = film.frame
    return { width, height, seed: film.seed, duration: segment.duration, into: segment.into ?? 0, offset: zeroOf(segment), sheet: sheetOf(film, segment, levels), values: segment.values ?? {}, images }
  }

  private momentOf(film: Film, segment: Segment, time: number, { run }: Around, across: number, down: number): Moment {
    const view = viewAt(film, time, run)
    // Where the picture leans, all of what is seen of it at its corners too.
    const seen = behindIn(view)
    const { x, y, width, height } = around(seen)
    const whole = { x: 0, y: 0, width: film.frame.width, height: film.frame.height }
    const before = segment.row !== 'backdrop'
    const only = onlyOf(film, segment)
    const all = run ? figuresAt(film, run, time, view, before) : []
    const followed = withIn(segment.values)
    // Whom a place goes with may be another than the one it is for.
    const faces = followed.size > 0 ? { faces: Object.fromEntries(all.filter(({ id }) => followed.has(id)).map(({ id, face }) => [id, face])) } : {}
    return { time: Math.max(0, time - zeroOf(segment)), ...(worksOn(film, segment).length > 0 ? { cut: cutOf(film, segment) - zeroOf(segment) } : {}), across, down, view: before ? { ...whole, zoom: 1 } : { x, y, width, height, zoom: film.frame.width / seen.width }, ...(before ? { shot: shotOf(view, film.frame) } : {}), ...faces, figures: only === undefined ? all : all.filter(({ id }) => id === only) }
  }

  private fail(error: unknown, wanted: Wanted, key: string): void {
    this.failed = { code: wanted.scene.code, key }
    const trouble = troubleOf(error)
    if (trouble.kind !== 'wrong') this.leave()
    this.shown?.picture.close()
    this.shown = null
    this.put({ trouble, said: this.room?.said ?? this.known.said })
  }

  private put(change: Partial<Known>): void {
    this.known = { ...this.known, ...change }
    this.tell()
  }

  private leave(): void {
    if (this.room) ends(this.hash)
    this.room?.close()
    this.room = null
  }

  dispose(): void {
    this.gone = true
    this.leave()
    this.shown?.picture.close()
    this.shown = null
    for (const wake of this.waiting.splice(0)) wake()
  }
}

class Held extends Error {}
/** Whether it only took too long: one the card was reset for is not begun again by itself. */
const tookLong = (error: unknown) => (error instanceof SceneSlow && !error.reset) || (error instanceof SceneWrong && error.late)

/** What `error` says of the scene it was thrown for. */
export const troubleOf = (error: unknown): Trouble => (error instanceof SceneWrong ? { kind: 'wrong', message: error.message, ...(error.line === undefined ? {} : { line: error.line, column: error.column }) }
  : error instanceof SceneSlow ? { kind: 'slow', message: error.message } : error instanceof Held ? { kind: 'held', message: 'it was on when the window broke down' }
    : { kind: 'room', message: error instanceof Error ? error.message : String(error) })

/** A film that is to be had whole has a scene that cannot be drawn at `time`. */
export class SceneStopped extends Error {
  constructor(readonly segment: string, readonly time: number, readonly trouble: Trouble) { super('scene-stopped') }
}

/** What can be set of each scene that was read, by its code. */
const declares = new Map<string, Promise<readonly SceneParam[]>>()
const declared = new Map<string, readonly SceneParam[]>()
/** The same, where it was read already. */
export const knownParams = (scene: Scene): readonly SceneParam[] | null => declared.get(codeOf(scene)) ?? null
/** What can be set of `scene`, read for it alone where it is not drawn yet; throws where it cannot be read. */
export function paramsOf(scene: Scene): Promise<readonly SceneParam[]> {
  const hash = codeOf(scene)
  let had = declares.get(hash)
  if (!had) {
    const read = async () => {
      if (held.has(hash)) throw new Held('held')
      const room = new Room()
      begins(hash)
      try {
        const params = await room.load(scene.code)
        declared.set(hash, params)
        return params
      } finally {
        ends(hash)
        room.close()
      }
    }
    declares.set(hash, had = read())
    had.catch(() => declares.delete(hash))
  }
  return had
}

export class Scenes {
  private readonly all = new Map<string, Running>()
  /** Told of what became of a scene. */
  onChange: () => void = () => {}
  private readonly spent = new Set<string>()

  /** `needed`: each picture is waited for longer; `patient`: one that took too long is begun again; `whole`: a film with one that is not to be had is none. */
  constructor(private readonly kept: Kept, private readonly as: { needed?: boolean, patient?: boolean, whole?: boolean } = {}) {}

  /** `film` as a copy of its own, once it is known where its scenes take the camera and how they light her: she is drawn before they are. What is wrong with one is told when it is drawn. `moves`: whether the camera goes anywhere. */
  async steered(film: Film, moves = true, signal?: AbortSignal): Promise<Film> {
    const own = apart(film, moves)
    const { round } = this
    for (const { segment, scene } of scenesIn(own)) {
      if (!/\b(camera|light)\b/.test(scene.code)) continue
      if (this.round !== round || signal?.aborted) break
      const running = new Running(this.kept, NEXT_WITHIN.needed, () => {})
      const stop = () => running.dispose()
      signal?.addEventListener('abort', stop)
      try { await running.tune({ film: own, segment, scene }) } catch { /* It is told when it is drawn. */ } finally {
        signal?.removeEventListener('abort', stop)
        stop()
      }
    }
    return own
  }

  /** What is looked at, and how often that was another: what works on the picture is given that of this moment, or none. */
  private moment: { film: Film, time: number } | null = null
  private turned = 0

  /** Asks for all scenes seen at `time`, and with `soon` those seen a little later; gives whether they are there. The others are let go. */
  ask(film: Film, time: number, around: Around, soon = 0): boolean {
    if (time !== this.moment?.time || !standAlike(film, this.moment.film)) this.turned += 1
    this.moment = { film, time }
    let there = true
    const reached = new Set<string>()
    const also = alsoAt(film, time)
    for (const { segment, scene } of scenesIn(film)) {
      const seen = seenAt(segment, time, also)
      if (seen === null && (segment.start > time + soon || time >= endOf(segment))) continue
      reached.add(segment.id)
      const running = this.of(segment)
      if (worksOn(film, segment).length > 0) {
        // Its turn comes in `work`.
        if (time < segment.start) running.at({ film, segment, scene, time: segment.start, around, warm: true })
        continue
      }
      if (!running.at({ film, segment, scene, time: seen ?? segment.start, around }) && seen !== null) there = false
    }
    for (const { segment, of } of this.turns(film, time)) reached.add(keyFor(segment, of))
    // What a side of a cut has on it by itself is drawn by one more: that gets ready beforehand, too.
    if (soon > 0) {
      for (const over of film.segments) {
        if (over.row !== 'front' || over.start > time + soon || time >= endOf(over)) continue
        for (const of of sidesFor(film, over, cutOf(film, over)).filter(({ at }) => at >= time)) {
          for (const segment of drawnOn(film, of)) {
            const key = keyFor(segment, of)
            if (reached.has(key)) continue
            reached.add(key)
            this.of(segment, of).at({ film, segment, scene: film.scenes![segment.scene!], time: of.at, around, warm: true })
          }
        }
      }
    }
    // One that is not seen is kept as long as it is there: what went wrong with it is still told.
    const left = new Set(film.segments.filter(({ kind }) => kind === 'code').map(({ id }) => id))
    for (const [id, running] of this.all) {
      if (reached.has(id) || (left.has(id) && running.known.trouble)) continue
      this.params.set(id, running.known)
      running.dispose()
      this.all.delete(id)
    }
    return there
  }

  private of(segment: Segment, of?: Of): Running {
    const key = keyFor(segment, of)
    let running = this.all.get(key)
    if (!running) this.all.set(key, running = new Running(this.kept, this.as.needed ? NEXT_WITHIN.needed : NEXT_WITHIN.looked, () => this.onChange(), this.as.patient ? this.spent : undefined))
    return running
  }

  /** Those that work on the picture at `time`, in the order they do; one that is on a side of a cut by itself does so for that side too, before what goes over the cut. */
  private turns(film: Film, time: number): { segment: Segment, of?: Of }[] {
    return frontAt(film, time).filter(segment => worksOn(film, segment).length > 0).flatMap(segment => [
      ...sidesFor(film, segment, time).filter(of => !isSeen(film, of, time)).flatMap(of => drawnOn(film, of).map(each => ({ segment: each, of }))),
      { segment },
    ])
  }

  /** Has those that work on the picture at `time` do so, the lowest first, each on what the one under it made; gives whether all did. What `ask` asks for is there. */
  work(film: Film, time: number, around: Around): boolean {
    // Of a side of a cut the time stays, while they move on.
    const look = `${numberOf(film)} ${time} ${around.look ?? ''}`
    const { turned } = this
    let there = true
    for (const { segment, of } of around.card ? frontAt(film, time).filter(segment => worksOn(film, segment).length > 0).map(segment => ({ segment, of: undefined })) : this.turns(film, time)) {
      // One that only draws, on a side of a cut, is given nothing: it is laid over that side as it is over the film.
      const give = (across: number, down: number) => (worksOn(film, segment).length === 0 ? undefined : around.card ? cardFor(worksOn(film, segment), across, down, around.card === 'soft') : turned !== this.turned ? null : givenTo(segment, film, time, around.run, around.stills ?? this, clear => this.page(clear, across, down), of))
      if (this.of(segment, of).at({ film, segment, scene: film.scenes![segment.scene!], time: of?.at ?? time, around, work: { look, give } })) continue
      there = false
      if (!around.playing) break
    }
    return there
  }

  /** What is given to them is drawn on these: one is see-through, one not. */
  private readonly pages = new Map<boolean, OffscreenCanvasRenderingContext2D>()
  private page(clear: boolean, across: number, down: number): OffscreenCanvasRenderingContext2D {
    let page = this.pages.get(clear)
    if (!page) this.pages.set(clear, page = new OffscreenCanvas(across, down).getContext('2d', { alpha: clear })!)
    const { canvas } = page
    if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down]
    return page
  }

  any(film: Film, time: number): boolean {
    // One that works on the picture hides what it would be shown over.
    return scenesIn(film).every(({ segment }) => time < segment.start || time >= endOf(segment) || !this.all.has(segment.id) || this.all.get(segment.id)!.shown !== null || this.all.get(segment.id)!.known.trouble !== null)
  }

  /** Settles once all that is seen at `time` is there, or is not to be had; `others`: when the videos are. */
  async ready(film: Film, time: number, around: Around, others?: Promise<void>): Promise<void> {
    const also = alsoAt(film, time)
    const now = scenesIn(film).filter(({ segment }) => seenAt(segment, time, also) !== null)
    const { round } = this
    while (!this.ask(film, time, around)) {
      await Promise.race(now.map(({ segment }) => this.all.get(segment.id)!.more()))
      // Let go of meanwhile: nothing is begun again for it.
      if (this.round !== round) throw new Error('stopped')
    }
    this.wholly(now, time)
    await others
    if (this.round !== round) throw new Error('stopped')
    // Whether one shows the words itself is known once it was read: what lies under it is made again without them then.
    for (let says: boolean | null = null; says !== this.says(film, time);) {
      says = this.says(film, time)
      const looked = { ...around, look: `ready ${++this.looks}` }
      while (!this.work(film, time, looked)) {
        await Promise.race(this.turns(film, time).flatMap(({ segment, of }) => this.all.get(keyFor(segment, of))?.more() ?? []))
        if (this.round !== round) throw new Error('stopped')
      }
    }
    this.wholly([...now, ...this.turns(film, time)], time)
  }

  /** Where a film is to be had whole, throws for the first of `drawn` that has no picture: no time is lost on what lies over it. */
  private wholly(drawn: { segment: Segment, of?: Of }[], time: number): void {
    if (!this.as.whole) return
    for (const { segment, of } of drawn) {
      const running = this.all.get(keyFor(segment, of))
      if (running?.known.trouble) throw new SceneStopped(segment.id, time, running.known.trouble)
      if (running?.lost) throw new Error('media-lost')
    }
  }

  /** Counts how often all were let go. */
  private round = 0
  private looks = 0
  private readonly params = new Map<string, Known>()
  /** What is known of the scene on `segment`, since it was last drawn. */
  known(segment: string): Known | null {
    const known = this.all.get(segment)?.known ?? this.params.get(segment) ?? null
    const trouble = known?.trouble ?? this.allOf(segment).find(({ known }) => known.trouble)?.known.trouble ?? null
    return known && trouble !== known.trouble ? { ...known, trouble } : known
  }

  /** Where the scene on `segment` takes the camera, once it was read. */
  wayOf(segment: string): Way | null {
    return this.all.get(segment)?.way ?? null
  }

  /** How the scene on `segment` lights the figures, once it was read. */
  lightOf(segment: string): Lit | null {
    return this.all.get(segment)?.lit ?? null
  }

  /** What draws it, and what does for a side of a cut. */
  private allOf(segment: string): Running[] {
    return [...this.all].flatMap(([key, running]) => (key === segment || key.startsWith(`${segment} `) ? [running] : []))
  }

  /** Begins one again that was stopped. */
  again(segment: string, scene: Scene): void {
    held.delete(codeOf(scene))
    mark()
    for (const running of this.allOf(segment)) running.again()
  }

  /** Whether a scene that is seen at `time` shows what is said itself, in the captions' place. */
  says(film: Film, time: number): boolean {
    return scenesIn(film).some(({ segment }) => { const { id, start, duration } = segment; const running = this.all.get(id); return time >= start && time < start + duration && running !== undefined && running.known.says && (running.shown !== null || (running.known.trouble === null && worksOn(film, segment).length > 0)) })
  }

  still(segment: Segment, of?: Of): Still | null {
    const picture = this.all.get(keyFor(segment, of))?.shown?.picture
    return picture ? { width: picture.width, height: picture.height, draw: (context: Context, x, y, width, height) => context.drawImage(picture, x, y, width, height) } : null
  }

  dispose(): void {
    this.round += 1
    for (const running of this.all.values()) running.dispose()
    this.all.clear()
    this.params.clear()
  }
}

/** So long before it is seen. */
export const BEFOREHAND = SOON

const scenesIn = (film: Film) => film.segments.flatMap(segment => {
  const scene = segment.kind === 'code' ? film.scenes?.[segment.scene!] : undefined
  return scene ? [{ segment, scene }] : []
})
