// The studio's tools for an AI of the user's (src-tauri/src/tools.json, mcp.rs): each call done on
// the same bench as the page's own buttons, by the same steps, and answered in plain data. What it
// says is for the AI to read, in English; the page's words are in copy.ts.

import type { Quality } from './written.ts'
import type { Playback } from '../edits.ts'
import type { FigureDesk } from '../figureDesk.ts'
import type { AgentAnswer, AgentCall, Figure, StudioHost } from '../host.ts'
import type { SiteState } from '../site.ts'
import type { Bench } from './bench.ts'
import type { Step } from './commands.ts'
import type { Film, Part, Row, Segment } from './document.ts'
import { framingsOf } from './camera.ts'
import type { FilmStore, By } from './filmStore.ts'
import type { Schema } from './schema.ts'
import tools from '../../src-tauri/src/tools.json' with { type: 'json' }
import { canGesture, gesturesOf } from '../looking.ts'
import { asWanted, sidesFor, sizedTo } from './written.ts'
import { refuseCut } from './bench.ts'
import { nameOfClient } from './agentDesk.ts'
import { AgentFigure, takeable } from './agentFigure.ts'
import type { Asking, Exporting, Managing } from './agentLibrary.ts'
import { AgentLibrary } from './agentLibrary.ts'
import { Looker } from './agentLook.ts'
import { done, Refused, touchedBetween } from './commands.ts'
import { endOf, KINDS, laneOf, newId } from './document.ts'
import { loops } from './loop.ts'
import type { BeatFix } from './pulse.ts'
import { perMinute, pulseOf } from './pulse.ts'
import { Conflict } from './filmStore.ts'
import { framesOf } from './exportFrames.ts'
import { roomFor } from './room.ts'
import { around } from './shots.ts'
import { readingsOf, readLines } from './hearing.ts'
import { NotDone, refuseElsewhere } from './notDone.ts'
import { BLANK, readyAction } from './readyActions.ts'
import { DIALOGUE, lineAt, linesIn, withoutLine } from './lines.ts'
import { readLinesAs, sayAll, takeLines } from './lineWork.ts'
import type { Sheet } from './sheet.ts'
import { FOR_GODOT } from './sheet.ts'
import { languageOf, linesOf } from './speech.ts'
import { against } from './schema.ts'

const SCHEMAS = new Map(tools.tools.map(({ name, inputSchema }) => [name, inputSchema as unknown as Schema]))
/** Those that wait for the user to let go of what is under the pointer. */
const CHANGING = ['open_project', 'edit_timeline', 'add_media', 'draft_timeline', 'fit_mouth', 'ask_user']

/** Jobs an AI can end. */
const STOPPABLE = ['export', 'check', 'export_figure', 'ask_user']

/** Why one ended that the AI ended itself; else it was the user who cut it off. */
const CANCELLED = 'cancelled'

/** A call that takes longer (ms) goes on as a job; so long is one waited for at a time. */
const AT_ONCE = 20_000
const WAITED = 25_000
const HELD = 10_000
const HOW_LINES = 'path is a folder: lines.json tells what there is, by the voice files’ names; cues has for each line when its mouth has which shape (Rhubarb Lip Sync’s JSON, with shape and amount beside).'
const MOST_SEGMENTS = 300
const MOST_LINES = 200
const MOST_FILMS = 500
const MOST_BARS = 120
const MOST_FOUND = 40
/** A hand is out of sight so long (s) after its gesture's end. */
const LOWERED = 0.5
const MOVING = 'The user is moving something just now. Try again in a few seconds.'

/** What the bench and the shell say went wrong, for an AI. */
const REASONS: Record<string, [string, string]> = {
  busy: ['busy', 'The studio is exporting. Wait for that (get_project lists the jobs) and try again.'],
  cut: ['off', 'The user has disconnected AIs in the studio. Do not go on.'],
  'no-film': ['cannot_do', 'No film is open. Open or begin one with open_project.'],
  'film-changed': ['busy', 'The user opened another film meanwhile. Read the project again.'],
  'the film was closed': ['busy', 'The user opened another film meanwhile. Read the project again.'],
  'the figure was deleted': ['not_found', 'The user has deleted this figure. Read what there is with get_project.'],
  'no-figure': ['cannot_do', 'The film has no figure. Put one in with open_project.'],
  'figure-not-ready': ['cannot_do', 'The film’s figure could not be loaded. Put one in with open_project.'],
  'no-voice': ['cannot_do', 'There is no voice, and the words have no times. Put in the voice with add_media.'],
  'backing-only': ['cannot_do', 'There is only backing, and nothing for the mouth to go by (draft_timeline moves her to its beat, when it has one that can be heard). Ask the user for the voice by itself, or for lyrics with times (LRC).'],
  'not-a-sound': ['bad_value', 'This file is no sound that can be read.'],
  'not-a-picture': ['bad_value', 'This file is no picture that can be read.'],
  'not-a-video': ['bad_value', 'This computer cannot decode this video. H.264 in an MP4 usually can be.'],
  'media-missing': ['not_found', 'There is no such file, or it may not be read.'],
  'media-path': ['bad_value', 'path must be the whole path of a file on this computer.'],
  'media-kind': ['bad_value', 'Not a kind of file that is taken. Sounds: wav, mp3, m4a, aac, flac, ogg, opus. Pictures: png, jpg, webp. Videos: mp4, mov, m4v, webm, mkv.'],
  'media-large': ['bad_value', 'The file is larger than 1 GB.'],
  'media-lost': ['cannot_do', 'A sound, picture or video on the timeline cannot be read (get_project: missing). Put it in again or take its segment away.'],
  'action-lost': ['not_found', 'action.with names something that is neither a ready action nor one of the user’s own actions of this same figure that can be read whole. Set it again.'],
  'sheet-full': ['cannot_do', 'These are too many frames for one picture. Set a lower frame.fps or fewer seconds.'],
  'no-lines': ['cannot_do', 'There is no line of dialogue there. Put the voices in with add_media, as voice.'],
  'lines-busy': ['busy', 'Other voices are being taken in. Try again in a few seconds.'],
  'table-astray': ['bad_value', 'It cannot be told which row is of which line: no cell is the name of a line, and there are not as many rows as lines. get_project lists the lines. Nothing was done.'],
  'too-long': ['bad_value', 'The sound is longer than 20 minutes, the longest a film can be.'],
  'not-a-film': ['cannot_do', 'This film cannot be read.'],
  'film-newer': ['needs_update', 'This film was made with a newer studio. Ask the user to update.'],
  'no-encoder': ['cannot_do', 'This computer cannot make an MP4.'],
  'no-sound-encoder': ['cannot_do', 'This computer’s system cannot make an MP4 with sound. Ask the user to update it.'],
  'draft-not-kept': ['cannot_do', 'There is no room on this computer to keep what is unsaved on the figure that is open. Ask the user to save it or discard it first.'],
  'figure-closed': ['busy', 'The user opened another figure meanwhile. get_project tells which (figure_open).'],
  'no-master': ['cannot_do', 'This package does not say what it was made from: her pictures cannot be drawn over.'],
  'no-image-service': ['cannot_do', 'The user has connected no image service, so nothing can be drawn by words. They can connect one in the studio’s settings; or draw over the layer yourself: export_figure, then redraw.'],
  'site-changed': ['cannot_do', 'She was changed on the site since she was opened here. Ask the user to open her again.'],
  'site-gone': ['not_found', 'The site does not have this figure any more.'],
  'site-unreachable': ['cannot_do', 'The site cannot be reached. Tell the user; try once more only if they say so.'],
  'site-busy': ['busy', 'The site is busy. Try again in a minute.'],
  stopped: ['stopped', 'It was stopped. Nothing of it is left.'],
  'asked-already': ['busy', 'The user is being asked something already. Try again once they have answered.'],
  covered: ['busy', 'The user has something open in the studio. Try again once they have closed it.'],
  stuck: ['failed', 'It stood still and was ended. No file was left. Try once more, then tell the user.'],
}

/** What the sheets are, for the AI to tell the user or to go on with. */
function sheetsTold(film: Film, sheets: readonly Sheet[]) {
  const { width, height } = sheets[0].frame
  return {
    drawn_at: { width, height },
    sheets: sheets.map(({ clip, fps, loop, cells, size, columns, rows, cell }) => ({ clip, fps, loop, frames: cells.length, size, columns, rows, cell })),
    how: `path is a folder: for each action a PNG and a JSON with where its frames are, and ${FOR_GODOT}, all of them for Godot’s AnimatedSprite2D.${width < film.frame.width ? ` The frames did not go on one picture at ${film.frame.width} across, so all are ${width} across; a lower frame.fps leaves them larger.` : ''}`,
  }
}

interface Job {
  id: string
  tool: string
  /** Whose it is: no other is told of it. */
  from: number
  stop: (why?: typeof CANCELLED) => void
  answer: AgentAnswer | null
  ended: Promise<unknown>
}

interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

export class Agent {
  private readonly looker = new Looker()
  private readonly her: AgentFigure
  private readonly library: AgentLibrary
  private jobs: Job[] = []
  private made = 0

  constructor(
    private readonly host: StudioHost,
    private readonly bench: Bench,
    /** The site's figures, as the page knows them. */
    private readonly site: () => SiteState,
    /** Has the page show the film. */
    private readonly onShow: () => void,
    /** Where the figure is that is open to be changed. */
    desk: FigureDesk | null = null,
  ) {
    this.her = new AgentFigure(host, desk)
    this.library = new AgentLibrary(host, this.her, async () => {
      const site = this.site()
      return [...await this.host.figures(), ...(site.state === 'there' ? site.shown.figures : [])]
    })
  }

  /** Does what is asked for and gives its answer; what takes long goes on as a job. */
  async answer({ client, from, tool, args }: Pick<AgentCall, 'client' | 'from' | 'tool' | 'args'>): Promise<AgentAnswer> {
    const schema = SCHEMAS.get(tool)
    if (!schema) return { ok: false, code: 'not_found', how: `There is no tool ${tool}.` }
    const wrong = against(schema, args)
    if (wrong) return { ok: false, code: 'bad_value', how: `${wrong}. Nothing was done.` }
    const stopping = new AbortController()
    const by: By = { source: 'agent', name: nameOfClient(client), id: from, signal: stopping.signal }
    if (tool === 'job') return this.job(args as { job: string, action?: string }, from)
    const job: Job = { id: `j${++this.made}`, tool, from, stop: why => stopping.abort(why), answer: null, ended: Promise.resolve() }
    const going = this.run(tool, args, by).then(({ data, image }): AgentAnswer => ({ ok: true, data, ...(image ? { image } : {}) }), error => refusal(error, stopping.signal.reason === CANCELLED)).then(answer => (job.answer = answer))
    job.ended = going
    this.jobs.push(job)
    if (await settledWithin(going, AT_ONCE)) {
      this.forget([job])
      return job.answer!
    }
    // Those done and never asked after are not kept for ever: a sheet of pictures is large.
    this.forget(this.jobs.filter(({ answer }) => answer).slice(0, -4))
    return { ok: true, data: this.told(job) }
  }

  private forget(jobs: readonly Job[]) {
    this.jobs = this.jobs.filter(job => !jobs.includes(job))
  }

  /** Ends all that goes on, and nothing more is changed: the user has cut the AIs off. */
  stop() {
    for (const job of this.jobs) job.stop()
    this.jobs = []
  }

  private told({ id, tool, answer }: Job): Record<string, unknown> {
    const share = tool === 'export' ? this.bench.state.exporting?.share : undefined
    return answer ? { job: id, tool, state: 'done' } : { job: id, tool, state: 'running', ...(share === undefined ? {} : { done: Math.round(share * 100) / 100 }), how: 'Call job with action wait.' }
  }

  private async job({ job: id, action = 'wait' }: { job: string, action?: string }, from: number): Promise<AgentAnswer> {
    const job = this.jobs.find(job => job.id === id && job.from === from)
    if (!job) return { ok: false, code: 'not_found', how: 'There is no such job: it was told of already, or the studio was opened again since. Read the project.' }
    if (action === 'cancel' && !job.answer) {
      if (!STOPPABLE.includes(job.tool)) return { ok: false, code: 'cannot_do', how: 'Only an export, a check or a question to the user can be stopped. This ends by itself soon.' }
      job.stop(CANCELLED)
    }
    if (action !== 'get') await settledWithin(job.ended, WAITED)
    if (!job.answer) return { ok: true, data: this.told(job) }
    this.forget([job])
    return job.answer
  }

  private async run(tool: string, checked: Record<string, unknown>, by: By): Promise<Done> {
    // What each takes, `answer` has seen to by tools.json.
    const args = checked as never
    await this.bench.start().catch(() => {})
    if (CHANGING.includes(tool) && !(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    switch (tool) {
      case 'get_project': return this.project(args, by)
      case 'get_figure': return this.figure(args)
      case 'look': return this.look(args)
      case 'check': return this.check(args, by)
      case 'open_project': return this.open(args, by)
      case 'edit_timeline': return this.edit(args, by)
      case 'add_media': return this.addMedia(args, by)
      case 'draft_timeline': return this.fit(args, true, by)
      case 'fit_mouth': return this.fit(args, false, by)
      case 'export': return this.export(args, by)
      case 'undo': return this.undo(args, by)
      case 'open_figure': return this.openFigure(args, by)
      case 'edit_figure': return this.her.edit(args, by)
      case 'look_figure': return this.her.look(args)
      case 'export_figure': return this.exportFigure(args, by)
      case 'manage_figure': return this.library.manage(args, by)
      case 'ask_user': return this.library.ask(args, by)
      case 'save_figure': return this.her.save(args, by)
      default: throw new NotDone('not_found', `There is no tool ${tool}.`)
    }
  }

  private store(): FilmStore {
    const { store } = this.bench.state
    if (!store) throw new Error('no-film')
    return store
  }

  /** The revision a `base_rev` names, of the film as it is open now. */
  private read(base: string | undefined): number | undefined {
    if (base === undefined) return undefined
    const store = this.store()
    const [opening, rev] = base.split('.')
    if (opening !== store.opening || !(Number(rev) >= 1 && Number(rev) <= store.rev)) throw new NotDone('changed_meanwhile', 'base_rev is not of the film that is open now. Read the project and decide again. Nothing was done.', { rev: revOf(store) })
    return Number(rev)
  }

  private async figures(): Promise<{ here: Figure[], aside: Figure[], site: Figure[] }> {
    const site = this.site()
    const own = await this.host.figures()
    return { here: own.filter(({ aside }) => !aside), aside: own.filter(({ aside }) => aside), site: site.state === 'there' ? site.shown.figures : [] }
  }

  private async project({ rows, from = 0, to = Infinity, words_from: wordsFrom = 0 }: { rows?: string[], from?: number, to?: number, words_from?: number }, by: By): Promise<Done> {
    const jobs = this.jobs.filter(({ tool, from }) => tool !== 'get_project' && tool !== 'open_project' && from === by.id)
    const [{ here, site, aside }, films] = [await this.figures(), await this.bench.list()]
    const opened = this.her.shortly()
    const others = {
      ...(opened ? { figure_open: opened } : {}),
      films: films.slice(0, MOST_FILMS).map(({ id, name, action, lines }) => ({ id, source_name: name, ...(action ? { action } : {}), ...(lines ? { dialogue: true } : {}) })),
      figures: [...here.map(figure => ({ key: figure.key, source_name: figure.name, versions: figure.versions.length })), ...site.map(figure => ({ key: figure.key, source_name: figure.name, on_the_site: true, worn: figure.site!.worn }))],
      ...(aside.length > 0 ? { figures_put_aside: aside.map(({ key, name }) => ({ key, source_name: name })) } : {}),
      ...(jobs.length > 0 ? { jobs: jobs.map(job => this.told(job)) } : {}),
    }
    const { store, her, exporting, playing } = this.bench.state
    if (!store) return { data: { project: null, how: 'No film is open. Begin one with open_project.', ...others } }
    const { film } = store
    // A ready action the user has opened and not changed: it is gone once another is opened.
    const kept = store.rev > 1 || films.some(({ id }) => id === film.id)
    const inRange = film.segments.filter(segment => endOf(segment) > from && segment.start < to && (rows ? rows.includes(segment.row) : segment.row !== 'mouth' && !(film.action?.lines && segment.row === 'sound'))).sort((a, b) => a.start - b.start)
    const given = inRange.slice(0, MOST_SEGMENTS)
    const mouth = film.segments.filter(({ row }) => row === 'mouth')
    return {
      data: {
        rev: revOf(store),
        project: {
          id: film.id, source_name: film.name, ...(kept ? {} : { only_looked_at: true }), ...(film.action ? { action: { ...film.action, ...(film.action.lines ? {} : { frames: framesOf(film) }) } } : {}), seconds: film.seconds, frame: film.frame, stand: film.stand,
          figure: film.figure ? { key: film.figure.key, source_name: film.figure.name, version: film.figure.package, ready: her !== null } : null,
          ...(film.mouthShift ? { mouthShift: film.mouthShift } : {}), ...(film.draft ? { draft: film.draft } : {}), ...(film.captions ? { captions: film.captions } : {}),
          // The kinds of shots there are for her where she stands, and how many times nearer each is.
          ...(her && !film.action ? { shots: framingsOf(film, her.run) } : {}),
        },
        ...(film.words ? { words: await this.words(film, wordsFrom) } : {}),
        ...(film.action?.lines ? await this.lines(film, from, to) : {}),
        ...musicOf(film, from, to),
        media: Object.entries(film.media).map(([id, { name, kind, seconds, width, height }]) => ({ id, kind, source_name: name, seconds, width, height })),
        missing: this.bench.state.missing,
        segments: given.map(plain),
        ...(inRange.length > given.length ? { next_from: inRange[MOST_SEGMENTS].start } : {}),
        mouth: { shapes: mouth.length, ...(mouth.length > 0 ? { spoken: spoken(mouth, from, to) } : {}) },
        user: { looks_at: this.bench.time, playing, chosen: this.bench.chosen, exporting: exporting !== null },
        lately: store.recent.slice(-8).map(({ rev, by, label, touched }) => ({ rev: `${store.opening}.${rev}`, by: by.name ?? 'the user', label, touched: touched.slice(0, 8) })),
        ...others,
      },
    }
  }

  private async words(film: Film, from = 0): Promise<Record<string, unknown>> {
    const { words } = film
    const lines = linesOf(words!.text)
    const read = words!.language === 'en' ? null : await readingsOf(this.host, words!).catch(() => null)
    return { language: words!.language, lines: lines.slice(from, from + MOST_LINES).map(({ text, at }, index) => ({ source_text: text, ...(at === undefined ? {} : { at }), ...(read ? { read_as: read[from + index] } : {}) })), ...(lines.length > from + MOST_LINES ? { words_go_on_from: from + MOST_LINES } : {}), ...(words!.readings && Object.keys(words!.readings).length > 0 ? { readings: words!.readings } : {}) }
  }

  /** Lines of dialogue: where each is, and what is said in it. */
  private async lines(film: Film, from = 0, to = Infinity): Promise<Record<string, unknown>> {
    const all = linesIn(film)
    const inRange = all.filter(line => endOf(line) > from && line.start < to)
    const given = inRange.slice(0, MOST_LINES)
    const own = film.action!.lines!
    const texts = given.map(({ text }) => text ?? '')
    const read = own.language === 'en' || !texts.some(Boolean) ? null : await readLines(this.host, texts, own).catch(() => null)
    return {
      lines: given.map(({ id, name, start, duration, text }, index) => ({ id, source_name: name, start, seconds: duration, ...(text ? { source_text: text, ...(read ? { read_as: read[index] } : {}) } : { by_sound_only: true }) })),
      ...(inRange.length > given.length ? { lines_go_on_from: inRange[MOST_LINES].start } : {}),
    }
  }

  private async figure({ figure: key, bones, ...more }: { figure?: string, bones?: boolean, versions?: boolean, compare?: string[], health?: boolean }): Promise<Done> {
    const film = this.bench.film?.figure
    const { opened } = this.her
    key ??= film?.key ?? opened?.key
    if (!key) throw new NotDone('cannot_do', 'The film has no figure. Name one by its key, from get_project.')
    const { here, site } = await this.figures()
    const figure = [...here, ...site].find(figure => figure.key === key)
    const shown = figure?.versions[figure.shown ?? figure.versions.length - 1]
    const isOpen = key === opened?.key
    const told = await this.library.more(key, more)
    if (bones && !isOpen) throw new NotDone('cannot_do', 'Bones are read of the figure that is open to be changed: open_figure first.')
    const id = isOpen ? opened!.version : key === film?.key ? film.package : shown
    if (figure?.site && key !== film?.key && !isOpen) return { data: { key, source_name: figure.name, on_the_site: true, ...told, how: 'What she can do is known once she is opened: open_figure, or open_project to put her in a film.' } }
    if (!id) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    const playback = (await this.host.manifest(id)).anime25dPlayback as Parameters<typeof gesturesOf>[0]
    const hands = gesturesOf(playback)
    return {
      data: {
        key, source_name: figure?.name ?? film?.name, version: id, versions: figure?.versions ?? [id],
        full_body: typeof (playback as { anchors?: { groundY?: unknown } }).anchors?.groundY === 'number',
        gestures: { L: hands.L, R: hands.R, ...(hands.L.length + hands.R.length === 0 ? { how: 'No gesture was drawn for her. Do without; the user can draw some on the website.' } : {}) },
        kinds: Object.fromEntries((Object.keys(KINDS) as Part[]).filter(part => part !== 'gesture').map(part => [part, KINDS[part]])),
        ...told,
        ...(isOpen ? { edit: await this.her.told(bones) } : opened ? { open_to_be_changed: { key: opened.key, source_name: opened.name, how: 'This is another figure than the one read here. To change that one, read it by its key.' } } : {}),
        ...(!isOpen && here.some(figure => figure.key === key) ? { pieces: takeable(playback as Playback), how: 'These can be put on another figure with edit_figure: add, with this figure’s key and the piece’s id.' } : {}),
        ...(isOpen && key === film?.key && film.package !== id ? { in_the_film: film.package } : {}),
      },
    }
  }

  private async openFigure({ figure: key }: { figure: string }, by: By): Promise<Done> {
    const { here, site } = await this.figures()
    const figure = [...here, ...site].find(figure => figure.key === key)
    if (!figure) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    // It may take the user from the film.
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    return this.her.open(figure, by, () => this.bench.free(HELD))
  }

  private async look({ at, from, to, count = 12, view = 'whole', size = 1200 }: { at?: number[], from?: number, to?: number, count?: number, view?: 'whole' | 'her' | 'face', size?: number }): Promise<Done> {
    const { film } = this.store()
    const last = Math.max(0, film.seconds - 1 / film.frame.fps)
    let times = at ?? [this.bench.time]
    if (!at && (from !== undefined || to !== undefined)) {
      const [begin, end] = [Math.min(last, from ?? 0), Math.min(last, to ?? last)]
      if (end <= begin) throw new NotDone('bad_value', `from must be before to, and before the film’s end (${film.seconds} s).`)
      times = Array.from({ length: count }, (_, index) => begin + (end - begin) * index / (count - 1))
    }
    // On the film's own frames, in order, each once.
    const { fps } = film.frame
    times = [...new Set(times.map(time => Math.round(Math.min(last, time) * fps) / fps))].sort((a, b) => a - b)
    const { image, moments } = await this.looker.look(this.bench, { times, view, size })
    return { data: { rev: revOf(this.store()), moments }, image }
  }

  private async check({ from = 0, to = Infinity }: { from?: number, to?: number }, by: By): Promise<Done> {
    const store = this.store()
    const { film } = store
    const [begin, end] = [Math.max(0, from), Math.min(film.seconds, to)]
    if (end - begin < 0.1) throw new NotDone('bad_value', `from must be before to, and before the film’s end (${film.seconds} s).`)
    const rev = revOf(store)
    const found = await this.looker.check(this.bench, { from: begin, to: end, signal: by.signal })
    return { data: { rev, checked: { from: begin, to: end }, found: found.slice(0, MOST_FOUND), ...(found.length > MOST_FOUND ? { more: found.length - MOST_FOUND } : {}), ...notesOn(film, film.segments.filter(segment => segment.start < end && endOf(segment) > begin)), how: found.length === 0 ? 'Nothing was measured to be wrong. Whether it looks right, only look tells.' : 'Look at each before you change it: what is measured may be meant.' } }
  }

  private async open({ project, new: name, figure: key, version, action, base_rev }: { project?: string, new?: string, figure?: string, version?: string, action?: string, base_rev?: string }, by: By): Promise<Done> {
    if (project !== undefined && name !== undefined) throw new NotDone('bad_value', 'Give project or new, not both.')
    if (project === undefined && name === undefined && key === undefined) throw new NotDone('bad_value', 'Give project, new or figure.')
    if (action !== undefined && name === undefined) throw new NotDone('bad_value', 'action begins a new one: give new, its name, too.')
    const current = name === undefined && (project === undefined || project === this.bench.film?.id)
    const store = current ? this.store() : null
    if (current && key !== undefined && base_rev === undefined) throw new NotDone('bad_value', 'base_rev is needed to put another figure in the open film.')
    const read = current && key !== undefined ? this.read(base_rev) : undefined
    const { here, site } = await this.figures()
    const figure = [...here, ...site].find(figure => figure.key === key)
    if (key !== undefined && !figure) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    if (version !== undefined && !figure?.versions.includes(version)) throw new NotDone('not_found', 'That figure has no such version. get_figure lists them.')
    if (project !== undefined && !current && !(await this.bench.list()).some(({ id }) => id === project)) throw new NotDone('not_found', `There is no film ${project}. get_project lists them.`)
    // She is had first: a film is not begun for one that cannot be.
    const ready = (figure && await this.bench.ready(figure, figure.name, version)) ?? (action === undefined ? undefined : await this.bench.own())
    if (action !== undefined && !ready) throw new NotDone('bad_value', 'An action needs a figure. Name one by its key, from get_project.')
    refuseCut(by.signal)
    if (store && this.bench.state.store !== store) throw new Error('film-changed')
    if (action !== undefined) await this.bench.act(name!.trim() || action, action === 'lines' ? DIALOGUE : readyAction(action) ?? BLANK, ready!, { keep: true, signal: by.signal })
    else if (name !== undefined) await this.bench.create(name.trim() || 'Film', ready ?? undefined, by.signal)
    else if (project !== undefined) await this.bench.open(project, by.signal)
    refuseCut(by.signal)
    this.onShow()
    if (ready && name === undefined) await this.bench.putFigure(ready, { by, read })
    await Promise.all([this.bench.loaded(), this.bench.loadMedia()])
    return this.project({}, by)
  }

  private async edit({ base_rev, label, dry_run = false, steps }: { base_rev: string, label: string, dry_run?: boolean, steps: AskedStep[] }, by: By): Promise<Done> {
    await this.bench.loaded()
    const store = this.store()
    const read = this.read(base_rev)
    const { film } = store
    // One the user took away since is no mistake of the AI's.
    if (read !== undefined) store.refuseStale(read, by, steps.flatMap(({ id }) => (id !== undefined && !film.segments.some(segment => segment.id === id) ? id : [])))
    const asked = film.action?.lines || steps.some(({ make_room: room, row }) => room || row !== undefined) ? stepsOf(steps, film) : steps.map((step, index) => stepOf(step, index, film))
    const after = done(film, asked, 'agent')
    const touched = touchedBetween(film, after)
    const now = new Map(after.segments.map(segment => [segment.id, segment]))
    const changed = touched.flatMap(id => now.get(id) ?? [])
    this.refuseGestures(changed)
    if (dry_run) store.refuseStale(read!, by, touched)
    else this.bench.perform(asked, label.trim() || 'change', { by, read })
    return {
      data: {
        rev: revOf(store),
        ...(dry_run ? { dry_run: true } : {}),
        changed: changed.map(plain),
        removed: touched.filter(id => !id.startsWith('film.') && !now.has(id)),
        ...(touched.some(id => id.startsWith('film.')) ? { film: { source_name: after.name, ...(after.action ? { action: after.action } : {}), seconds: after.seconds, frame: after.frame, stand: after.stand, mouthShift: after.mouthShift, ...(after.captions ? { captions: after.captions } : {}) } } : {}),
        ...(touched.includes('film.beats') ? musicOf(after) : {}),
        ...notesOn(after, changed),
      },
    }
  }

  /** A gesture she was not drawn with would do nothing. */
  private refuseGestures(segments: readonly Segment[]) {
    const { her } = this.bench.state
    if (!her) return
    for (const { start, part, kind, side = 'both' } of segments) {
      if (part === 'gesture' && !canGesture(her.gestures, kind as never, side)) throw new NotDone('cannot_do', `The gesture ${kind} at ${start} s: it was not drawn for ${side === 'both' ? 'both hands' : `the hand ${side}`}. Drawn: L ${her.gestures.L.join(', ') || 'none'}; R ${her.gestures.R.join(', ') || 'none'}. Nothing was done.`)
    }
  }

  /** An action has nothing to be heard or seen but her. */
  private refuseAction(film: Film) {
    if (film.action) throw new NotDone('cannot_do', 'The open project is an action: she alone, for a game, without sounds, words or pictures. Place what she does with edit_timeline, or begin a film with open_project.')
  }

  /** Voices of dialogue, a line for each, or what is said in them. */
  private async addLines({ as: role, path, text, language, readings }: { as: string, path?: string, text?: string, language?: 'ja' | 'zh' | 'en', readings?: Record<string, string> }, more: { by: By, read?: number }): Promise<Done> {
    const store = this.store()
    if (role !== 'voice' && role !== 'words') throw new NotDone('cannot_do', 'The open project is dialogue for a game: only voices, and words said in them, go in it.')
    if (role === 'words') {
      if (text === undefined && !language && !readings) throw new NotDone('bad_value', 'text is needed for words: a table of the lines’ names and what is said in them.')
      const set = { ...(language ? { language } : {}), ...(readings ? { readings: { ...store.film.action!.lines!.readings, ...readings } } : {}) }
      const told = text === undefined ? null : sayAll(this.bench, text, more, set)
      if (!told) readLinesAs(this.bench, set, more)
      return { data: { rev: revOf(store), ...(told ? { matched: told.many, changed: told.changed, rows_of_no_line: told.astray } : {}), ...(await this.lines(store.film)), how: 'Check read_as; correct a line with readings, by its whole source_text. Then draft_timeline, or fit_mouth when there is a draft.' } }
    }
    if (path === undefined) throw new NotDone('bad_value', 'path is needed for voice: a file, or a folder of them.')
    refuseElsewhere(path)
    const voices = await this.host.voices([path])
    if (voices.length === 0) throw new NotDone('not_found', 'There are no voices there: wav, mp3, m4a, aac, flac, ogg or opus.')
    if (text !== undefined && voices.length > 1) throw new NotDone('bad_value', 'text goes with one voice. For a folder, put the words in after it, as words: a table.')
    refuseCut(more.by.signal)
    if (this.bench.state.store !== store) throw new Error('film-changed')
    const { added, again, same, lost, over } = await takeLines(this.bench, text === undefined ? voices : [{ ...voices[0], text, given: true }], more)
    const { film } = store
    return {
      data: {
        rev: revOf(store), added, again, same,
        ...(lost.length > 0 ? { not_taken: lost.slice(0, MOST_FOUND).map(({ name, why }) => ({ source_name: name, why: REASONS[why]?.[1] ?? why })) } : {}),
        ...(over > 0 ? { no_room_for: over, no_room_how: 'One project holds 20 minutes. Begin another for the rest.' } : {}),
        ...(await this.lines(film)), film_seconds: film.seconds,
        how: linesIn(film).every(({ text }) => text) ? 'Now draft_timeline.' : 'Put in what is said too (as words, a table), or the lips do not close on m, b and p. Then draft_timeline.',
      },
    }
  }

  private async addMedia({ as: role, path, text, language, readings, at, base_rev }: { as: 'voice' | 'backing' | 'picture' | 'words', path?: string, text?: string, language?: 'ja' | 'zh' | 'en', readings?: Record<string, string>, at?: number, base_rev: string }, by: By): Promise<Done> {
    const store = this.store()
    const read = this.read(base_rev)
    if (store.film.action?.lines) return this.addLines({ as: role, path, text, language, readings }, { by, read })
    this.refuseAction(store.film)
    if (role === 'words') {
      const had = store.film.words
      if (text === undefined && !(had && (language || readings))) throw new NotDone('bad_value', had ? 'Give text, language or readings.' : 'text is needed for words.')
      // Without text they are the same words, read otherwise; a reading of nothing is as usual again.
      const words = text === undefined ? { ...had!, ...(language ? { language } : {}), ...(readings ? { readings: Object.fromEntries(Object.entries({ ...had!.readings, ...readings }).filter(([, said]) => said !== '')) } : {}) } : text.trim() === '' ? null : { text, language: language ?? languageOf(text), ...(readings ? { readings } : {}) }
      this.bench.perform([{ do: 'film', set: { words } }], 'words', { by, read })
      return { data: { rev: revOf(store), ...(store.film.words ? { words: await this.words(store.film) } : {}), how: 'Check read_as; correct it with readings. Then draft_timeline, or fit_mouth when there is a draft.' } }
    }
    if (path === undefined) throw new NotDone('bad_value', `path is needed for ${role}.`)
    refuseElsewhere(path)
    const { media, segment } = await this.bench.addMedia(path, role, { at: at ?? 0, by, read })
    const { seconds, width, height } = store.film.media[media]
    return { data: { rev: revOf(store), media, segment, seconds, width, height, film_seconds: store.film.seconds, ...(role === 'backing' ? musicOf(store.film) : {}), ...(role === 'voice' ? { how: store.film.words ? 'Now draft_timeline.' : 'Put in the words too, then draft_timeline.' } : {}) } }
  }

  private async fit({ base_rev, only: one, lively, take, captions, shots, from, to }: { base_rev: string, only?: 'shots' | 'captions' | 'beats', lively?: number, take?: number, captions?: boolean, shots?: boolean, from?: number, to?: number }, whole: boolean, by: By): Promise<Done> {
    const store = this.store()
    if (!store.film.action?.lines) this.refuseAction(store.film)
    const read = this.read(base_rev)
    await this.bench.loaded()
    if (one) {
      if (lively !== undefined || take !== undefined || captions !== undefined || shots !== undefined) throw new NotDone('bad_value', 'only goes without lively, take, captions and shots.')
      if (store.film.action) throw new NotDone('cannot_do', 'only is for a film.')
      if (one === 'beats') return { data: { found: await this.bench.findBeats({ by, read }), rev: revOf(store), ...musicOf(store.film) } }
      const { shots: taken, captions: seen } = await this.bench.fit({ whole: false, mouth: false, captions: one === 'captions', shots: one === 'shots', by, read, from, to })
      return { data: { rev: revOf(store), [one]: one === 'shots' ? taken : seen, segments: store.film.segments.filter(({ row }) => row === (one === 'shots' ? 'camera' : 'caption')).map(plain).slice(0, MOST_SEGMENTS) } }
    }
    if (whole && !store.film.figure) throw new NotDone('cannot_do', 'The film has no figure to make a draft for. Put one in with open_project.')
    const had = store.film.draft ?? { lively: 1, take: 0 }
    const settings = lively === undefined && take === undefined ? undefined : { lively: lively ?? had.lively, take: take ?? had.take }
    const { mouth, byWords, musicOnly, captions: seen, shots: taken, unsaid } = await this.bench.fit({ whole, captions, shots, settings, by, read, from, to })
    const hers = store.film.segments.filter(({ row }) => row === 'her')
    if (unsaid !== undefined) {
      return { data: { rev: revOf(store), mouth_shapes: mouth, ...(unsaid > 0 ? { by_sound_only: unsaid, how: 'Those lines have no words: the lips do not close on m, b and p. Put them in with add_media, as words.' } : {}), ...(whole ? { segments: hers.length, kept: hers.filter(({ locked }) => locked).length } : {}) } }
    }
    return {
      data: {
        rev: revOf(store), by_words: byWords, mouth_shapes: mouth, captions: seen,
        ...(musicOnly ? { how: 'There is no voice: she goes with the music alone, and her mouth stays as it is.' } : byWords ? {} : { how: 'It went by loudness alone: the lips do not close on m, b and p. Put in the words with add_media.' }),
        ...(whole ? { shots: taken, segments: hers.length, kept: hers.filter(({ locked }) => locked).length, first: hers.toSorted((a, b) => a.start - b.start).slice(0, 60).map(plain) } : {}),
      },
    }
  }

  private async export({ dir, name, short_side: side, fps, quality, sound }: { dir?: string, name?: string, short_side?: number, fps?: number, quality?: Quality, sound?: boolean }, by: By): Promise<Done> {
    const { film } = this.store()
    if (dir !== undefined) refuseElsewhere(dir)
    const wanted = { ...(side ? { side } : {}), ...(fps ? { fps } : {}), ...(quality ? { quality } : {}), ...(sound === undefined ? {} : { sound }) }
    if (film.action && Object.keys(wanted).length > 0) throw new NotDone('cannot_do', 'short_side, fps, quality and sound are for a film. An action is written as its own frame says: set that with edit_timeline, film.')
    if (side && !sidesFor(film.frame).includes(side)) throw new NotDone('cannot_do', `This film can be written with a short_side of ${sidesFor(film.frame).join(', ')}.`)
    const as = asWanted(film, wanted)
    const { path, sheets } = await this.bench.export(dir ?? await this.host.filmsFolder(), name?.trim() || film.name, { as, signal: by.signal })
    if (film.action?.lines) {
      const { writes } = film.action.lines
      const lines = `${HOW_LINES} ${writes === 'cues' ? 'mouths has a picture of her for each shape. What else she does is not in it: for that set action.lines.writes to sheet or frames.' : writes === 'sheet' ? `Each line is a sheet too: ${sheets ? sheetsTold(film, sheets).how.replace(/^path is a folder: /, '') : ''}` : 'Each line is a folder of PNGs too.'}`
      return { data: { path, lines: linesIn(film).length, writes, ...(writes !== 'cues' ? { fps: film.frame.fps } : {}), ...(sheets ? { drawn_at: sheets[0].frame } : {}), how: lines } }
    }
    return { data: { path, seconds: film.seconds, frame: film.action ? film.frame : { ...film.frame, ...sizedTo(film.frame, as.side), fps: as.fps }, ...(film.action ? { action: film.action, ...(sheets ? sheetsTold(film, sheets) : { frames: framesOf(film), how: 'path is a folder: index.json, and the PNGs under the action’s name.' }) } : {}) } }
  }

  private async exportFigure({ dir, piece, layers, ...asked }: Exporting & { piece?: string, layers?: string[], dir?: string }, by: By): Promise<Done> {
    if (dir !== undefined) refuseElsewhere(dir)
    const where = dir ?? await this.host.filmsFolder()
    if (asked.what === undefined || asked.what === 'layers') return this.her.layersOut({ piece, layers }, where, by)
    if (piece !== undefined || layers) throw new NotDone('bad_value', `piece and layers go with layers, not with ${asked.what}.`)
    return this.library.export(asked, where, by)
  }

  private async undo({ of = 'film' }: { of?: 'film' | 'figure' }, by: By): Promise<Done> {
    if (of === 'figure') return this.her.undo(by)
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    const store = this.store()
    const label = store.undoOwn(by)
    if (label === null) throw new NotDone('cannot_do', 'There is no change of yours left to undo.')
    return { data: { rev: revOf(store), undone: label } }
  }

  dispose() {
    this.looker.dispose()
  }
}

const revOf = (store: FilmStore) => `${store.opening}.${store.rev}`

interface AskedStep { do: string, id?: string, row?: Row, make_room?: boolean, at?: number, fix?: BeatFix, segment?: Segment, set?: Record<string, unknown> }

/** A step as the bench does it, of what an AI gave. */
function stepOf(step: AskedStep, index: number, film: Film): Step {
  const need = <T>(value: T | undefined, name: string): T => {
    if (value === undefined) throw new Refused(index, `${name} is needed to ${step.do}`)
    return value
  }
  switch (step.do) {
    case 'add': {
      const segment = need(step.segment, 'segment')
      return { do: 'add', segment: { ...still(segment), locked: segment.locked ?? true } }
    }
    case 'change': return { do: 'change', id: need(step.id, 'id'), set: still(only(need(step.set, 'set'), ['move', 'zoom', 'x', 'y', 'part', 'kind', 'start', 'duration', 'amount', 'side', 'peak', 'fadeIn', 'fadeOut', 'ease', 'repeat', 'then', 'locked', 'media', 'into', 'gain', 'text', 'under'], index)) }
    case 'remove': return { do: 'remove', id: need(step.id, 'id') }
    case 'beats': {
      const backing = film.segments.find(({ kind, media }) => kind === 'backing' && film.media[media!]?.beats)
      if (!backing) throw new Refused(index, 'the film has no music whose beats were found')
      return { do: 'beats', media: backing.media!, fix: need(step.fix, 'fix') }
    }
    case 'split': return { do: 'split', id: need(step.id, 'id'), at: need(step.at, 'at') }
    default: {
      const { frame, stand, action, captions, ...set } = only(need(step.set, 'set'), ['name', 'seconds', 'frame', 'stand', 'mouthShift', 'action', 'captions'], index) as Partial<Film>
      return { do: 'film', set: { ...set, ...(frame ? { frame: { ...film.frame, ...frame } } : {}), ...(stand ? { stand: { ...film.stand, ...stand } } : {}), ...(captions ? { captions } : {}), ...(action ? { action: film.action && { ...film.action, ...action } } : {}) } }
    }
  }
}

/**
 * Steps that take others with them, each by the film as it is then: a line of dialogue goes with all that is in it,
 * and what comes after closes up; a whole row is taken out; what is beside one that is put in, moved or taken out
 * makes room, or closes up.
 */
function stepsOf(steps: readonly AskedStep[], film: Film): Step[] {
  let now = film
  /** Every id there was: what is made here is named here, for it to be the same one when all are done as one. */
  const used = new Set(film.segments.map(({ id }) => id))
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  const dialogue = film.action?.lines !== undefined
  return steps.flatMap((step, index) => {
    if (step.row !== undefined) {
      if (step.do !== 'remove' || step.id !== undefined || step.make_room) throw new Refused(index, 'row goes with remove alone, without id: all that is on it is taken out')
      if (dialogue && step.row === 'sound') throw new Refused(index, 'lines of dialogue are taken out one by one, by id')
      const all = now.segments.filter(({ row }) => row === step.row).map(({ id }): Step => ({ do: 'remove', id }))
      now = done(now, all, 'agent')
      return all
    }
    if (step.make_room && !['add', 'change', 'remove'].includes(step.do)) throw new Refused(index, 'make_room goes with add, change or remove')
    let own = stepOf(step, index, now)
    if (own.do === 'add') own = { ...own, segment: { ...own.segment, id: name() } }
    if (own.do === 'split') own = { ...own, as: name() }
    const line = dialogue && 'id' in own ? linesIn(now).find(({ id }) => id === own.id) : undefined
    if (dialogue && own.do === 'add' && own.segment.row === 'sound') throw new Refused(index, 'a voice is put in with add_media')
    if (own.do === 'split' && line) throw new Refused(index, 'a line of dialogue cannot be split')
    if (own.do === 'change' && line && Object.keys(own.set).some(key => key !== 'text')) throw new Refused(index, 'of a line only its text can be changed; it lies after the one before it, as long as its voice')
    if (dialogue && own.do === 'film' && own.set.seconds !== undefined) throw new Refused(index, 'dialogue is as long as its lines')
    let all = own.do === 'remove' && line ? withoutLine(now, line) : [own]
    try {
      let next = done(now, all, 'agent')
      if (step.make_room && !line) {
        const id = own.do === 'add' ? own.segment.id : (own as { id: string }).id
        const [was, put] = [now, next].map(({ segments }) => segments.find(segment => segment.id === id))
        all = [...all, ...(was ? around(now, was, put ?? null) : roomFor(now, put!))]
        next = done(now, all, 'agent')
      }
      now = next
    } catch (error) {
      throw error instanceof Refused ? new Refused(index, error.message) : error
    }
    return all
  })
}

/** A shot said to stand still has no move. */
const still = <T extends object>(set: T): T => ('move' in set && set.move === 'still' ? { ...set, move: undefined } : set)

function only(set: Record<string, unknown>, names: readonly string[], index: number): Record<string, never> {
  const other = Object.keys(set).find(name => !names.includes(name))
  if (other) throw new Refused(index, `${other} cannot be set here; ${names.join(', ')} can`)
  return set as Record<string, never>
}

/** A segment for an AI to read: what is as usual is left out, and who made it is said. */
function plain({ source, locked, of: _, ...segment }: Segment): Record<string, unknown> {
  return { ...segment, by: source, ...(locked ? { locked } : {}) }
}

/** The beats of the music in `film`, as an AI is told of them; nothing where there is no music. */
function musicOf(film: Film, from = 0, to = Infinity): Record<string, unknown> {
  const music = film.segments.filter(({ kind }) => kind === 'backing')
  if (music.length === 0) return {}
  const pulse = pulseOf(film)
  if (!pulse) return { beats: null, ...(music.some(({ media }) => film.media[media!].beats === undefined) ? { beats_how: 'Not listened for yet: draft_timeline does.' } : {}) }
  const loud: { from: number, to: number, is: string }[] = []
  for (const { start, end, loud: level } of pulse.bars) {
    const [is, last] = [['quiet', 'usual', 'loudest'][level], loud.at(-1)]
    if (last?.is === is) last.to = thousandths(end)
    else loud.push({ from: thousandths(start), to: thousandths(end), is })
  }
  const bars = pulse.bars.filter(({ start }) => start >= from && start < to)
  return { beats: { a_minute: perMinute(pulse.each), seconds_apart: thousandths(pulse.each), in_a_bar: pulse.bar, loud, bars_begin: bars.slice(0, MOST_BARS).map(({ start }) => thousandths(start)), ...(bars.length > MOST_BARS ? { bars_go_on_from: thousandths(bars[MOST_BARS].start) } : {}) } }
}
const thousandths = (value: number) => Math.round(value * 1000) / 1000

/** What is said when, by the mouth's shapes: together what goes on without a pause. */
export function spoken(mouth: readonly Segment[], from = 0, to = Infinity): { start: number, end: number, sounds: string }[] {
  const runs: { start: number, end: number, sounds: string }[] = []
  for (const segment of mouth.toSorted((a, b) => a.start - b.start)) {
    const last = runs.at(-1)
    if (last && segment.start - last.end < 0.3) {
      last.end = Math.max(last.end, endOf(segment))
      last.sounds += segment.text ?? ''
    } else {
      runs.push({ start: segment.start, end: endOf(segment), sounds: segment.text ?? '' })
    }
  }
  return runs.filter(run => run.end > from && run.start < to).slice(0, MOST_LINES).map(run => ({ ...run, end: Math.round(run.end * 1000) / 1000 }))
}

/** What may not be meant about `changed` in `film`. */
function notesOn(film: Film, changed: readonly Segment[]): { notes?: string[] } {
  const notes: string[] = []
  for (const segment of changed.slice(0, 40)) {
    // What is in a line of dialogue ends with it.
    const line = film.action?.lines && segment.row !== 'sound' ? lineAt(film, segment.start) : undefined
    const ends = line ? endOf(line) : film.seconds
    if (line && endOf(segment) > ends + 0.1) notes.push(`${segment.id} goes on after its line’s end (${thousandths(ends)} s) and is cut off there.`)
    if (endOf(segment) > film.seconds + 0.001) notes.push(loops(film) ? segment.start >= film.seconds ? `${segment.id} begins after the loop’s end (${film.seconds} s): it is never seen.` : `${segment.id} goes on over the loop’s end, into its beginning.` : `${segment.id} goes on after the film’s end (${film.seconds} s).`)
    if (segment.part === 'gesture' && loops(film) && (segment.then === 'hold' || segment.duration > film.seconds - 0.3)) notes.push(`${segment.id}: a hand cannot stay up all the way round a loop. It is lowered and raised again each time round.`)
    if (segment.part === 'gesture' && film.action && !loops(film) && segment.then !== 'hold' && endOf(segment) > ends - LOWERED + 0.01) notes.push(`${segment.id}: the hand is still coming down when the ${line ? 'line' : 'action'} ends. ${line ? `End it by ${thousandths(ends - LOWERED)} s, or leave it out of a line this short.` : `${ends - LOWERED - segment.start >= 1.5 ? `End it by ${Math.round((ends - LOWERED) * 100) / 100} s, or make` : 'Make'} the action longer.`}`)
    if (segment.part === 'gesture' && segment.amount < 1) notes.push(`${segment.id}: a gesture is as it was drawn; its amount changes nothing.`)
    if (segment.part === 'gesture' && segment.duration < 1.5) notes.push(`${segment.id}: shorter than 1.5 s a hand is hardly up before it is lowered.`)
    if (segment.kind === 'wind' && loops(film)) notes.push(`${segment.id}: the wind never comes round again, so a loop leaves it out.`)
    const over = film.segments.find(other => other !== segment && laneOf(other) === laneOf(segment) && other.start < endOf(segment) - 0.01 && endOf(other) > segment.start + 0.01)
    if (over) notes.push(`${segment.id} and ${over.id} (${over.kind}, ${over.start} to ${Math.round(endOf(over) * 1000) / 1000}) ${segment.row === 'caption' || segment.row === 'camera' ? 'are there' : 'move the same part'} at once: the later one takes over.`)
  }
  return notes.length > 0 ? { notes: notes.slice(0, 12) } : {}
}

function refusal(error: unknown, cancelled = false): AgentAnswer {
  if (error instanceof NotDone) return { ok: false, code: error.code, how: error.how, ...error.more }
  if (error instanceof Refused) return { ok: false, code: 'bad_value', how: `steps[${error.step}]: ${error.message}. Nothing was done.` }
  if (error instanceof Conflict) return { ok: false, code: 'changed_meanwhile', how: 'Someone has changed the same since you read it. Read the project again and decide from what is there now; when in doubt, ask the user. Nothing was done.', changed: error.changed.slice(0, 20) }
  const text = error instanceof Error ? error.message : String(error)
  if (text === 'cut' && cancelled) return { ok: false, code: 'stopped', how: 'It was stopped. Pictures of layers written before that are still there.' }
  const known = REASONS[text]
  if (known) return { ok: false, code: known[0], how: known[1] }
  if (/^site-[a-z-]+$/.test(text)) return { ok: false, code: 'cannot_do', how: `The site did not give the figure (${text}). Tell the user to look at the connection to the site in the studio. Figures on this computer can still be changed.` }
  console.error(error)
  return { ok: false, code: 'failed', how: `It could not be done (${text.slice(0, 200)}).` }
}

async function settledWithin(going: Promise<unknown>, within: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const settled = await Promise.race([going.then(() => true), new Promise<false>(resolve => { timer = setTimeout(resolve, within, false) })])
  clearTimeout(timer)
  return settled
}
