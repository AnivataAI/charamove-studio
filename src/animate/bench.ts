// The film on the bench: what it is made of, loaded; its clock; its keeping and its export. Not a
// component, so that an agent works on the same film as the page, whether or not the page looks.

import type { Pictures, Stretch, Written } from './written.ts'
import type { Moving } from './backdrops.ts'
import type { Copying, Figure, FilmKept, StudioHost } from '../host.ts'
import type { Character, CharacterFrom, Shelf } from '../livliv/about.ts'
import type { Wanted } from '../livlivShelf.ts'
import type { MadeOf } from '../livliv/made.ts'
import type { TogglesAndFeel } from '../livliv/toggles.ts'
import type { Opened } from '../characters.ts'
import type { Can, Run } from './figureRun.ts'
import type { Gestures } from '../looking.ts'
import type { Playback } from '../edits.ts'
import type { Asked, Step } from './commands.ts'
import type { ReadyAction } from './readyActions.ts'
import type { Box, Sheet } from './sheet.ts'
import { boundsOf, fitting, RATES, rateFor } from './sheet.ts'
import { placeOf } from './camera.ts'
import type { By } from './filmStore.ts'
import type { Who } from './cast.ts'
import type { Beats } from './beats.ts'
import type { Film, Media, Part, Segment } from './document.ts'
import type { Recording } from './recording.ts'
import { codeOf, current } from '../host.ts'
import { controlsOf, gesturesOf, liftsOf, wavesOf } from '../looking.ts'
import type { ControlName } from './motion.ts'
import type { Look } from '../looks.ts'
import { LOOKS, looksOf } from '../looks.ts'
import { characterIn, characterOf, kindOfFile, MAKERS, openCharacter, ownTo } from '../characters.ts'
import { figuresOf, isProject, takeProject } from '../project.ts'
import { characterKey, mergeFrom, readCharacter, sameFrom } from '../livliv/about.ts'
import { madeOf } from '../livliv/made.ts'
import { inTurn } from '../livliv/take.ts'
import { carriedOver, loadKey, tidyLivLiv } from '../livliv/toggles.ts'
import { breathe } from '../breathe.ts'
import { done } from './commands.ts'
import { exportFilm, exportSound } from './exportFilm.ts'
import { exportPictures } from './exportPictures.ts'
import { exportFrames, framesOf } from './exportFrames.ts'
import { asItIs, sizedTo } from './written.ts'
import { exportSheet } from './exportSheet.ts'
import { exportMouths } from './exportMouths.ts'
import { lineAt, linesFile, writtenLines } from './lines.ts'
import { loops, once } from './loop.ts'
import { frameOf, likeThat, readyAction, seenAs, WHOLE } from './readyActions.ts'
import { FIGURE_SIZES, firstPlace } from './changing.ts'
import { TEXT_SIZE } from './texts.ts'
import { endOf, goesAlong, idsOf, isByPicture, isTune, LONGEST, mediaOf, newFilm, readFilm, SHORTEST, withLook, wrongAction, newId } from './document.ts'
import { FigureRun, whyNot } from './figureRun.ts'
import { FilmStore } from './filmStore.ts'
import { draft } from './draft.ts'
import { KeptScenes } from './keptScenes.ts'
import { Hearing, saidOf } from './hearing.ts'
import { readFace } from './faceReader.ts'
import { recordingOf } from './performance.ts'
import { RECORDED_RATE } from './recording.ts'
import { captionsAmong, captionsOf } from './captions.ts'
import { mouthByTimes } from './mouth.ts'
import { pulseOf, withMusic, type BeatFix } from './pulse.ts'
import { layerOver } from './layers.ts'
import { roomFor } from './room.ts'
import { lengthFor } from './adding.ts'
import { newRecording, putIn } from './ownAction.ts'
import { tonesFor } from './tones.ts'
import { know } from './aside.ts'
import { Backdrops, Reel, soon } from './backdrops.ts'
import { heldOf, HIGH, hold, keyOf, lightOf, partsOf, smoothed, timesOf, WIDE, type PictureLight } from '../scenes/litBy.ts'
import { rolesOf } from '../scenes/parts.ts'
import type { ReadyScene } from '../scenes/ready.ts'
import { Scenes } from '../scenes/scenes.ts'
import { Video } from './video.ts'
import { calmed, cutsOthers, framingsOf, landsIn, shotsOf } from './camera.ts'
import { everyone, figureOf, filmOf, idOf, lined, otherOf, placed, seenOf, showsOf, standsMost, wholeFilm } from './cast.ts'
import { onStage } from './compose.ts'
import { draftShots, shotsAmong } from './shots.ts'
import { apart, inTurns, type Seen } from './turns.ts'
import { behindOf, behindParts, huesOf, mayStand, twoHues } from './behind.ts'
import { songParts } from './songParts.ts'
import { linesOf, timedOf } from './speech.ts'
import { fitLines } from './lineWork.ts'
import { Looker } from './agentLook.ts'
import { planned } from './plan.ts'
import { Transport } from './sounds.ts'
import { atWork } from '../updates.ts'

export const HAND: By = { source: 'hand' }
/** How wide an action's pictures are at first, pixels: as an engine bundle's. */
const ACTION_WIDTH = 768
/** What is on these rows is put there for whom the user works on. */
const FOR_ONE: readonly string[] = ['camera', 'show', 'her', 'mouth']
/** How long (ms) after a change a film is written: soon, since the window may be closed right after it. */
const WRITE_AFTER = 200
/** No line goes on for longer (s): after it there is only music. */
const LINE = 8
/** Throws once the user has cut off the AI that asked. */
export function refuseCut(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw new Error('cut')
}
/** Times are kept to the millisecond: what is put where the film is looked at then begins there, not a hair after. */
const tidy = (time: number) => Math.round(time * 1000) / 1000

/** The figure of a film, loaded. */
export interface Her extends Can {
  package: string
  /** The toggles and feel of a LivLiv character this run was made with. */
  livliv?: TogglesAndFeel
  /** The character she was made of, when she was. */
  made: MadeOf | null
  gestures: Gestures
  /** The looks and signs she was drawn for. */
  looks: readonly Look[]
  /** The hands that wave, and do not only stay up. */
  waves: readonly ('L' | 'R')[]
  /** The arms that come up by themselves. */
  lifts: readonly ('L' | 'R')[]
  /** The moves whoever draws her has of its own (../livliv/acts.ts). */
  acts: readonly string[]
  /** What curves move of her. */
  controls: readonly ControlName[]
  /** Moved for the preview. */
  run: Run
  /** Another of her, moved by itself, `height` pixels high. */
  make: (height?: number) => Promise<Run>
  /** Lets go of what she is made from. */
  leave: () => void
}

/**
 * Where one cut off at the waist stands: lower than the frame's foot, or its cut edge would be seen as it sways. Most
 * reach nearly to the foot of their canvas; one that ends well above it is so much larger, its top where theirs is.
 */
export function standCut(high: number, layers: readonly { role: string, y: number, h: number }[] = []): Film['stand'] {
  const ends = Math.max(0, ...layers.filter(({ role }) => role === 'topwear' || role === 'bottomwear').map(({ y, h }) => (y + h) / high))
  const size = ends > 0.6 && ends < 0.95 ? Math.round(1.1 * USUAL_END / ends * 1000) / 1000 : 1.1
  return { x: 0.5, y: Math.round((0.04 + size) * 1000) / 1000, size }
}
const USUAL_END = 0.976

/** A figure made ready to be put in a film. */
export interface Ready {
  figure: NonNullable<Film['figure']>
  /** Where one like her stands well. */
  stand: Film['stand']
  /** Her own canvas, pixels. */
  canvas: { width: number, height: number }
}

/** What fitting came to: mouth shapes, captions and shots there are; whether it went by the words. */
export interface Fitted { mouth: number, byWords: boolean, captions: number, shots: number, /** There is no voice: it went by the music alone. */ musicOnly: boolean, /** Of dialogue: lines that went by the sound alone. */ unsaid?: number }

export interface Exporting {
  share: number
  stop: () => void
}

/** What the page shows of the bench, a new one at every change. */
export interface BenchState {
  films: readonly FilmKept[]
  /** The characters of others' kept here. */
  characters: readonly Character[]
  store: FilmStore | null
  her: Her | null
  /** Those beside her, by their ids, and whether one is being made ready. */
  others: ReadonlyMap<string, Her>
  joining: boolean
  /** Whom the user works on: see `Bench.who`. */
  who: Who
  /** Her package is being made ready; it could not be. */
  loading: boolean
  /** Media that could not be read, by id. */
  missing: readonly string[]
  playing: boolean
  /** She is being brought to where it plays from. */
  readying: boolean
  /** The voice is being listened to. */
  hearing: boolean
  /** Of many lines of dialogue, at which it is: taking them in, or listening to them. */
  going: { at: number, of: number } | null
  exporting: Exporting | null
  /** A film file is being written, or taken in: once that takes a while. */
  filing: Exporting & { what: 'open' | 'save' } | null
  /** A face is being read off a video. */
  reading: Exporting | null
  /** The beats are clicked while it plays. */
  ticking: boolean
  /** The film is looked at as it is, though there is a plan for it. */
  plain: boolean
}

/** Taken again so soon (ms), their graphics are not merely needed elsewhere: it is told of. */
const AGAIN = 5000
/** Of a figure whose package is not on this computer, as with a film from elsewhere. */
const notHere = (error: unknown) => (String(error instanceof Error ? error.message : error).includes('is missing its') ? new Error('figure-not-here') : error)

/** Where in `film` a performance begins that is put in while it is `looked` at, or `at`; and how far it may go on. */
function beginningIn(film: Film, looked: number, at?: number): { start: number, ends: number, grows: boolean } {
  const line = film.action?.lines && lineAt(film, at ?? looked)
  if (film.action?.lines && !line) throw new Error('no-lines')
  const [begins, ends] = line ? [line.start, endOf(line)] : [0, film.seconds]
  // One in which nothing is heard is made longer.
  const grows = !film.action && !film.segments.some(isTune)
  if (at !== undefined && !line && at > Math.max(begins, (grows ? LONGEST : ends) - 0.5)) throw new Error('after-end')
  // From the beginning where next to nothing would go on it, as at the end of what was just played.
  const wanted = at ?? looked
  return { start: tidy(wanted < begins || (wanted > ends - 0.5 && !(grows && at !== undefined)) ? begins : wanted), ends, grows }
}

export class Bench {
  state: BenchState = { films: [], characters: [], store: null, her: null, others: new Map(), joining: false, who: undefined, loading: false, missing: [], playing: false, plain: false, readying: false, hearing: false, going: null, exporting: null, filing: null, reading: null, ticking: false }
  readonly sounds = new Map<string, AudioBuffer>()
  readonly pictures = new Map<string, ImageBitmap>()
  readonly videos = new Map<string, Video>()
  /** Those the page shows. */
  readonly scenes = new Scenes(this)
  readonly backdrops = new Backdrops(this.pictures, this.videos, (media, moving) => this.lose(this.film, media, moving), this.scenes)
  /** Draws what is asked for beside the preview: an AI's looks, and the pictures of a plan. */
  readonly looker = new Looker()
  readonly transport = new Transport()
  readonly hearing = new Hearing()
  /** Where the film is looked at, seconds. */
  time = 0
  /** The segment the user has chosen, or those. */
  chosen: string | readonly string[] | null = null
  private readonly told = new Set<() => void>()
  private readonly moved = new Set<() => void>()
  private unwatch: (() => void) | null = null
  private writing: ReturnType<typeof setTimeout> | null = null
  private written: Film | null = null
  private asked = 0
  /** Names media had since the film was opened: one is not given again, a step back may still mean what had it. */
  private readonly named = new Set<string>()
  /** The package that could not be loaded: not tried again at every change. */
  private failed: string | null = null

  /** Those the user keeps to put in any film. */
  readonly keptScenes: KeptScenes

  constructor(readonly host: StudioHost, private readonly onError: (error: unknown) => void) {
    this.keptScenes = new KeptScenes(host, this)
    this.scenes.onChange = () => this.put({})
  }

  /** Reads a face off a video. */
  face = readFace

  readonly subscribe = (tell: () => void) => {
    this.told.add(tell)
    return () => { this.told.delete(tell) }
  }

  readonly snapshot = () => this.state

  /** The figures being removed from this computer, by key, and those that were. */
  gone: ReadonlySet<string> = new Set()
  /** Told of figures that came with a film. */
  onFiguresCame: (figures: readonly Figure[]) => Promise<void> = async () => {}

  private refuseGone(ready: Ready | undefined): void {
    // What the film has or had of her stays here for it.
    if (ready && this.gone.has(ready.figure.key) && !this.packages.includes(ready.figure.package)) throw new Error('the figure was deleted')
  }

  /** The packages the film that is open has or may be stepped back to, and that of one being begun: they are not removed. */
  get packages(): readonly string[] {
    return [...this.state.store?.packages ?? [], ...this.beginning]
  }
  private beginning: readonly string[] = []

  /** Tells `tell` whenever the time looked at is put elsewhere. */
  onMove(tell: () => void): () => void {
    this.moved.add(tell)
    return () => { this.moved.delete(tell) }
  }

  put(change: Partial<BenchState>): void {
    this.state = { ...this.state, ...change }
    atWork('film', this.state.exporting !== null || this.state.filing !== null)
    if ('her' in change || 'others' in change) {
      const { her, others } = this.state
      const cast = others.size > 0 ? new Map<Who, Run>([...(her ? [[undefined, her.run] as const] : []), ...[...others].map(([id, { run }]) => [id, run] as const)]) : undefined
      for (const each of [her, ...others.values()]) if (each) each.run.cast = cast
    }
    for (const tell of this.told) tell()
  }

  get film(): Film | null {
    return this.state.store?.film ?? null
  }

  /** The film as the user looks at it: with its plan, unless they look at how it is now. */
  get seen(): Film | null {
    return this.film && !this.state.plain ? planned(this.film) : this.film
  }

  /** Whom the user works on: what they put in, and what they change of a figure, is of that one. */
  get who(): Who {
    return this.film && otherOf(this.film, this.state.who) ? this.state.who : undefined
  }

  /** The film as it is of whom the user works on (cast.ts). */
  get view(): Film | null {
    return this.film && filmOf(this.film, this.who)
  }

  workOn(who: Who): void {
    if (who !== this.state.who) this.put({ who })
  }

  /** `who`, loaded. */
  member(who: Who): Her | null {
    return who === undefined ? this.state.her : this.state.others.get(who) ?? null
  }

  /** Whether that part (../scenes/parts.ts) is there in someone of the film, or in `who` alone; of those not loaded yet, nothing is known. */
  has(part: string, who?: string): boolean {
    return !this.film || everyone(this.film).some(each => (who === undefined || idOf(each) === who) && (!this.member(each) || rolesOf(part, this.member(each)!.run.roles ?? []).length > 0))
  }

  /** `steps` as they are for `who`: what does not say whose it is, is theirs. */
  private forOne(steps: readonly Step[], who: Who): Step[] {
    if (who === undefined || !this.film) return [...steps]
    const ownVoice = this.film.segments.some(segment => segment.kind === 'voice' && segment.who === who)
    return steps.flatMap((step): Step[] => {
      if (step.do === 'add') return [FOR_ONE.includes(step.segment.row) && !('who' in step.segment) ? { ...step, segment: { ...step.segment, who } } : step]
      if (step.do !== 'film') return [step]
      const { figure, stand, draft, words, ...rest } = step.set
      const own = { ...(figure ? { figure } : {}), ...(stand ? { stand } : {}), ...(draft ? { draft } : {}), ...(words !== undefined && ownVoice ? { words } : {}) }
      const shared = { ...rest, ...(words !== undefined && !ownVoice ? { words } : {}) }
      return [...(Object.keys(own).length > 0 ? [{ do: 'cast' as const, who, set: own }] : []), ...(Object.keys(shared).length > 0 ? [{ do: 'film' as const, set: shared }] : [])]
    })
  }

  /** The films there are, and the one made last opened, once; gives how much of it could not be read. */
  start(): Promise<number> {
    return this.started ??= Promise.all([this.list(), this.listCharacters().catch(this.onError)]).then(([films]) => (films[0] && !this.film ? this.open(films[0].id) : 0))
  }
  private started: Promise<number> | null = null

  /** The user has something under the pointer, or it was let go. An agent waits with its changes until then. */
  hold(held: boolean): void {
    this.held = held
    if (!held) for (const tell of this.letGo.splice(0)) tell()
  }
  private held = false
  private readonly letGo: (() => void)[] = []

  /** Resolves once nothing is held: false when it still is after `within` ms. */
  async free(within: number): Promise<boolean> {
    if (this.held) {
      await new Promise<void>(resolve => {
        const late = setTimeout(resolve, within)
        this.letGo.push(() => {
          clearTimeout(late)
          resolve()
        })
      })
    }
    return !this.held
  }

  async list(): Promise<readonly FilmKept[]> {
    this.put({ films: await this.host.films() })
    return this.state.films
  }

  /** Begins a film, with `ready` in it, and opens it. */
  async create(name: string, ready?: Ready, signal?: AbortSignal): Promise<Film> {
    const { film, own } = this.begun(name, ready)
    return this.begin(withLook({ ...film, ...own }), true, signal)
  }

  /**
   * Begins an action from `from`, of the figure `ready`, and opens it. Unless `keep`, it is written once something of
   * it is changed: one only looked at leaves nothing behind.
   */
  async act(name: string, from: ReadyAction, ready: Ready, { keep = false, signal }: { keep?: boolean, signal?: AbortSignal } = {}): Promise<Film> {
    this.refuseGone(ready)
    if (ready.figure.kind) throw new Error('livliv-action')
    const { film } = this.begun(name)
    const { clip, loop, seconds, segments, lines } = from
    const action = { ...film, figure: ready.figure, stand: WHOLE, frame: { ...film.frame, ...frameOf(ready.canvas, ACTION_WIDTH), ...(lines ? { fps: 20 } : {}) }, seconds, action: { clip, loop, ...(lines ? { lines } : {}) } }
    return this.begin(done(action, segments.map(segment => ({ do: 'add', segment })), 'auto'), keep, signal)
  }

  private begun(name: string, ready?: Ready) {
    this.refuseGone(ready)
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    return { film: { ...newFilm(id, name), seed: 1 + crypto.getRandomValues(new Uint16Array(1))[0] }, own: ready ? { figure: ready.figure, stand: ready.stand } : {} }
  }

  private async begin(film: Film, keep: boolean, signal?: AbortSignal): Promise<Film> {
    // Its pictures are drawn from until it is written.
    if (this.state.exporting) throw new Error('busy')
    const beginning = film.figure ? [film.figure.package] : []
    this.beginning = [...this.beginning, ...beginning]
    try {
      await this.write()
      refuseCut(signal)
      if (keep) await this.host.writeFilm(film)
      await this.take(film, signal)
    } finally {
      this.beginning = this.beginning.slice(beginning.length)
    }
    if (keep) await this.list()
    return film
  }

  /** Opens film `id`, what was changed of the one before written first; gives how much of it could not be read. */
  async open(id: string, signal?: AbortSignal): Promise<number> {
    if (this.film?.id === id) {
      const { her, loading } = this.state
      if (this.film.figure && !loading && (!her || her.run.gone)) {
        this.failed = null
        await this.loadFigure()
      }
      this.lost.clear()
      this.unlit.clear()
      await this.loadOthers()
      this.light()
      return 0
    }
    if (this.state.exporting) throw new Error('busy')
    await this.write()
    const read = readFilm(await this.host.readFilm(id))
    if (!read) throw new Error('not-a-film')
    await this.take(read.film, signal)
    return read.lost
  }

  /** Writes film `id` as a project in `dir`, with all in it and its figures; gives where. */
  async saveFile(id: string, dir: string, signal?: AbortSignal): Promise<string> {
    const { film } = this
    if (film?.id === id) {
      await this.write()
      // One that was only looked at is not kept yet.
      if (!this.state.films.some(film => film.id === id)) await this.host.writeFilm(film)
    }
    const path = await this.file('save', async (how) => {
      const [kept, figures] = await Promise.all([this.host.readFilm(id), this.host.figures()])
      return this.host.saveProject({ name: (kept as { name: string }).name, film: id, figures: figuresOf(kept, figures) }, dir, how)
    }, signal)
    if (film?.id === id) await this.list()
    return path
  }

  private filed = false
  /** Has a film file written or taken in: one at a time. */
  private async file<T>(what: 'open' | 'save', work: (how: Copying) => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (this.filed) throw new Error('filing')
    refuseCut(signal)
    const stopping = new AbortController()
    const stop = () => stopping.abort()
    signal?.addEventListener('abort', stop)
    this.filed = true
    let on = true
    try {
      return await work({ onShare: share => { if (on) this.put({ filing: { what, share, stop } }) }, signal: stopping.signal })
    } catch (error) {
      throw stopping.signal.aborted ? new Error('stopped') : error
    } finally {
      this.filed = on = false
      signal?.removeEventListener('abort', stop)
      if (this.state.filing) this.put({ filing: null })
    }
  }

  /** Takes in the film in the file at `path`, with its figures when it is a project, and opens it; gives how much of it could not be read. */
  async takeFile(path: string, signal?: AbortSignal): Promise<number> {
    if (this.state.exporting) throw new Error('busy')
    const film = await this.file('open', async (how) => {
      if (!isProject(path)) return JSON.parse(await this.host.takeFilm(path, how)) as object
      if (!await this.host.projectHasFilm(path)) throw new Error('project-figure')
      const { figures, film, characters } = await takeProject(this.host, path, how)
      await this.onFiguresCame(figures)
      await this.keepCharacters(film, characters)
      return film
    }, signal)
    refuseCut(signal)
    // It may be there already, as it was or changed since: this is another. One that cannot be read is not kept.
    const read = readFilm({ ...film, id: crypto.randomUUID() })
    if (!read) throw new Error('film-broken')
    await this.host.writeFilm(read.film)
    await this.list()
    await this.open(read.film.id, signal)
    return read.lost
  }

  private async take(film: Film, signal?: AbortSignal): Promise<void> {
    // What was changed while this one was got ready is written too, before it is let go.
    await this.write()
    refuseCut(signal)
    if (this.state.exporting) throw new Error('busy')
    this.pause()
    // It was for the one that is let go.
    this.state.reading?.stop()
    this.unwatch?.()
    this.sounds.clear()
    for (const picture of this.pictures.values()) picture.close()
    this.pictures.clear()
    this.inScenes.clear()
    this.backdrops.dispose()
    for (const video of this.videos.values()) video.dispose()
    this.videos.clear()
    this.named.clear()
    for (const id of Object.keys(film.media)) this.named.add(id)
    this.failed = null
    const store = new FilmStore(film)
    this.written = film
    this.time = 0
    this.unwatch = store.subscribe(() => this.changed())
    this.lost.clear()
    this.unlit.clear()
    this.put({ store, missing: [], playing: false, who: undefined, plain: false })
    await Promise.all([this.loadFigure(), this.loadOthers(), this.loadMedia()])
    this.light()
  }

  /** Changes the film; see FilmStore.perform. By hand, it is changed for `who`, or whom the user works on, unless `said`: the steps say all of it. */
  perform(steps: readonly Step[], label: string, { said, ...asked }: { key?: string, by?: By, read?: number, also?: readonly string[], auto?: boolean, said?: true, who?: Who } = {}): string[] {
    const { who, ...more } = { who: this.who, ...asked }
    if (!this.state.store) throw new Error('no film is open')
    refuseCut(more.by?.signal)
    const her = this.state.her?.run
    if (!said && !more.by) steps = this.forOne(steps, who)
    const made = this.state.store.perform(her ? steps.map(step => (step.do === 'split' ? { ...step, her } : step)) : steps, { ...more, by: more.by ?? HAND, label, now: performance.now() })
    // What the user changes is the film as it is: they see it.
    if (!more.by && !this.state.plain && this.film?.plan && steps.some(step => step.do !== 'plan')) this.put({ plain: true })
    return made
  }

  /** The film the next change with `key` is done to, as it is of whom the user works on: as it was before the drag or the key held began. */
  from(key: string): Film {
    return lined(filmOf(this.state.store!.from(key, performance.now()), this.who))
  }

  private changed(): void {
    if (this.writing === null) this.writing = setTimeout(() => { this.write().catch(this.onError) }, WRITE_AFTER)
    this.time = Math.min(this.time, this.film!.seconds)
    // The next plan is seen.
    if (!this.film!.plan && this.state.plain) this.state = { ...this.state, plain: false }
    // Heard as it is now from where it is.
    if (this.state.playing) this.play(this.until).catch(this.onError)
    this.put({})
    void this.loadFigure()
    void this.loadOthers()
    void this.loadMedia()
    this.light()
  }

  /** Writes what is not yet written, what is changed meanwhile too; one after another, so that the last stays. */
  write(): Promise<void> {
    if (this.writing !== null) clearTimeout(this.writing)
    this.writing = null
    const next = this.last.then(async () => {
      let renamed = false
      while (this.film && this.film !== this.written) {
        const { film } = this
        await this.host.writeFilm(film)
        renamed ||= this.written?.name !== film.name || !this.state.films.some(({ id }) => id === film.id)
        this.written = film
      }
      if (renamed) await this.list()
    })
    this.last = next.catch(() => {})
    return next
  }
  private last: Promise<void> = Promise.resolve()

  private async loadFigure(): Promise<void> {
    const figure = this.film?.figure ?? null
    const wanted = loadKey(figure)
    if (loadKey(this.state.her) === wanted && !this.state.loading && !this.state.her?.run.gone) return
    if (this.wanted === wanted) return
    this.wanted = wanted
    const turn = ++this.asked
    const drop = (her: Her | null) => {
      her?.run.dispose()
      her?.leave()
    }
    if (wanted === null || wanted === this.failed) {
      this.wanted = undefined
      if (this.state.her === null && !this.state.loading) return
      drop(this.state.her)
      return this.put({ her: null, loading: false })
    }
    // Rebuilding the same LivLiv character for new toggles/feel: release the old WebGL context first so WebKit stays under its context cap.
    const sameLive = this.state.her !== null && !this.state.her.run.gone && this.state.her.package === figure!.package && loadKey(this.state.her) !== wanted
    if (sameLive) {
      drop(this.state.her)
      this.put({ her: null, loading: true })
    } else {
      this.put({ loading: true })
    }
    try {
      const her = await (figure!.kind ? this.character(figure!.key, figure!.livliv) : this.ours(figure!.package))
      if (turn !== this.asked) return drop(her)
      drop(this.state.her)
      this.failed = null
      this.put({ her, loading: false })
    } catch (error) {
      if (turn !== this.asked) return
      drop(this.state.her)
      this.failed = wanted
      this.put({ her: null, loading: false })
      this.onError(notHere(error))
    } finally {
      if (turn === this.asked) this.wanted = undefined
    }
  }
  private wanted: string | null | undefined = undefined

  /** Loads those beside her who are not there yet, and lets go of those who left. One who takes another's place comes once ready. */
  private async loadOthers(): Promise<void> {
    const wanted = () => new Map((this.film?.others ?? []).map(({ id, figure }) => [id, figure]))
    const letGo = (her: Her) => {
      her.run.dispose()
      her.leave()
    }
    // One whose graphics were taken cannot stay for another who could not be loaded.
    const left = [...this.state.others].filter(([id, her]) => { const by = wanted().get(id); return !by || (her.run.gone && this.lost.has(loadKey(by)!)) })
    if (left.length > 0) {
      this.put({ others: new Map([...this.state.others].filter(([id]) => left.every(([gone]) => gone !== id))) })
      for (const [, her] of left) letGo(her)
    }
    await Promise.all([...wanted()].map(([id, figure]) => {
      const there = this.state.others.get(id)
      const its = loadKey(figure)!
      // One whose graphics were taken stays in the film until the one made anew is there.
      if ((loadKey(there) === its && !there!.run.gone) || this.lost.has(its)) return
      const key = `${id} ${its}`
      let going = this.coming.get(key)
      if (!going) {
        // Rebuilding the same LivLiv character for new toggles/feel: release the old WebGL context first.
        if (there && !there.run.gone && there.package === figure.package) {
          this.put({ others: new Map([...this.state.others].filter(([other]) => other !== id)) })
          letGo(there)
        }
        going = (figure.kind ? this.character(figure.key, figure.livliv) : this.ours(figure.package)).then(her => {
          // Another is wanted there by now, or none.
          if (loadKey(wanted().get(id)) !== its) return letGo(her)
          const had = this.state.others.get(id)
          for (const each of this.lost) if (each.startsWith(figure.package)) this.lost.delete(each)
          this.put({ others: new Map([...this.state.others, [id, her]]) })
          if (had) letGo(had)
        }, error => {
          this.lost.add(its)
          const had = this.state.others.get(id)
          if (had?.run.gone) {
            this.put({ others: new Map([...this.state.others].filter(([other]) => other !== id)) })
            letGo(had)
          }
          this.onError(notHere(error))
        }).finally(() => {
          this.coming.delete(key)
          if (this.coming.size === 0) this.put({ joining: false })
        })
        this.coming.set(key, going)
        if (!this.state.joining) this.put({ joining: true })
      }
      return going
    }))
  }
  private readonly coming = new Map<string, Promise<void>>()

  /** Whether one of them lost its graphics. */
  private get interrupted(): boolean {
    return [this.state.her, ...this.state.others.values()].some(her => her?.run.gone)
  }

  /** Makes those anew whose graphics were taken. Not on and on: only just done, it waits, and is told of once; `now`, it was asked for. */
  revive(now = false): void {
    if (!now) {
      if (this.state.loading || this.state.joining) return
      if (performance.now() - this.revived < AGAIN) {
        if (!this.complained) this.onError(new Error('figure-lost'))
        this.complained = true
        return
      }
    }
    this.revived = performance.now()
    this.complained = false
    Promise.all([this.loadFigure(), this.loadOthers()]).catch(this.onError)
  }
  private revived = -Infinity
  private complained = false
  /** Those beside her who could not be loaded, as they were wanted: not tried again at every change. */
  private readonly lost = new Set<string>()

  private async ours(id: string): Promise<Her> {
    const [manifest, atlasUrl] = await Promise.all([this.host.manifest(id), this.host.atlasUrl(id)])
    const make = (height?: number) => FigureRun.make(manifest, atlasUrl, height)
    const leave = () => URL.revokeObjectURL(atlasUrl)
    try {
      const run = await make()
      know(id, run)
      return { package: id, made: madeOf(manifest.anime25dPlayback as Playback), gestures: gesturesOf(manifest.anime25dPlayback as Playback), looks: looksOf(manifest.anime25dPlayback as Playback), waves: wavesOf(manifest.anime25dPlayback as Playback), lifts: liftsOf(manifest.anime25dPlayback as Playback), acts: [], controls: controlsOf(manifest.anime25dPlayback as Playback), without: run.without, run, make, leave }
    } catch (error) {
      leave()
      throw error
    }
  }

  private async character(key: string, chosen?: TogglesAndFeel): Promise<Her> {
    const file = await this.characterFile(key)
    const make = (height?: number) => file.make(height, chosen)
    const [run, { faces, own, toggles }] = await Promise.all([make(), this.characterCan(key)])
    const made = looksOf({})
    know(characterOf(key)!.hash, run)
    return { package: characterOf(key)!.hash, livliv: chosen, made: null, gestures: { L: [], R: [] }, looks: LOOKS.filter(look => made.includes(look) || faces.includes(look)), own, toggles, waves: [], lifts: [], ...ownTo(characterOf(key)!.kind), without: run.without, run, make, leave: () => {} }
  }

  /** The one read last: it is made ready for the film, and then loaded for it. */
  private read: { key: string, file: Promise<Opened> } | null = null
  private characterFile(key: string): Promise<Opened> {
    if (this.read?.key !== key) {
      const { kind, hash } = characterOf(key)!
      const file = this.host.characterBytes(hash).then(bytes => openCharacter(kind, bytes))
      const read = this.read = { key, file }
      file.catch(() => { if (this.read === read) this.read = null })
    }
    return this.read!.file
  }

  async listCharacters(): Promise<readonly Character[]> {
    this.put({ characters: (await this.host.characters()).flatMap(each => readCharacter(each) ?? []) })
    return this.state.characters
  }

  /** Takes in the character in the file at `path`, once it is seen that it can be read and drawn. */
  takeCharacter = (path: string): Promise<Character> => inTurn(async () => {
    const hash = await this.host.importCharacter(path)
    return this.state.characters.find(each => each.hash === hash) ?? this.keepCharacter(hash, path)
  })

  /**
   * Brings one here from a shelf of LivLiv's (../livlivShelf.ts: take); one whose file is here already is told where it
   * came from. `isLeft`: who asked for it is not signed in any more, and nothing is kept of it that was not here before.
   */
  takeLivLivCharacter = (shelf: Shelf, { id, package: file, rev }: Wanted, isLeft = () => false): Promise<Character> => inTurn(async () => {
    const got = await (shelf === 'market' ? this.host.livlivMarketDownload(id, rev || null) : shelf === 'mine' ? this.host.livlivDownload(file!) : this.host.livlivSampleDownload(file!))
    const came = got.rev ?? rev
    const from: CharacterFrom = { shelf, id, ...(came ? { rev: came } : {}) }
    const isIt = ({ hash }: Character) => hash === got.hash
    const there = this.state.characters.find(isIt) ?? (await this.listCharacters()).find(isIt)
    if (!there) return this.keepCharacter(got.hash, `${id}.${MAKERS.livliv.ending}`, from, isLeft)
    if (isLeft()) throw new Error('livliv-account-ended')
    const merged = mergeFrom(there.from, from)
    if (sameFrom(there.from, merged) && there.from!.rev === merged.rev) return there
    const told = { ...there, from: merged }
    await this.host.keepCharacter(told)
    await this.listCharacters()
    return told
  })

  /** Where a figure in a film came from on LivLiv; for a film that does not say it, by the one that is kept here. */
  fromOf(figure: Film['figure'] | undefined): CharacterFrom | undefined {
    return figure?.kind === 'livliv' ? figure.from ?? this.state.characters.find(each => each.hash === figure.package)?.from : undefined
  }

  /** Whom of the film `character` is another version of. */
  olderOf(character: Character): Who[] {
    const { film } = this
    return !film ? [] : everyone(film).filter(who => {
      const figure = figureOf(film, who)!
      const from = this.fromOf(figure)
      return sameFrom(from, character.from) && (figure.package !== character.hash || from!.rev !== character.from!.rev)
    })
  }

  /** Puts `character` in for each older version of it in the film, where they stand, with their toggles and feel; not once it `isLeft`. */
  async replaceLivLiv(character: Character, isLeft = () => false): Promise<void> {
    if (this.olderOf(character).length === 0) return
    const film = this.film!.id
    const ready = await this.readyCharacter(character)
    // Each is waited for: another film may be open or a member removed by then.
    for (const who of this.olderOf(character)) if (!isLeft() && this.film?.id === film && this.olderOf(character).includes(who)) await this.putFigure(ready, { who })
  }

  /** Retries loading figures whose files were previously missing (e.g. after downloading a Market character). */
  async reloadMissing(): Promise<void> {
    this.failed = null
    this.lost.clear()
    await Promise.all([this.loadFigure(), this.loadOthers()])
  }

  /** Those that came with `film` are kept once it is seen what they are; one that cannot be drawn is missed as one that is not here is. */
  private async keepCharacters(film: object | null, hashes: readonly string[]): Promise<void> {
    const { figure, others = [] } = film as { figure?: Film['figure'], others?: { figure: Film['figure'] }[] }
    for (const each of [figure, ...others.map(({ figure }) => figure)]) {
      const kind = each?.kind
      if (kind && hashes.includes(each.package)) await inTurn(() => this.keepCharacter(each.package, `${each.name}.${MAKERS[kind].ending}`)).catch(() => {})
    }
  }

  /** `path`: its file's, or one by its name; `isLeft`: as in takeLivLivCharacter. */
  private async keepCharacter(hash: string, path: string, from?: CharacterFrom, isLeft = () => false): Promise<Character> {
    const refuseLeft = () => { if (isLeft()) throw new Error('livliv-account-ended') }
    try {
      refuseLeft()
      const kind = kindOfFile(path) === 'catchlight' ? 'catchlight' : 'livliv'
      const character = await characterIn(await this.characterFile(characterKey({ hash, ...(kind === 'catchlight' ? { kind } : {}) })), { hash, kind }, path, from)
      refuseLeft()
      await this.host.keepCharacter(character)
      await this.listCharacters()
      return character
    } catch (error) {
      await this.host.removeCharacter(hash).catch(() => {})
      throw error
    }
  }

  /** Takes a character off this computer; refused while a film has it, or had. Older versions of the same one that no film has go too. */
  async removeCharacter(hash: string): Promise<void> {
    if (this.packages.includes(hash)) throw new Error('livliv-used')
    const { from } = this.state.characters.find(each => each.hash === hash) ?? {}
    const remove = async (hash: string) => {
      await this.host.removeCharacter(hash)
      if (this.read && characterOf(this.read.key)!.hash === hash) this.read = null
    }
    await this.write()
    await remove(hash)
    for (const older of this.state.characters) {
      if (older.hash === hash || !sameFrom(older.from, from) || this.packages.includes(older.hash)) continue
      // One that another film has stays.
      await remove(older.hash).catch(error => { if (codeOf(error) !== 'livliv-used') throw error })
    }
    await this.listCharacters()
  }

  /** What can be done with the character `key`: it is drawn from head to foot; the faces drawn for it; the parts there is nothing for. */
  async characterCan(key: string): ReturnType<Opened['can']> {
    const can = this.abilities.get(key) ?? await (await this.characterFile(key)).can()
    this.abilities.set(key, can)
    return can
  }
  /** The same of each that was asked for, by its key: a file does not change. */
  readonly abilities = new Map<string, Awaited<ReturnType<Opened['can']>>>()

  /** Has a character ready for a film. */
  async readyCharacter({ hash, kind, about, from }: Character): Promise<Ready> {
    const key = characterKey({ hash, kind })
    const file = await this.characterFile(key)
    // What was chosen of an older version goes by it (putFigure).
    await this.characterCan(key)
    return { figure: { key, package: hash, name: about.name, kind: kind ?? 'livliv', ...(from ? { from } : {}) }, ...await file.stands() }
  }

  /** Resolves once the film's figures are there, or could not be loaded. */
  async loaded(): Promise<void> {
    const waits = () => this.state.loading || this.state.joining
    while (waits()) await new Promise<void>(resolve => { const off = this.subscribe(() => { if (!waits()) { off(); resolve() } }) })
  }

  /** Whether everyone in the film is there to be drawn. */
  get complete(): boolean {
    return this.film !== null && everyone(this.film).every(who => this.member(who) !== null)
  }

  private readonly fetching = new Map<string, Promise<void>>()

  /** Loads what is on the timeline and not loaded yet, and what is in `others`, the film as it might be; resolves once it all is, or could not be. */
  async loadMedia(others: readonly Film[] = []): Promise<void> {
    const { store } = this.state
    if (!store) return
    const { film } = store
    await Promise.all([...new Set([...[film, planned(film), ...others].flatMap(({ segments }) => segments.flatMap(mediaOf)), ...this.inScenes])].map(id => {
      const media = film.media[id]
      if (!media || this.sounds.has(id) || this.pictures.has(id) || this.videos.has(id) || this.state.missing.includes(id)) return
      const key = `${store.opening} ${id}`
      let going = this.fetching.get(key)
      if (!going) {
        going = this.fetch(store, id, media).finally(() => this.fetching.delete(key))
        this.fetching.set(key, going)
      }
      return going
    }))
  }

  /** Pictures that scenes draw with: they are on no row of their own. */
  private readonly inScenes = new Set<string>()
  async want(id: string): Promise<void> {
    if (this.film?.media[id]?.kind !== 'picture') return
    this.inScenes.add(id)
    await this.loadMedia()
  }

  private async fetch(store: FilmStore, id: string, media: Media): Promise<void> {
    try {
      const loaded = await this.decode(media)
      if (this.state.store !== store) return loaded instanceof Video ? loaded.dispose() : undefined
      this.keep(id, loaded)
      this.put({})
      for (const tell of this.moved) tell()
    } catch {
      if (this.state.store === store) this.put({ missing: [...this.state.missing, id] })
    }
  }

  /** `media` of `film` could be read no more; `moving`, when it is not one of an export's own, unless it was put in again since. */
  lose(film: Pick<Film, 'id'> | null, media: string, moving?: Moving): void {
    if (moving && this.videos.get(media) !== moving) return
    if (film && this.film?.id === film.id && !this.state.missing.includes(media)) this.put({ missing: [...this.state.missing, media] })
  }

  /** Settles once it is known how dark what stands behind the lettering of `film` is (tones.ts), with pictures of its own: what fails there says nothing of what is shown. */
  async toned(film: Film, how: Parameters<typeof tonesFor>[2] = {}): Promise<void> {
    await this.loadMedia([film])
    const backdrops = new Backdrops(this.pictures, this.videos, () => {}, new Scenes(this, { needed: true }))
    try { await tonesFor(film, backdrops, how) } finally { backdrops.dispose() }
  }

  private readonly lighting = new Map<string, Promise<void>>()
  /** Those that could not be looked at: not tried again with each change. */
  private readonly unlit = new Set<string>()
  /** The last that is looked at, or will be: one after another. */
  private looking: Promise<void> = Promise.resolve()

  /**
   * Settles once it is known how each picture and video of `film` that is to light the figures does (litBy.ts).
   * `needed`: those too that could not be looked at before, and it throws when one still cannot be.
   */
  async lit(film: Film, { needed = false, signal }: { needed?: boolean, signal?: AbortSignal } = {}): Promise<void> {
    refuseCut(signal)
    const { store } = this.state
    // Another was opened meanwhile: there the same ids are others'.
    if (store?.film.id !== film.id) return
    const all = new Map(film.segments.flatMap(segment => (segment.lights && isByPicture(segment) && film.media[segment.media!] ? partsOf(segment, film.media[segment.media!].seconds).map(part => [keyOf(film, segment.media!, part), { id: segment.media!, part }] as const) : [])))
    const unknown = () => [...all].filter(([key]) => !heldOf(key))
    const of = unknown().filter(([key]) => needed || !this.unlit.has(key))
    if (of.length === 0) return
    const stopped = new Promise<void>(resolve => { signal?.addEventListener('abort', () => { resolve() }, { once: true }) })
    await Promise.race([this.loadMedia([film]).then(() => Promise.all(of.map(([key, { id, part }]) => this.lookAt(store, film, key, id, part)))), stopped])
    refuseCut(signal)
    if (needed && unknown().length > 0) throw new Error('media-lost')
  }

  /** Looks at what lights the film that is open, and its plan. */
  private light(): void {
    if (!this.film) return
    void this.lit(this.film)
    if (this.film.plan) void this.lit(planned(this.film))
  }

  private lookAt(store: FilmStore, film: Film, key: string, id: string, part: number): Promise<void> {
    const by = `${store.opening} ${key}`
    let going = this.lighting.get(by)
    if (!going) {
      going = this.looking.then(async () => {
        if (this.state.store !== store) return
        const light = await this.lightTwice(film, id, part)
        if (this.state.store !== store) return
        hold(key, light)
        this.unlit.delete(key)
        this.put({})
        for (const tell of this.moved) tell()
      }).catch(() => {
        if (this.state.store !== store) return
        this.unlit.add(key)
        this.put({})
      }).finally(() => this.lighting.delete(by))
      this.lighting.set(by, going)
      this.looking = going
    }
    return going
  }

  /** As `lightIn`, and once more where the video only took too long, or was put in again meanwhile. */
  private async lightTwice(film: Film, id: string, part: number): Promise<PictureLight> {
    const { store } = this.state
    const was = this.videos.get(id)
    try {
      return await this.lightIn(film, id, part)
    } catch (error) {
      if (this.state.store !== store || this.videos.get(id) === was && !(error instanceof Error && error.message === 'stuck')) throw error
      return this.lightIn(film, id, part)
    }
  }

  /** Whether what `segment` is to light her by could not be looked at. */
  unlitBy({ lights, media }: Segment): boolean {
    const { film } = this
    return !!film && !!lights && media !== undefined && [...this.unlit].some(key => key.startsWith(keyOf(film, media, 0).slice(0, -1)))
  }

  /** Looks once more at what could not be looked at. */
  lightAgain(): void {
    this.unlit.clear()
    this.put({})
    this.light()
  }

  /** The light of `part` of the picture or the video `id` of `film`, of what of it is seen in the frame; throws when it is not there. */
  private async lightIn({ frame }: Film, id: string, part: number): Promise<PictureLight> {
    const page = new OffscreenCanvas(WIDE, HIGH).getContext('2d', { alpha: false, willReadFrequently: true })!
    page.imageSmoothingQuality = 'high'
    // What is seen through it is neither dark nor light.
    page.fillStyle = '#808080'
    const look = ({ width, height }: { width: number, height: number }, draw: (x: number, y: number, width: number, height: number) => void) => {
      page.fillRect(0, 0, WIDE, HIGH)
      const by = width / height / (frame.width / frame.height)
      const [w, h] = [WIDE * Math.max(1, by), HIGH * Math.max(1, 1 / by)]
      draw((WIDE - w) / 2, (HIGH - h) / 2, w, h)
      return lightOf(page.getImageData(0, 0, WIDE, HIGH).data)
    }
    const picture = this.pictures.get(id)
    if (picture) return look(picture, (...at) => page.drawImage(picture, ...at))
    const video = this.videos.get(id)
    if (!video) throw new Error('media-lost')
    const [reel, lights] = [new Reel(video), [] as number[][]]
    try {
      for (const time of timesOf(part, video.seconds)) {
        while (!reel.at(time)) await soon(reel.more())
        const shown = reel.shown!
        lights.push(look(shown, (...at) => shown.draw(page, ...at)))
      }
    } finally {
      reel.dispose()
    }
    return smoothed(lights)
  }

  keep(id: string, loaded: AudioBuffer | ImageBitmap | Video): void {
    if (loaded instanceof AudioBuffer) return void this.sounds.set(id, loaded)
    if (loaded instanceof ImageBitmap) return void this.pictures.set(id, loaded)
    const had = this.videos.get(id)
    // The one there is being shown, unless it could be read no more.
    if (had && !this.state.missing.includes(id)) return loaded.dispose()
    this.videos.set(id, loaded)
    had?.dispose()
  }

  private video({ hash, ext, bytes }: Pick<Media, 'hash' | 'ext' | 'bytes'>): Promise<Video> {
    return Video.open(bytes, (from, length) => this.host.mediaPart(hash, ext, from, length))
  }

  async decode(media: Pick<Media, 'hash' | 'ext' | 'kind' | 'bytes'>): Promise<AudioBuffer | ImageBitmap | Video> {
    if (media.kind === 'video') return this.video(media)
    const bytes = await this.host.mediaBytes(media.hash, media.ext)
    return media.kind === 'sound' ? this.transport.decode(bytes) : createImageBitmap(new Blob([bytes]))
  }

  /** Has `figure` ready for a film, as she is now or as her version `id`. */
  async ready(figure: Figure, name: string, id?: string): Promise<Ready> {
    id ??= current(figure)
    const { anchors, pixelCanvas, layers } = (await this.host.manifest(id)).anime25dPlayback as { anchors?: { groundY?: number }, pixelCanvas: Ready['canvas'], layers?: readonly { role: string, y: number, h: number }[] }
    return {
      figure: { key: figure.key, package: id, name },
      canvas: pixelCanvas,
      stand: typeof anchors?.groundY === 'number' ? { x: 0.5, y: 0.99, size: 0.97 } : standCut(pixelCanvas.height, layers),
    }
  }

  /** Whom the user works on in the film, ready for an action; null when it has none, she could not be loaded, or actions are not for her. */
  async own(): Promise<Ready | null> {
    await this.loaded()
    const [{ figure, stand } = {}, her] = [this.view ?? undefined, this.member(this.who)]
    return figure && figure.kind === undefined && her?.package === figure.package ? { figure, stand: stand!, canvas: her.run.size } : null
  }

  /** Makes `figure` the film's, as she is now or as her version `id`. */
  async setFigure(figure: Figure, name: string, { id, ...asked }: { id?: string, by?: By, read?: number, who?: Who } = {}): Promise<void> {
    const { store } = this.state
    // Whom it is for now: another may be worked on by the time it is ready.
    const more = { who: this.who, ...asked }
    const ready = await this.ready(figure, name, id)
    if (!store || this.state.store !== store) throw new Error('the film was closed')
    await this.putFigure(ready, more)
  }

  /** Puts `ready` in the film beside those who are there, and has the user work on them; gives who that is. */
  async joinFigure(ready: Ready, more: { by?: By, read?: number } = {}): Promise<Who> {
    this.refuseGone(ready)
    const { film } = this
    if (!film) throw new Error('no film is open')
    if (film.action) throw new Error('action-alone')
    this.lost.delete(loadKey(ready.figure)!)
    const { stand, those } = placed(film, ready.stand)
    const had = new Set(everyone(film))
    this.perform([
      ...[...those].map(([who, stand]): Step => (who === undefined ? { do: 'film', set: { stand } } : { do: 'cast', who, set: { stand } })),
      { do: 'join', figure: ready.figure, stand },
    ], 'join', { ...more, said: true })
    const who = everyone(this.film!).find(each => !had.has(each))
    this.workOn(who)
    await this.loaded()
    return who
  }

  /** Takes `who` out of the film, with all they do. */
  leaveFigure(who: Who, more: { by?: By, read?: number } = {}): void {
    const now = this.who
    this.perform([{ do: 'leave', ...(who === undefined ? {} : { who }) }], 'leave', { ...more, said: true })
    if (now === who || (who === undefined && this.who !== now)) this.workOn(undefined)
  }

  /** Puts `ready` in the film in the place of `who`: another figure where it stands well, the same one where she stood. */
  async putFigure(ready: Ready, asked: { by?: By, read?: number, /** Whom the user works on when left out. */ who?: Who } = {}): Promise<void> {
    const { who, ...more } = { who: this.who, ...asked }
    this.refuseGone(ready)
    const { figure: given, stand, canvas } = ready
    const isSame = (had: Film['figure'] | undefined) => Boolean(had && (had.key === given.key || sameFrom(this.fromOf(had), given.from)))
    /** The same one keeps her toggles and her feel, and where she came from. */
    const inPlaceOf = (had: Film['figure'] | undefined) => {
      if (!had || !isSame(had)) return given
      const from = had.from && given.from ? mergeFrom(had.from, given.from) : given.from ?? had.from
      const [before, now] = [had, given].map(({ key }) => this.abilities.get(key)?.toggles)
      const toggles = had.livliv?.toggles
      const livliv = given.livliv ?? (toggles && before && now ? tidyLivLiv({ ...had.livliv, toggles: carriedOver(toggles, before, now) }) : had.livliv)
      return { ...given, ...(from ? { from } : {}), ...(livliv ? { livliv } : {}) }
    }
    if (who !== undefined) {
      const had = this.film && otherOf(this.film, who)
      const other = had && !isSame(had.figure) ? had : null
      const figure = inPlaceOf(had?.figure)
      this.lost.delete(loadKey(figure)!)
      this.perform([{ do: 'cast', who, set: { figure, ...(other ? { stand: { ...other.stand, ...stand, x: other.stand.x } } : {}) } }, ...(other ? this.visitsFrom(who, other.stand, stand) : [])], 'figure', { ...more, said: true })
      return this.loaded()
    }
    this.failed = null
    const { film } = this
    if (film?.action && given.kind) throw new Error('livliv-action')
    const other = !isSame(film?.figure)
    const figure = inPlaceOf(film?.figure)
    const was = this.state.her?.run.size
    // An action's frame is her canvas's shape, which another version of her may have otherwise.
    const reshaped = film?.action && (other || (was && was.width * canvas.height !== was.height * canvas.width))
    const frame = reshaped ? { frame: { ...film.frame, ...frameOf(canvas, film.frame.width) } } : {}
    this.perform([{ do: 'film', set: { figure, ...(other ? { stand: film?.action ? WHOLE : { ...film?.stand, ...stand, ...(film?.others ? { x: film.stand.x } : {}) } } : {}), ...frame } }, ...(other && film?.figure ? this.visitsFrom(undefined, film.stand, stand) : [])], 'figure', { ...more, said: true })
    void this.loadFigure()
    await this.loaded()
  }

  /** Another figure in `who`'s place is not as high or as low in its picture: where they stand each time goes from `had`, how that one stood, to `now`. */
  private visitsFrom(who: Who, had: Film['stand'], now: Film['stand']): Step[] {
    const fine = (value: number, least: number, most: number) => Math.round(Math.max(least, Math.min(most, value)) * 1000) / 1000
    const [high, large] = [(y: number) => fine(y + now.y - had.y, -5, 5), (size: number) => fine(size * now.size / had.size, ...FIGURE_SIZES)]
    return showsOf(this.film!, who).flatMap(({ id, stand, keys }): Step[] => {
      const set: Partial<Segment> = {
        ...(stand ? { stand: { ...stand, y: high(stand.y), size: large(stand.size) } } : {}),
        ...(keys?.y || keys?.size ? { keys: { ...(keys.y ? { y: keys.y.map(each => ({ ...each, value: high(each.value) })) } : {}), ...(keys.size ? { size: keys.size.map(each => ({ ...each, value: large(each.value) })) } : {}) } } : {}),
      }
      return Object.keys(set).length > 0 ? [{ do: 'change', id, set }] : []
    })
  }

  /** The beats of `sound`; null where there are none to be sure of. */
  private listened(sound: AudioBuffer): Promise<Beats | null> {
    this.fits += 1
    this.put({ hearing: true })
    return this.hearing.beatsOf(sound).finally(() => {
      this.fits -= 1
      this.put({ hearing: this.fits > 0 })
    })
  }

  /** What makes the beats known of music in the film that was not listened to yet: one put in before there was this. */
  private async beatSteps(film: Film): Promise<Step[]> {
    const ids = [...new Set(film.segments.filter(({ kind }) => kind === 'backing').map(({ media }) => media!))].filter(id => film.media[id].beats === undefined && this.sounds.has(id))
    return Promise.all(ids.map(async id => ({ do: 'media' as const, id, media: { ...film.media[id], beats: await this.listened(this.sounds.get(id)!) } })))
  }

  /** Looks for the beats of the film's music, where that was not done; gives whether there are any. */
  async findBeats(more: { by?: By, read?: number } = {}): Promise<boolean> {
    const { store } = this.state
    if (!store) throw new Error('no film is open')
    await this.loadMedia()
    const steps = await this.beatSteps(store.film)
    if (this.state.store !== store) throw new Error('the film was closed')
    refuseCut(more.by?.signal)
    if (steps.length > 0) this.perform(steps, 'beats', more)
    return pulseOf(store.film) !== null
  }

  /** Puts the beats of `media` right. What was drafted by them goes by them as they are then, all in one step; the words stay. `behind`: as of `fit`. */
  async mendBeats(media: string, fix: BeatFix, behind?: (id: ReadyScene) => string): Promise<void> {
    const { film } = this
    if (!film) return
    const first: Step[] = [{ do: 'beats', media, fix }]
    const drafted = everyone(film).filter(who => film.segments.some(segment => segment.row === 'her' && segment.who === who && segment.source === 'auto' && !segment.locked))
    if (drafted.length === 0) this.perform(first, 'beats')
    for (const [index, who] of drafted.entries()) await this.fit({ whole: true, mouth: false, captions: false, who, ...(index === 0 ? { first, behind } : {}) })
  }

  /** Clicks the beats while it plays, or no more. */
  tickBeats(on: boolean): void {
    this.put({ ticking: on })
    if (this.state.playing) this.seek(this.tick())
  }

  /**
   * Takes a file in and puts it on the timeline: a sound as the voice or what goes with it, in place of the one
   * there, or as an effect from where the film is looked at; a picture or a video behind her from where the film is looked at, or as `image` only kept, for a scene to draw with. The film is made as long as what is heard.
   */
  async addMedia(path: string, role: 'voice' | 'backing' | 'effect' | 'picture' | 'image', asked: { at?: number, /** Before everyone it lies in the middle, to the film's end. */ row?: 'backdrop' | 'front', by?: By, read?: number, /** Whom the user works on when left out. */ who?: Who } = {}): Promise<{ media: string, segment: string }> {
    const { at, who, row = 'backdrop', ...more } = { who: this.who, ...asked }
    const { store } = this.state
    if (!store) throw new Error('no film is open')
    if (store.film.action?.lines) throw new Error('lines are taken in with their names')
    const kept = await this.host.importMedia(path)
    if (role === 'image' ? kept.kind !== 'picture' : (kept.kind === 'sound') === (role === 'picture')) throw new Error(role === 'picture' || role === 'image' ? 'not-a-picture' : 'not-a-sound')
    const loaded = await this.decode(kept).catch(() => { throw new Error(`not-a-${kept.kind}`) })
    if (this.state.store !== store) {
      if (loaded instanceof Video) loaded.dispose()
      throw new Error('the film was closed')
    }
    if (loaded instanceof AudioBuffer && loaded.duration > LONGEST) throw new Error('too-long')
    const known = Object.values(store.film.media).find(({ hash }) => hash === kept.hash)
    const beats = role === 'backing' && known?.beats === undefined ? await this.listened(loaded as AudioBuffer).catch(() => undefined) : known?.beats
    if (this.state.store !== store) throw new Error('the film was closed')
    const { film } = store
    const had = Object.entries(film.media).find(([, media]) => media.hash === kept.hash)?.[0]
    const id = had ?? this.newMedia()
    const sound = loaded instanceof AudioBuffer ? loaded : null
    const media: Media = { ...kept, ...(sound ? { seconds: Math.round(sound.duration * 1000) / 1000 } : { width: (loaded as ImageBitmap | Video).width, height: (loaded as ImageBitmap | Video).height, ...(loaded instanceof Video ? { seconds: loaded.seconds } : {}) }), ...(beats === undefined ? {} : { beats }) }
    this.keep(id, loaded)
    if (this.state.missing.includes(id)) this.put({ missing: this.state.missing.filter(each => each !== id) })
    this.unlit.clear()
    const steps: Step[] = had && known?.beats === beats ? [] : [{ do: 'media', id, media }]
    if (role === 'image') {
      if (steps.length > 0) this.perform(steps, 'picture', { ...more, said: true })
      return { media: id, segment: '' }
    }
    if (role === 'picture') {
      const now = Math.max(0, Math.min(at ?? this.time, film.seconds - 0.1))
      const after = film.segments.filter(each => row === 'backdrop' && each.row === row && each.start > now + 0.05).map(({ start }) => start)
      const until = Math.min(film.seconds, ...after)
      const segment = { row, kind: kept.kind as 'picture' | 'video', start: now, duration: until - now, media: id, ...(row === 'front' ? { place: firstPlace({ ...film, media: { [id]: media } }, id) } : {}) }
      steps.push({ do: 'add', segment: { ...segment, ...layerOver(film, segment) } })
    } else if (role === 'effect') {
      // Where nothing says how long the film is, it goes on for as long as that is heard.
      const ends = film.action || film.segments.some(isTune) ? film.seconds : LONGEST
      if (at !== undefined && at > ends - 0.1) throw new Error('after-end')
      const start = Math.max(0, at ?? Math.min(this.time, film.seconds - 0.1))
      const long = Math.max(SHORTEST, Math.round(sound!.duration * 1000) / 1000)
      const seconds = lengthFor(film, start + long)
      if (seconds > film.seconds) steps.push({ do: 'film', set: { seconds } })
      steps.push({ do: 'add', segment: { row: 'sound', kind: role, start, duration: Math.max(SHORTEST, Math.min(long, seconds - start)), media: id } })
    } else {
      // Each has a voice of their own.
      const whose = role === 'voice' ? who : undefined
      const goes = (each: Film['segments'][number]) => each.row === 'sound' && each.kind === role && each.who === whose
      const others = film.segments.filter(each => isTune(each) && !goes(each))
      for (const each of film.segments) if (goes(each)) steps.push({ do: 'remove', id: each.id })
      steps.push({ do: 'add', segment: { row: 'sound', kind: role, start: 0, duration: Math.max(0.05, sound!.duration), media: id, ...(whose === undefined ? {} : { who: whose }) } })
      steps.push({ do: 'film', set: { seconds: Math.max(0.5, Math.round(sound!.duration * 1000) / 1000, ...others.map(endOf)) } })
    }
    this.perform(steps, role, { ...more, said: true })
    // Not one that only ends sooner for it.
    return { media: id, segment: store.film.segments.find(({ id }) => film.segments.every(had => had.id !== id))?.id ?? '' }
  }

  /**
   * Reads the face in the video at `path` and has her do what it does, from where the film is looked at or from `at`:
   * over what was recorded there before. The video is not taken in. A film in which nothing is heard is made as long
   * as it takes. In dialogue it is the line's that is looked at. Gives what came of it: `seconds`, how much of it there was
   * room for, and `unseen`, for how long of that no face was found.
   */
  async addPerformance(path: string, asked: { at?: number, by?: By, read?: number, onShare?: (share: number) => void, /** Whom the user works on when left out. */ who?: Who } = {}): Promise<{ segment: string, recording: Recording, seconds: number, unseen: number }> {
    const { store } = this.state
    if (!store) throw new Error('no film is open')
    if (this.state.reading) throw new Error('reading-busy')
    const { at, onShare, who, ...more } = { who: this.who, ...asked }
    /** Who that is: their name may be another's by the time it is read. */
    const seed = () => (everyone(store.film).includes(who) ? filmOf(store.film, who).seed : null)
    const whose = seed()
    const looked = this.time
    // Refused before it is read, which takes its time.
    beginningIn(store.film, looked, at)
    const stopping = new AbortController()
    const stop = () => stopping.abort()
    more.by?.signal?.addEventListener('abort', stop, { once: true })
    if (more.by?.signal?.aborted) stop()
    this.put({ reading: { share: 0, stop } })
    let recording: Recording
    try {
      const { name, bytes } = await this.host.lookAtVideo(path)
      const { seen, seconds } = await this.face(bytes, (from, length) => this.host.videoPart(path, from, length), {
        signal: stopping.signal,
        onShare: share => {
          onShare?.(share)
          this.put({ reading: { share, stop } })
        },
      })
      recording = recordingOf(seen, seconds, name)
    } finally {
      more.by?.signal?.removeEventListener('abort', stop)
      this.put({ reading: null })
    }
    if (this.state.store !== store) throw new Error('the film was closed')
    if (seed() !== whose) throw new Error('figure-left')
    const { film } = store
    const { start, ends, grows } = beginningIn(film, looked, at)
    const longer = grows && start + recording.seconds > film.seconds ? Math.min(LONGEST, Math.ceil((start + recording.seconds) * 10 - 1e-6) / 10) : null
    const id = newRecording(film)
    const made = { row: 'her' as const, part: 'performance' as const, kind: 'recorded', recording: id, start, duration: Math.max(SHORTEST, Math.min(recording.seconds, (longer ?? ends) - start)), ...(who === undefined ? {} : { who }) }
    this.perform([
      ...(longer === null ? [] : [{ do: 'film' as const, set: { seconds: longer } }]),
      { do: 'recording', id, recording },
      ...roomFor(film, { ...made, id: '', amount: 1, source: 'hand' }),
      { do: 'add', segment: made },
    ], 'performance', { ...more, said: true })
    const here = (recording.curves.here ?? []).slice(0, Math.ceil(made.duration * RECORDED_RATE))
    return { segment: store.film.segments.find(({ recording }) => recording === id)!.id, recording, seconds: made.duration, unseen: tidy(here.filter(value => value < 500).length / RECORDED_RATE) }
  }

  /** An id for another sound or picture, which none had since the film was opened. */
  newMedia(): string {
    let number = Object.keys(this.film!.media).length + 1
    while (this.named.has(`m${number}`)) number += 1
    this.named.add(`m${number}`)
    return `m${number}`
  }

  /** How many times another time was asked for. */
  sought = 0

  /** Looks at `time`; what is heard goes on from there. */
  seek(time: number): void {
    const to = tidy(Math.max(0, Math.min(this.film?.seconds ?? 0, time)))
    if (Math.abs(to - this.time) > 0.001) this.sought += 1
    this.time = to
    if (this.state.playing) this.play().catch(this.onError)
    for (const tell of this.moved) tell()
  }

  /** `until`: it stops there, before the film's end. */
  async play(until: number | null = null): Promise<void> {
    const film = this.seen
    if (!film) return
    this.until = until !== null && until > this.time ? until : null
    if (this.time >= film.seconds - 0.02) this.time = 0
    this.transport.stop()
    const turn = ++this.turn
    if (!this.state.playing) this.put({ playing: true })
    if (this.interrupted) {
      this.revive(true)
      await this.loaded()
      if (turn !== this.turn) return
    }
    const run = this.state.her?.run
    const began = performance.now()
    // Heard and seen begin together: she is brought there first, and whoever is there with her.
    for (const one of run ? onStage(film, run, this.time) : []) {
      one.run.setFilm(one.film)
      const go = () => {
        try {
          return one.run.go(this.time, 12, film.others !== undefined)
        } catch (error) {
          // Nothing is heard then: it does not seem to play.
          this.pause()
          throw error
        }
      }
      while (!go()) {
        await breathe()
        if (turn !== this.turn) return
        if (!this.state.readying && performance.now() - began > 200) this.put({ readying: true })
      }
    }
    if (this.state.readying) this.put({ readying: false })
    const ticks = this.state.ticking ? pulseOf(film) : null
    const opens = new Set(ticks?.bars.map(({ start }) => start))
    await this.transport.play(film, this.sounds, this.time, ticks?.beats.map(time => ({ time, opens: opens.has(time) })))
    if (turn !== this.turn) this.transport.stop()
  }
  private turn = 0
  private until: number | null = null

  pause(): void {
    const now = this.transport.time
    if (now !== null) this.time = tidy(this.film && loops(this.film) ? once(this.film, now) : Math.min(now, this.film?.seconds ?? now))
    this.turn += 1
    this.transport.stop()
    if (this.state.playing) this.put({ playing: false, readying: false })
  }

  /** Puts a caption where the film is looked at, or after the one that is there; gives which. */
  addCaption(text: string): string {
    const { film } = this
    if (!film) throw new Error('no film is open')
    const captions = film.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start)
    let start = Math.min(this.time, film.seconds - 0.5)
    for (const each of captions) if (each.start <= start + 0.05 && endOf(each) > start) start = endOf(each)
    start = Math.max(0, Math.min(start, film.seconds - 0.5))
    const next = captions.find(each => each.start > start - 0.001)?.start ?? film.seconds
    const asked = { row: 'caption' as const, kind: 'line', start, duration: Math.max(0.5, Math.min(2.5, next - start)), text }
    this.perform([{ do: 'add', segment: asked }, ...roomFor(film, { ...asked, id: '', amount: 1, source: 'hand' })], 'caption')
    if (!this.state.playing && (this.time < start || this.time > start + asked.duration)) this.seek(start + 0.2)
    return this.film!.segments.find(({ id }) => film.segments.every(had => had.id !== id))!.id
  }

  /** Puts a text in the picture where the film is looked at, before everyone; gives which. */
  addText(text: string, row: 'front' | 'backdrop' = 'front'): string {
    const { film } = this
    if (!film) throw new Error('no film is open')
    const start = Math.max(0, Math.min(this.time, film.seconds - 0.5))
    const segment = { row, kind: 'text', start, duration: Math.min(4, film.seconds - start), text, place: { x: 0.5, y: 0.5, size: TEXT_SIZE } }
    const [id] = this.perform([{ do: 'add', segment: { ...segment, ...layerOver(film, segment) } }], 'text')
    return id
  }

  /** Where the film is now, as it is heard; at its end it stops, or goes round. */
  tick(): number {
    const now = this.transport.time
    if (now === null) return this.time
    if (this.film && loops(this.film)) return this.time = once(this.film, now)
    this.time = now
    const end = Math.min(this.film?.seconds ?? 0, this.until ?? Infinity)
    if (now >= end) {
      this.pause()
      this.time = end
    }
    return this.time
  }

  /**
   * Fits the mouth to the voice and the words, and with `whole` makes the first draft of all she does too. What was
   * locked or placed by hand stays. `settings`: how the draft is made from now on. `first`: done before it, in the same step. `read`: nothing is done when
   * others changed the film since. One at a time: asked for while another goes on, it is done after it, for the words
   * there are then. Gives how many mouth shapes there are, whether it went by the words or by the sound alone, and
   * how many captions there are, where they were made: `captions` true for them too, false for none; left out, a film that never had any
   * gets them, and one that has them gets them again. `shots` likewise; left out, they are made with a whole draft,
   * unless all were taken out before. A film that is to have none keeps to it. With music whose beats are found, she
   * and the shots go by them too; with that alone, by nothing else.
   */
  fit(ask: { whole: boolean, mouth?: boolean, captions?: boolean, shots?: boolean, settings?: Film['draft'], first?: readonly Step[], by?: By, read?: number, from?: number, to?: number, /** Of dialogue, these lines alone. */ lines?: readonly string[], /** With a whole draft, a backdrop for each part of the song too, called so, unless there is one or they were taken out. */ behind?: (id: ReadyScene) => string, /** For this one; whom the user works on when left out. */ who?: Who }): Promise<Fitted> {
    const { store } = this.state
    if (!('who' in ask)) ask = { ...ask, who: ask.by ? undefined : this.who }
    if (!store) return Promise.reject(new Error('no film is open'))
    this.fits += 1
    this.put({ hearing: true })
    const next = this.fitted.then(() => this.fitNow(store, ask)).finally(() => {
      this.fits -= 1
      this.put({ hearing: this.fits > 0 })
    })
    this.fitted = next.catch(() => {})
    return next
  }
  private fitted: Promise<unknown> = Promise.resolve()
  private fits = 0

  private async fitNow(store: FilmStore, ask: Parameters<Bench['fit']>[0]): Promise<Fitted> {
    const { whole, mouth = true, captions, shots, settings: wanted, first = [], by = HAND, read, from, to, who, behind } = ask
    const go = () => {
      if (this.state.store !== store) throw new Error('the film was closed')
      refuseCut(by.signal)
      if (read !== undefined) store.refuseStale(read, by)
    }
    go()
    await this.loadMedia()
    const film = filmOf(store.film, who)
    if (film.action?.lines) return fitLines(this, store, go, ask)
    // One who goes by the first's voice has no captions and no words of their own.
    const heeds = who === undefined || film.segments.some(segment => segment.kind === 'voice' && segment.who === who)
    const heard = [...(whole || shots ? await this.beatSteps(film).catch(() => []) : []), ...first]
    const words = film.words && film.words.text.trim() !== '' ? await saidOf(this.host, film.words, linesOf(film.words.text)) : null
    const byWords = words !== null && words.said.some(({ sound }) => sound !== '_')
    const told = await this.hearing.hear(film, this.sounds, { said: byWords ? words.said : null, lines: words?.lines ?? [], mouth, captions: captions ?? true })
    const ready = whole && behind && from === undefined && to === undefined ? await behindOf((who === undefined && wanted ? wanted : wholeFilm(film).draft)?.take ?? 0, behind) : null
    const timed = words?.lines.some(({ at }) => at !== undefined) ?? false
    go()
    const now = filmOf(store.film, who)
    const pulse = pulseOf(done(now, heard, 'auto'))
    const musicOnly = !told && !timed
    // One that cannot be read is no film without a voice: what was made by it stays.
    if (musicOnly && film.segments.some(({ kind, media }) => kind === 'voice' && this.state.missing.includes(media!))) throw new Error('media-lost')
    if (musicOnly && !(pulse && (whole || shots))) throw new Error(film.segments.some(({ kind }) => kind === 'backing') ? 'backing-only' : 'no-voice')
    const { mouth: row, lines } = told ?? (musicOnly ? { mouth: [], lines: [] } : mouthByTimes(words!.said, words!.lines, film.seconds))
    const said = told ? told.phrases : musicOnly ? [] : timedOf(words!.lines, film.seconds).map(({ at, until }) => ({ start: at, end: Math.min(until, at + LINE) - 0.2, loud: 0 })).filter(({ start, end }) => end > start)
    const spoken = pulse ? withMusic(said, pulse, now.seconds) : said
    const steps: Step[] = [...heard]
    const range = { ...(who === undefined ? {} : { who }), ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }
    if (mouth && !musicOnly) {
      // Where a shape was put by hand there is no room for another.
      const own = now.segments.filter(each => each.row === 'mouth' && (each.locked || each.source !== 'auto'))
      const free = row.filter(each => own.every(other => each.start + each.duration <= other.start + 0.01 || each.start >= endOf(other) - 0.01))
      steps.push({ do: 'redo', rows: ['mouth'], segments: free, ...range })
    }
    const had = now.segments.some(segment => segment.row === 'caption' && segment.who === who)
    const makes = heeds && (captions ?? (had || (!now.captions?.out && words !== null)))
    if (makes && !musicOnly) {
      const free = captionsAmong(captionsOf(words?.lines ?? [], lines, now.seconds), now.segments.filter(segment => segment.row !== 'caption' || segment.who === who || segment.locked || segment.source !== 'auto'), from, to, now)
      if (had || free.length > 0) steps.push({ do: 'redo', rows: ['caption'], segments: free, ...range, all: true })
    }
    const settings = wanted ?? now.draft ?? { lively: 1, take: 0 }
    const seed = now.seed + settings.take * 7919
    let drafted: readonly Asked[] | null = null
    let shown: readonly Asked[] = shotsOf(now)
    let hers: readonly Asked[] = now.segments.filter(({ row }) => row === 'her')
    if (whole) {
      if (wanted) steps.push(who === undefined ? { do: 'film', set: { draft: wanted } } : { do: 'cast', who, set: { draft: wanted } })
      const gestures = this.member(who)?.gestures ?? { L: [], R: [] }
      const own = now.segments.filter(each => each.row === 'her' && (each.locked || each.source !== 'auto'))
      const all = draft(spoken, { seconds: now.seconds, seed, lively: settings.lively, gestures, pulse })
      // Not what there is nothing for in her; nor over what was put there: the same part of her does one thing at a time.
      const free = all.filter(each => !whyNot(now, this.member(who), each) && own.every(other => other.part !== each.part || goesAlong(other) || each.start + each.duration <= other.start || each.start >= endOf(other)))
      drafted = free
      hers = [...own, ...free]
    }
    const her = this.member(who)
    if ((shots ?? (whole && !now.noShots && who === undefined)) && her) {
      const all = draftShots(spoken, {
        seconds: now.seconds, seed, lively: settings.lively, framings: framingsOf({ ...now, stand: standsMost(now) }, her.run), wide: now.frame.width > now.frame.height * 1.3,
        pulse,
        lands: shot => landsIn(now, her.run, { ...shot, ...(who === undefined ? {} : { who }) } as Segment),
        hands: hers.filter(({ part }) => part === 'gesture').map(({ start, duration }) => ({ start, end: start + duration })),
      })
      const theirs = who === undefined ? inTurns(all, this.seenIn(now, who, mouth && !musicOnly ? row : null)) : all.map(shot => ({ ...shot, who }))
      const free = shotsAmong(apart(theirs, shot => this.cutsOthers(now, shot)), now, from, to)
      steps.push({ do: 'redo', rows: ['camera'], segments: free, ...range, all: true })
      shown = [...shotsOf(now).filter(({ locked, source, start }) => locked || source !== 'auto' || start < (from ?? 0) || start >= (to ?? Infinity)), ...free]
    } else if (whole && shots !== false && who !== undefined && from === undefined && to === undefined && !now.segments.some(({ row, source }) => row === 'her' && source === 'auto')) {
      // Their first draft, put in after the shots were laid out: those made by themselves were all of the others.
      const all = shotsOf(now)
      const own = all.filter(({ locked, source }) => !locked && source === 'auto')
      if (own.length > 0 && !all.some(shot => shot.kind !== 'whole' && shot.who === who)) {
        const shared = apart(inTurns(own.map(({ id, source, locked, ...shot }) => shot as Asked), this.seenIn(now, who, mouth && !musicOnly ? row : null)), shot => this.cutsOthers(now, shot))
        steps.push({ do: 'redo', rows: ['camera'], segments: shotsAmong(shared, now), all: true })
        shown = [...all.filter(shot => !own.includes(shot)), ...shared]
      }
    }
    const all = wholeFilm(now)
    if (ready && mayStand(all)) steps.push(...behindParts(all, songParts(pulse, all.seconds), twoHues(everyone(all).map(one => this.huesOf(one))), ready))
    if (drafted) steps.push({ do: 'redo', rows: ['her'], segments: pulse && her ? calmed(drafted, now, her.run, shown) : drafted, ...range })
    // Said, so that one that got none is not taken for one drafted before there were shots.
    if (whole && who === undefined && shotsOf(now).length === 0 && !now.noShots) steps.push({ do: 'film', set: { noShots: shots === false } })
    this.perform(steps, first.length > 0 ? 'beats' : whole ? 'draft' : mouth ? 'mouth' : shots ? 'shots' : 'captions', { by, auto: true, said: true })
    return { mouth: row.length, byWords, musicOnly, shots: shotsOf(store.film).length, captions: makes ? store.film.segments.filter(segment => segment.row === 'caption' && segment.who === who).length : 0 }
  }

  /** Whether `shot` of the film `now` is one's view of would have another only in part. */
  cutsOthers(now: Film, shot: Asked): boolean {
    const her = this.state.her?.run
    return !!her && cutsOthers(now, her, shot as Segment)
  }

  /** Those in the film `now` is one's view of who do something in it, `who` with the mouth `row` where it is being made anew: for whose shots it is to be. */
  private seenIn(now: Film, who: Who, row: readonly Asked[] | null): Seen[] {
    const film = wholeFilm(now)
    return everyone(film).flatMap((one): Seen[] => {
      const her = this.member(one)
      const own = filmOf(film, one)
      if (!her || (one !== who && !own.segments.some(({ row }) => row === 'her' || row === 'mouth'))) return []
      const mouth: readonly Pick<Asked, 'start' | 'duration'>[] = one === who && row ? row : own.segments.filter(({ row }) => row === 'mouth')
      return [{
        who: one,
        framings: framingsOf({ ...own, stand: standsMost(own) }, her.run),
        sings: (from, to) => mouth.reduce((sum, { start, duration }) => sum + Math.max(0, Math.min(to, start + duration) - Math.max(from, start)), 0),
        there: (from, to) => seenOf(film, one, from + 0.01) > 0.5 && seenOf(film, one, (from + to) / 2) > 0.99 && seenOf(film, one, to - 0.01) > 0.5,
        lands: shot => landsIn(own, her.run, { ...shot, who: one } as Segment),
      }]
    })
  }

  /** The colours `who` is mostly in, as they stand there. */
  private huesOf(who: Who): ReturnType<typeof huesOf> {
    const canvas = this.member(who)?.run.canvas
    if (!canvas?.width) return []
    const size = { width: Math.max(1, Math.round(120 * canvas.width / canvas.height)), height: 120 }
    const context = Object.assign(document.createElement('canvas'), size).getContext('2d', { willReadFrequently: true })
    if (!context) return []
    context.drawImage(canvas, 0, 0, size.width, size.height)
    return huesOf(context.getImageData(0, 0, size.width, size.height).data)
  }

  /** The part of the frame she takes up, about, with some room to move; all of it while she is not there. */
  room(film: Film): Box {
    const whole = { x: 0, y: 0, width: film.frame.width, height: film.frame.height }
    const canvas = this.state.her?.run.canvas
    if (!canvas) return whole
    const size = { width: Math.max(1, Math.round(160 * canvas.width / canvas.height)), height: 160 }
    const context = Object.assign(document.createElement('canvas'), size).getContext('2d', { willReadFrequently: true })!
    context.drawImage(canvas, 0, 0, size.width, size.height)
    const box = boundsOf(context.getImageData(0, 0, size.width, size.height).data, size)
    if (!box) return whole
    const place = placeOf(film, canvas)
    const [scale, spare] = [place.height / size.height, 0.01 * whole.height]
    const [left, top] = [Math.max(0, place.x + box.x * scale - spare), Math.max(0, place.y + box.y * scale - spare)]
    const [right, bottom] = [Math.min(whole.width, place.x + (box.x + box.width) * scale + spare), Math.min(whole.height, place.y + (box.y + box.height) * scale + spare)]
    return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : whole
  }

  /** How often a second film `id` was seen before it was made a sheet, and what that made of it. */
  private wasFrames: { id: string, fps: number, made: number } | null = null

  /** The frames a second action `film` is to have once it is written as a sheet, few enough to go on one; or, as frames again, as it had before. `only`: it is asked, and not done. */
  rateAs(film: Film, sheet: boolean, only = false): number {
    const { id, frame } = film
    const was = this.wasFrames
    const back = was?.id === id && was.made === frame.fps && !wrongAction({ ...film, frame: { ...frame, fps: was.fps } }) ? was.fps : frame.fps
    const fps = sheet ? rateFor(this.room(film), film.seconds, RATES, frame.fps) : back
    if (!only) this.wasFrames = sheet ? { id, fps: frame.fps, made: fps } : null
    return fps
  }

  /** How large the frames of `film` can be for all that go on its sheets, those in `beside` too. */
  drawnAt(film: Film, beside: readonly Film[]): { width: number, height: number } {
    return fitting(film.frame, [{ count: Math.max(framesOf(film), ...beside.map(framesOf)), box: this.room(film) }])
  }

  /** The user's other actions of the figure that is open. */
  async others(): Promise<FilmKept[]> {
    const { film } = this
    const figure = this.view?.figure
    const all = (await this.list()).filter(({ id, action, lines }) => action && !lines && id !== film?.id)
    const read = await Promise.all(all.map(({ id }) => this.host.readFilm(id).then(readFilm).catch(() => null)))
    return all.filter((_, index) => read[index]?.lost === 0 && read[index]!.film.figure?.key === figure?.key)
  }

  /** The user's own action `id`, whole, where it is of the figure `key`. */
  async ownAction(id: string, key: string | undefined): Promise<Film> {
    const read = readFilm(await this.host.readFilm(id))
    if (!read?.film.action || read.film.action.lines || read.lost > 0 || read.film.figure?.key !== key) throw new Error('not-a-film')
    return read.film
  }

  /** Puts the user's own action `id`, one of `others`, in the film where it is looked at; gives its segments there. */
  async putAction(id: string): Promise<string[]> {
    const { film } = this
    const action = await this.ownAction(id, this.view?.figure?.key)
    if (!film || this.film?.id !== film.id) throw new Error('the film was closed')
    // It may have been changed meanwhile.
    const now = this.view!
    if (action.figure?.key !== now.figure?.key) throw new Error('not-a-film')
    const { steps, ids, start } = putIn(now, action, this.time, this.who, idsOf(this.film))
    this.perform(steps, 'add')
    if (!this.state.playing) this.seek(start)
    return ids
  }

  /** The actions that `film` names to go with it, with her seen as she is in it. One that is gone, is of another figure or cannot be read whole is an error. */
  async besides(film: Film): Promise<Film[]> {
    const all: Film[] = []
    for (const name of film.action!.with ?? []) {
      const ready = readyAction(name)
      if (ready) {
        all.push(likeThat(film, ready))
        continue
      }
      if (name === film.id) continue
      const own = await this.host.readFilm(name).then(readFilm).catch(() => null)
      if (!own?.film.action || own.film.action.lines || own.lost > 0 || own.film.figure?.key !== film.figure?.key) throw new Error('action-lost')
      all.push(seenAs(film, own.film))
    }
    return all
  }

  /** Told when an export begins: only so many can be drawn at a time, and what is not needed then makes room. */
  onExport: () => void = () => {}

  /** Writes the film as an MP4 in `dir`, an action as a folder of its frames or sheets there; gives where, and what the sheets are. A film is as large and so on as `as` says, and only `part` of it is written; `alone`: only what is heard. Aborting `signal` stops it, as its own `stop` does. */
  async export(dir: string, name: string, { as, part, pictures, alone, signal }: { as?: Written, part?: Stretch, pictures?: Pictures, alone?: boolean, signal?: AbortSignal } = {}): Promise<{ path: string, paths?: readonly string[], sheets?: readonly Sheet[] }> {
    const { film } = this
    if (!film || this.state.exporting) throw new Error('busy')
    const stopping = new AbortController()
    const stop = () => stopping.abort()
    if (signal?.aborted) stop()
    signal?.addEventListener('abort', stop)
    this.put({ exporting: { share: 0, stop } })
    this.onExport()
    let run: Run | null = null
    const videos = new Map<string, Video>()
    const backdrops = new Backdrops(this.pictures, videos, media => this.lose(film, media), new Scenes(this, { needed: true, patient: true, whole: true }))
    try {
      this.pause()
      await Promise.all([this.loaded(), this.loadMedia()])
      if (alone) {
        if (film.segments.some(({ row, media }) => row === 'sound' && this.state.missing.includes(media!))) throw new Error('media-lost')
        return { path: await exportSound({ host: this.host, film, part, sounds: new Map(this.sounds), dir, name, signal: stopping.signal, onProgress: share => this.put({ exporting: { share, stop } }) }) }
      }
      if (film.segments.some(segment => mediaOf(segment).some(id => this.state.missing.includes(id)))) throw new Error('media-lost')
      await this.lit(film, { needed: true, signal: stopping.signal }).catch((error: unknown) => { throw stopping.signal.aborted ? new Error('stopped') : error })
      const { her } = this.state
      if (film.figure && loadKey(her) === loadKey(film.figure)) run = await her!.make(film.stand.size * film.frame.height)
      else if (film.figure) throw new Error('figure-not-ready')
      if (run && film.others) {
        const cast = new Map<Who, Run>([[undefined, run]])
        run.cast = cast
        for (const { id, figure, stand } of film.others) {
          const other = this.member(id)
          if (loadKey(other) !== loadKey(figure)) throw new Error('figure-not-ready')
          const one = await other!.make(stand.size * film.frame.height)
          one.cast = cast
          cast.set(id, one)
        }
      }
      const more = { host: this.host, film, dir, name, signal: stopping.signal, onProgress: (share: number) => this.put({ exporting: { share, stop } }) }
      if (film.action) {
        if (!run) throw new Error('figure-not-ready')
        if (film.action.lines) {
          const lines = writtenLines(film)
          if (lines.length === 0) throw new Error('no-lines')
          const [films, beside] = [lines.map(({ part }) => part), linesFile(film, lines)]
          if (film.action.lines.writes === 'cues') return { path: await exportMouths({ ...more, beside, run }) }
          if (film.action.lines.writes === 'sheet') return await exportSheet({ ...more, films, beside, run })
          return { path: await exportFrames({ ...more, films, beside, run }) }
        }
        if (film.action.sheet) return await exportSheet({ ...more, films: [film, ...await this.besides(film)], run })
        return { path: await exportFrames({ ...more, films: [film], run }) }
      }
      for (const media of new Set(film.segments.flatMap(({ kind, media }) => (kind === 'video' ? media! : [])))) videos.set(media, await this.video(film.media[media]).catch(() => { throw new Error('media-lost') }))
      if (pictures) {
        const { side, fps } = as ?? asItIs(film)
        const paths = await exportPictures({ ...more, as: pictures, fps, size: sizedTo(film.frame, pictures.what === 'picture' ? side : Math.min(side, 720)), run, backdrops })
        return { path: paths[0], paths }
      }
      return { path: await exportFilm({ ...more, as: as ?? asItIs(film), part, run, backdrops, sounds: new Map(this.sounds) }) }
    } finally {
      backdrops.dispose()
      for (const video of videos.values()) video.dispose()
      signal?.removeEventListener('abort', stop)
      for (const one of run?.cast?.values() ?? [run]) one?.dispose()
      this.put({ exporting: null })
    }
  }

  dispose(): void {
    this.write().catch(() => {})
    this.unwatch?.()
    this.transport.dispose()
    this.hearing.dispose()
    this.backdrops.dispose()
    for (const video of this.videos.values()) video.dispose()
    for (const her of [this.state.her, ...this.state.others.values()]) her?.run.dispose()
  }
}
