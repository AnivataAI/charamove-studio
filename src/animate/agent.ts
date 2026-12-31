// The studio's tools for an AI of the user's (src-tauri/src/tools.json, mcp.rs): each call done on
// the same bench as the page's own buttons, by the same steps, and answered in plain data. What it
// says is for the AI to read, in English; the page's words are in copy.ts.

import type { Changing, Placed } from './changing.ts'
import type { Pictures, Quality } from './written.ts'
import type { Playback } from '../edits.ts'
import type { FigureDesk } from '../figureDesk.ts'
import type { AgentAnswer, AgentCall, Figure, StudioHost } from '../host.ts'
import { firstPlace, usualOf } from './changing.ts'
import { TEXT_SIZE } from './texts.ts'
import { current } from '../host.ts'
import type { LivLivAccount } from '../livlivAccount.ts'
import type { LivLivShelf } from '../livlivShelf.ts'
import type { ToggleSlot, TogglesAndFeel } from '../livliv/toggles.ts'
import type { Bench, Her } from './bench.ts'
import type { Step } from './commands.ts'
import type { Captions, Film, Lettering, Part, Plan, PlanPart, Row, Segment, Words } from './document.ts'
import type { Can, Lack, Why } from './figureRun.ts'
import { lackedBy, whyNot } from './figureRun.ts'
import { characterOf, kindOfFile, MAKERS, ownTo } from '../characters.ts'
import type { Shelf } from '../livliv/about.ts'
import { characterKey, line } from '../livliv/about.ts'
import { madeOf } from '../livliv/made.ts'
import { faceName, FEELS, nameIn, nextToggles, ownId, ownKind, statesOf, tidyLivLiv } from '../livliv/toggles.ts'
import { usual, usuals } from './adding.ts'
import type { ControlName } from './motion.ts'
import { CONTROLS } from './motion.ts'
import { putIn } from './ownAction.ts'
import { aimOf, framingsOf } from './camera.ts'
import type { Who } from './cast.ts'
import { everyone, figureOf, filmOf, idOf, inOrder, lined, otherOf, showsOf, standsMost, whoOf } from './cast.ts'
import { CAPTION_FADE, TOGETHER as BOTH_SEEN } from './captions.ts'
import type { Passage } from './entrances.ts'
import { PASSAGES, passageOf, passing } from './entrances.ts'
import type { FilmStore, By } from './filmStore.ts'
import { IN_PLAN, partsNow, planned, replanned, spansOf } from './plan.ts'
import { FilmWorks, PlanWorks, type Works } from './works.ts'
import type { Schema } from './schema.ts'
import tools from '../../src-tauri/src/tools.json' with { type: 'json' }
import type { Look as Drawn } from '../looks.ts'
import { isLook, looksOf } from '../looks.ts'
import { type Act, isAct, isAdded } from '../livliv/acts.ts'
import { AS_ANYONE, canGesture, controlsOf, gesturesOf, liftsOf, type Rises, risesOf, wavesOf } from '../looking.ts'
import { asItIs, asWanted, megabytesOf, QUALITIES, sidesFor, sizedTo } from './written.ts'
import { refuseCut } from './bench.ts'
import { nameOfClient } from './agentDesk.ts'
import { AgentFigure, takeable } from './agentFigure.ts'
import type { Look, Painter } from './agentFigure.ts'
import type { Asking, Exporting, Managing } from './agentLibrary.ts'
import { newerBy } from '../project.ts'
import { AgentLibrary, madeTold, MARKS, needsNewer } from './agentLibrary.ts'
import { AgentLivLiv } from './agentLivLiv.ts'
import { settledWithin } from '../breathe.ts'
import { Looker } from './agentLook.ts'
import type { Place, Writing } from './agentScenes.ts'
import { AgentScenes, told as stoppedAs, type Seen } from './agentScenes.ts'
import { askable, isPart } from '../scenes/parts.ts'
import { SceneStopped } from '../scenes/scenes.ts'
import type { ReadyScene } from '../scenes/ready.ts'
import { done, Refused, touchedBetween } from './commands.ts'
import { endOf, idsOf, isArranged, isLaid, KINDS, LAID, laneOf, lightsLivLiv, mediaOf, newId, usualBelow, wrongParts, usualCaptions } from './document.ts'
import { cutsOf, letteringFor, styleOf } from './lettering.ts'
import { loops } from './loop.ts'
import type { BeatFix } from './pulse.ts'
import { perMinute, pulseOf } from './pulse.ts'
import { Conflict } from './filmStore.ts'
import { framesOf } from './exportFrames.ts'
import { BESIDE, cellsOf, sheetsOf } from './exportPictures.ts'
import { layerOver } from './layers.ts'
import { copied } from './arrange.ts'
import { barred, roomFor, shiftOf } from './room.ts'
import { around, shifted } from './shots.ts'
import { readingsOf, readLines, unreadIn } from './hearing.ts'
import { NotDone, refuseElsewhere } from './notDone.ts'
import { BLANK, frameOf, readyAction } from './readyActions.ts'
import { DIALOGUE, lineAt, linesIn, withoutLine } from './lines.ts'
import { languageStep, oneRow, readLinesAs, sayAll, takeLines } from './lineWork.ts'
import type { Sheet } from './sheet.ts'
import { FOR_GODOT } from './sheet.ts'
import { boxIn, changeRemark, dropRemarks, ofFigure, ofFilm, remarksOf } from '../remarks.ts'
import { finishRemark, remarkOf, remarksTold } from './agentRemarks.ts'
import { languageOf, linesOf } from './speech.ts'
import { against } from './schema.ts'
import { loudness } from './waveform.ts'

const SCHEMAS = new Map(tools.tools.map(({ name, inputSchema }) => [name, inputSchema as unknown as Schema]))
/** The lettering of a film, as edit_timeline takes it. */
const LETTERING = tools.tools.find(({ name }) => name === 'edit_timeline')!.inputSchema.properties.steps!.items.properties!.set!.properties!.lettering as unknown as Schema
/** Those that wait for the user to let go of what is under the pointer. */
const CHANGING = ['open_project', 'plan_film', 'edit_timeline', 'write_scene', 'add_media', 'draft_timeline', 'fit_mouth', 'ask_user']

/** Jobs an AI can end. */
const STOPPABLE = ['edit_figure', 'export', 'check', 'export_figure', 'ask_user']

/** Why one ended that the AI ended itself; else it was the user who cut it off. */
const CANCELLED = 'cancelled'

/** A call that takes longer (ms) goes on as a job; so long is one waited for at a time. */
const AT_ONCE = 20_000
const WAITED = 25_000
/** So many that were told of can be asked after again. */
const PAST = 8
const HELD = 10_000
const HOW_LINES = 'path is a folder: lines.json tells what there is, by the voice files’ names; cues has for each line when its mouth has which shape (Rhubarb Lip Sync’s JSON, with shape and amount beside).'
const MOST_SEGMENTS = 300
const MOST_CHOSEN = 100
const MOST_LINES = 200
/** As many letters as text may have. */
const MOST_WORDS = 200_000
const MOST_FILMS = 500
const MOST_BARS = 120
const MOST_FOUND = 40
/** How many parts a sound is told of in, and how short they are at the least, seconds. */
const MOST_LEVELS = 240
const LEAST_LEVEL = 0.1
/** Every beat is told of a stretch no longer than this, seconds. */
const BEATS_TOLD = 60
/** A hand is out of sight so long (s) after its gesture's end. */
const LOWERED = 0.5
const MOVING = 'The user is moving something just now. Try again in a few seconds.'

/** What the bench and the shell say went wrong, for an AI. */
const REASONS: Record<string, [string, string]> = {
  filing: ['busy', 'Another film file is being written or opened. Try again when it is done.'],
  busy: ['busy', 'The studio is exporting. Wait for that (get_project lists the jobs) and try again.'],
  cut: ['off', 'The user has disconnected AIs in the studio. Do not go on.'],
  'no-film': ['cannot_do', 'No film is open. Open or begin one with open_project.'],
  'film-changed': ['busy', 'The user opened another film meanwhile. Read the project again.'],
  'the film was closed': ['busy', 'The user opened another film meanwhile. Read the project again.'],
  'figure-left': ['busy', 'The figure it was for was taken out of the film meanwhile. Nothing was put in.'],
  'the figure was deleted': ['not_found', 'The user has deleted this figure. Read what there is with get_project.'],
  'no-figure': ['cannot_do', 'The film has no figure. Put one in with open_project.'],
  'figure-not-ready': ['cannot_do', 'The film’s figure could not be loaded. Put one in with open_project.'],
  'no-voice': ['cannot_do', 'There is no voice, and the words have no times. Put in the voice with add_media.'],
  'backing-only': ['cannot_do', 'There is only backing, and nothing for the mouth to go by (draft_timeline moves her to its beat, when it has one that can be heard). Ask the user for the voice by itself, or for lyrics with times (LRC).'],
  'not-a-sound': ['bad_value', 'This file is no sound that can be read.'],
  'not-a-picture': ['bad_value', 'This file is no picture that can be read.'],
  'not-a-video': ['bad_value', 'This computer cannot decode this video. H.264 in an MP4 usually can be.'],
  'words-long': ['bad_value', 'The file is too large for words.'],
  'words-kind': ['bad_value', 'Words are read from txt, lrc, srt, vtt, csv and tsv. Give others as text.'],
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
  'project-not-one': ['bad_value', 'This file is not a project of the studio’s (.charaproj).'],
  'project-large': ['bad_value', 'This project holds more than can be taken in.'],
  'project-much': ['cannot_do', 'This is more than one project file can hold. Nothing was written.'],
  'package-older': ['bad_value', 'A figure in it is in a format older than the studio reads.'],
  'library-changed': ['busy', 'Something it goes with was removed meanwhile. Open it again.'],
  'project-broken': ['bad_value', 'This project file is damaged.'],
  'project-figure': ['bad_value', 'This project is a figure’s own, with no film. Bring it in with manage_figure, bring_in.'],
  'film-not-one': ['bad_value', 'This file is not a film of the studio’s (.charaproj, or .charafilm).'],
  'film-large': ['bad_value', 'This film file holds more than can be taken in.'],
  'film-broken': ['bad_value', 'This film file is damaged.'],
  'not-a-film': ['cannot_do', 'This film cannot be read.'],
  'film-newer': ['needs_update', 'This film was made with a newer studio. Ask the user to update.'],
  'no-sound': ['cannot_do', 'There is no sound in the film there.'],
  'no-encoder': ['cannot_do', 'This computer cannot make an MP4.'],
  'no-sound-encoder': ['cannot_do', 'This computer’s system cannot make an MP4 with sound. Ask the user to update it.'],
  'draft-not-kept': ['cannot_do', 'There is no room on this computer to keep what is unsaved on the figure that is open. Ask the user to save it or discard it first.'],
  'figure-not-here': ['cannot_do', 'The figure of this film is not on this computer. The film is open: give it another (open_project with figure), or ask the user to add theirs.'],
  'figure-closed': ['busy', 'The user opened another figure meanwhile. get_project tells which (figure_open).'],
  'no-master': ['cannot_do', 'This package does not say what it was made from: her pictures cannot be drawn over.'],
  'no-image-service': ['cannot_do', 'The user has connected no image service, so nothing can be drawn by words. They can connect one in the studio’s settings; or draw over the layer yourself: edit_figure, redraw with code.'],
  stopped: ['stopped', 'It was stopped. Nothing of it is left.'],
  'asked-already': ['busy', 'The user is being asked something already. Try again once they have answered.'],
  'livliv-action': ['cannot_do', 'A character of LivLiv’s or Catchlight’s is for films only: no actions, no lines of dialogue. Use one of the other figures.'],
  'livliv-not-one': ['bad_value', 'This file is not a LivLiv character (.livliv).'],
  'livliv-newer': ['needs_update', 'This character was made for a newer LivLiv player than the studio has.'],
  'livliv-large': ['bad_value', 'This character is larger than can be taken: its file (256 MB at most), or its pictures once unpacked.'],
  'livliv-figure-large': ['cannot_do', 'This character’s pictures are too large for a figure to be made of it. It can still be put in a film as it is.'],
  'livliv-figure-slow': ['cannot_do', 'Making a figure of this character took more than three minutes and was stopped. Nothing was made. It can still be put in a film as it is.'],
  'livliv-no-face': ['cannot_do', 'This character’s face is not drawn apart from the rest: no figure can be made of it. It can still be put in a film as it is.'],
  'livliv-no-figure': ['cannot_do', 'No figure can be made of this character, by how it is put together. It can still be put in a film as it is.'],
  'livliv-broken': ['bad_value', 'This character’s file is damaged: something it names is not in it, or cannot be read.'],
  'catchlight-not-one': ['bad_value', 'This file is not a Catchlight character (.clm).'],
  'catchlight-older': ['bad_value', 'This character’s file is of an older kind than Catchlight’s player reads. Whoever made it can save it again in a newer Catchlight.'],
  'catchlight-newer': ['needs_update', 'This character was made for a newer Catchlight player than the studio has.'],
  'catchlight-large': ['bad_value', 'This character is larger than can be taken: its file (256 MB), or what is in it once unpacked.'],
  'catchlight-broken': ['bad_value', 'This character’s file is damaged, or Catchlight’s player cannot read it.'],
  'catchlight-still': ['bad_value', 'This character has none of the controls of Catchlight’s that a film moves (mouth_open, and those of the head, body, brows, cheeks and gaze), so nothing of it would move. Whoever made it can add them in Catchlight.'],
  'action-alone': ['cannot_do', 'An action is of one figure alone. Begin a film with open_project for several.'],
  'figure-lost': ['failed', 'The computer took the graphics away. Try once more, then tell the user.'],
  covered: ['busy', 'The user has something open in the studio. Try again once they have closed it.'],
  'no-face': ['bad_value', 'No face is seen in this video for long enough. One face, seen from the front and well lit, is read best.'],
  'performance-long': ['bad_value', 'The video is longer than 10 minutes. Ask the user for a shorter one.'],
  'face-reader': ['failed', 'What reads a face could not be started. Ask the user to open the studio again.'],
  'after-end': ['bad_value', 'Less than half a second is left from at on: the film is as long as what is heard in it, or the action as it was set. Give an earlier one.'],
  'reading-busy': ['busy', 'Another performance is being read. Try again when it is done.'],
  stuck: ['failed', 'It stood still and was ended. No file was left. Try once more, then tell the user.'],
}

/** What there is nothing for in a character of others', told by the names of the parts. */
/** Said of a film whose mouth's row does nothing on whoever is in it. */
const muteOf = (her: { without: readonly Lack[] } | null) => (her?.without.includes('mouth') ? { mouth_not_seen: 'This character has no mouth that moves: the shapes are on the row, and do nothing on it. Tell the user.' } : {})
const notFor = (without: readonly Lack[]) => `This character cannot do: ${without.map(part => (part === 'light' ? 'light and wind' : part)).join(', ')}.`
const LIVLIV_LIGHT_OFF = 'This film has lighting for LivLiv characters turned off; ask the user to enable it in film settings.'
/** Said of what does nothing on a character (whyNot), and what there is of it. */
function whyNotTold(why: Why, can: Can | null): string {
  const listed = (own: readonly { id: string }[] = []) => own.map(({ id }) => ownKind(id)).join(', ') || 'none'
  if (why === 'unlit') return LIVLIV_LIGHT_OFF
  if (why === 'no-face') return `A face that is not one of this figure’s own faces; there are ${listed(can?.own)}.`
  if (why === 'no-toggle') return `A toggle that is not available on this figure; there are ${listed(can?.toggles)}.`
  return notFor(can!.without)
}

/** A tool that changes or takes apart a figure has nothing to do with a character of others'; but one of LivLiv's can be made a figure of. */
function refuseCharacter(tool: string, { figure, action }: Record<string, unknown>): void {
  const kind = typeof figure === 'string' ? characterOf(figure)?.kind : undefined
  if (!kind || tool === 'open_project' || tool === 'get_figure' || (action === 'convert' && kind === 'livliv')) return
  throw new NotDone('cannot_do', `A character of ${MAKERS[kind].name}’s can only be put in a film (open_project) and read (get_figure): it is not changed, exported or removed by you. ${kind === 'livliv' ? 'manage_figure with convert makes a figure of it that can be changed.' : 'Nor can a figure be made of it.'}`)
}

const isCharacterFile = (args: Record<string, unknown>): args is { path: string } => args.action === 'bring_in' && typeof args.path === 'string' && kindOfFile(args.path) !== undefined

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
  /** A face is read off a video for it. */
  reads?: boolean
  /** It copies a film file. */
  files?: boolean
  ended: Promise<unknown>
}

/** So many sheets of pictures are written at a time: 1200 frames, more than anyone looks through. */
const SHEETS = 20

interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

/** The faces there are for one drawn for `looks`. */
const facesFor = (looks: readonly Drawn[]) => KINDS.face.filter(kind => !isLook(kind) || looks.includes(kind))
/** The kinds of `part`, any but her face; without the one of an arm that comes up where none does, and of what a player has of its own `acts` only. */
const bodyFor = (part: Part, lifts: boolean, acts: readonly string[] = []): readonly string[] => (KINDS[part] as readonly string[]).filter(kind => (lifts || kind !== 'beat') && (!isAct(kind) || acts.includes(kind)))
/** What LivLiv's own moves are, for one who has not seen them. */
const ACTS_TOLD = {
  of_the_body: {
    'perk': 'two little bobs, chin up: glad', 'lean-in': 'the head tilts, she leans in: curious, fond', 'giggle': 'head back, eyes narrowed, a few bobs', 'hop': 'a small jump', 'come-closer': 'she comes nearer', 'step-back': 'she draws back, brows up',
    'fidget': 'sways a little, eyes down: shy', 'turn-away': 'the face turns aside, the eyes come back at the end: shy', 'look-away': 'the eyes and a little of the head aside',
    'droop': 'the head sinks slowly with a long breath out: sad', 'cast-down': 'eyes down and aside: sad', 'bow': 'a shallow bow, eyes shut',
    'huff': 'turns off, chin up, a look back: offended', 'glare': 'head down, eyes up from under the brows', 'squint': 'a narrowed look', 'skeptical': 'one brow up, a side glance',
    'ponder': 'eyes up and aside, the head tilts: thinking', 'blinks': 'two quick blinks, then a bob: taken aback', 'gasp': 'brows high, a small round mouth', 'flinch': 'eyes squeezed shut, shrinks, then looks again', 'tremble': 'a quick small shiver',
  } satisfies Record<Act, string>,
  how: 'Moves of LivLiv’s own player, of the part body, for its characters only. Each is done once, there and back, and added to whatever else she does; usual has how long each takes, repeat is for more than once, amount how far, side (L, R) which way it goes in the picture, for those whose usual has a side.',
}

export class Agent {
  private readonly looker: Looker
  private readonly scenes: AgentScenes
  private readonly her: AgentFigure
  private readonly library: AgentLibrary
  private readonly livliv: AgentLivLiv | null
  private jobs: Job[] = []
  private made = 0

  constructor(
    private readonly host: StudioHost,
    private readonly bench: Bench,
    /** Has the page show the film. */
    private readonly onShow: () => void,
    /** Where the figure is that is open to be changed. */
    desk: FigureDesk | null = null,
    painter?: () => Promise<Painter>,
    livliv: { account: LivLivAccount, shelf: LivLivShelf } | null = null,
  ) {
    this.looker = bench.looker
    bench.onExport = () => this.looker.leave()
    this.scenes = new AgentScenes(bench, this.looker)
    this.her = new AgentFigure(host, desk, painter)
    this.livliv = livliv && new AgentLivLiv(bench, livliv.account, livliv.shelf)
    this.library = new AgentLibrary(host, this.her, () => this.host.figures())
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
    const job: Job = { id: `j${++this.made}`, tool, from, stop: why => stopping.abort(why), answer: null, ...(tool === 'add_media' && args.as === 'performance' ? { reads: true } : {}), ...((tool === 'open_project' && args.file !== undefined) || (tool === 'export' && args.what === 'file') ? { files: true } : {}), ended: Promise.resolve() }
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

  /** Those told of already, the last few. */
  private past: { id: string, from: number, answer: AgentAnswer }[] = []

  private forget(jobs: readonly Job[]) {
    this.jobs = this.jobs.filter(job => !jobs.includes(job))
  }

  /** Ends all that goes on, and nothing more is changed: the user has cut the AIs off. */
  stop() {
    for (const job of this.jobs) job.stop()
    this.jobs = []
    this.past = []
  }

  private told({ id, tool, answer, reads, files }: Job): Record<string, unknown> {
    const share = files ? this.bench.state.filing?.share : tool === 'export' ? this.bench.state.exporting?.share : tool === 'export_figure' ? this.library.recorded ?? undefined : reads ? this.bench.state.reading?.share : undefined
    const going = ['add_media', 'draft_timeline', 'fit_mouth'].includes(tool) ? this.bench.state.going : null
    return answer ? { job: id, tool, state: 'done' } : { job: id, tool, state: 'running', ...(share === undefined ? {} : { done: Math.round(share * 100) / 100 }), ...(going ? { line: going.at, of: going.of } : {}), how: `Call job with action wait.${tool === 'export' ? ' Tell the user not to minimise the studio’s window meanwhile: it slows the export.' : ''}` }
  }

  private async job({ job: id, action = 'wait' }: { job: string, action?: string }, from: number): Promise<AgentAnswer> {
    const job = this.jobs.find(job => job.id === id && job.from === from)
    const had = job ? undefined : this.past.find(job => job.id === id && job.from === from)
    if (had) return had.answer
    if (!job) return { ok: false, code: 'not_found', how: 'There is no such job: it was told of long ago, or the studio was opened again since. Read the project.' }
    if (action === 'cancel' && !job.answer) {
      if (!STOPPABLE.includes(job.tool) && !job.reads && !job.files) return { ok: false, code: 'cannot_do', how: 'Only an export, a check, a film file being opened, a change to the figure, a performance being read or a question to the user can be stopped. This ends by itself soon.' }
      job.stop(CANCELLED)
    }
    if (action !== 'get') await settledWithin(job.ended, WAITED)
    if (!job.answer) return { ok: true, data: this.told(job) }
    this.forget([job])
    // Asked again, it is told again, but for the pictures: those are large.
    const { answer } = job
    this.past = [...this.past, { id, from, answer: answer.ok ? { ok: true, data: answer.data } as AgentAnswer : answer }].slice(-PAST)
    return answer
  }

  private async run(tool: string, checked: Record<string, unknown>, by: By): Promise<Done> {
    // What each takes, `answer` has seen to by tools.json.
    const args = checked as never
    refuseCharacter(tool, checked)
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
      case 'plan_film': return this.plan(args, by)
      case 'write_scene': return this.writeScene(args, by)
      case 'read_scene': return { data: await this.scenes.read(args as { scene?: string, example?: ReadyScene, kept?: string }, checked.plan ? this.works(true) : this.bench.state.store, by.id!) }
      case 'add_media': return this.addMedia(args, by)
      case 'draft_timeline': return this.fit(args, true, by)
      case 'fit_mouth': return this.fit(args, false, by)
      case 'export': return this.export(args, by)
      case 'undo': return this.undo(args, by)
      case 'open_figure': return this.openFigure(args, by)
      case 'edit_figure': return this.her.edit(args, by)
      case 'look_figure': return this.lookFigure(args)
      case 'export_figure': return this.exportFigure(args, by)
      case 'manage_figure': {
        if (checked.livliv !== undefined) {
          if (checked.action !== 'bring_in') throw new NotDone('bad_value', 'livliv goes with action bring_in only.')
          if (checked.path !== undefined) throw new NotDone('bad_value', 'Give path or livliv, not both.')
          return this.bringLivLiv(checked.livliv as { shelf: Shelf, id: string }, by)
        }
        return isCharacterFile(checked) ? this.bringCharacter(checked.path, by) : this.library.manage(args, by)
      }
      case 'ask_user': return this.library.ask(args, by)
      case 'save_figure': return this.her.save(args, by)
      case 'finish_remark': return this.finish(args, by)
      default: throw new NotDone('not_found', `There is no tool ${tool}.`)
    }
  }

  private store(): FilmStore {
    const { store } = this.bench.state
    if (!store) throw new Error('no-film')
    return store
  }

  /** The film that is open, or its plan. */
  private works(plan = false): Works {
    return plan ? new PlanWorks(this.bench, this.store()) : new FilmWorks(this.bench, this.store())
  }

  /** The revision a `base_rev` names, of the film as it is open now. */
  private read(base: string | undefined): number | undefined {
    if (base === undefined) return undefined
    const store = this.store()
    const [opening, rev] = base.split('.')
    if (opening !== store.opening || !(Number(rev) >= 1 && Number(rev) <= store.rev)) throw new NotDone('changed_meanwhile', 'base_rev is not of the film that is open now. Read the project and decide again. Nothing was done.', { rev: revOf(store) })
    return Number(rev)
  }

  private async figures(): Promise<{ here: Figure[], aside: Figure[] }> {
    const all = await this.host.figures()
    return { here: all.filter(({ aside }) => !aside), aside: all.filter(({ aside }) => aside) }
  }

  private async project({ rows, from = 0, to = Infinity, words_from: wordsFrom = 0, words_whole: whole = false, sounds = false, plan = false }: { plan?: boolean, rows?: string[], from?: number, to?: number, words_from?: number, words_whole?: boolean, sounds?: boolean }, by: By): Promise<Done> {
    const jobs = this.jobs.filter(({ tool, from }) => tool !== 'get_project' && tool !== 'open_project' && from === by.id)
    const [{ here, aside }, films] = [await this.figures(), await this.bench.list()]
    if (this.bench.film) await designed(this.bench.film)
    const opened = this.her.shortly()
    const about = this.her.about(here)
    const unsavedOf = (figure: Figure) => (about.unsaved.has(figure.key) ? { unsaved: true } : {})
    const livliv = await this.livliv?.list()
    const others = {
      ...about.told,
      ...(livliv ? { livliv } : {}),
      ...(opened ? { figure_open: opened } : {}),
      films: films.slice(0, MOST_FILMS).map(({ id, name, action, lines }) => ({ id, source_name: name, ...(action ? { action } : {}), ...(lines ? { dialogue: true } : {}) })),
      ...(films.length > MOST_FILMS ? { films_left_out: films.length - MOST_FILMS } : {}),
      figures: [...here.map(figure => ({ key: figure.key, source_name: figure.name, versions: figure.versions.length, ...unsavedOf(figure) })), ...this.bench.state.characters.map(character => ({ key: characterKey(character), source_name: character.about.name, [character.kind ?? 'livliv']: true }))],
      ...(aside.length > 0 ? { figures_put_aside: aside.map(({ key, name }) => ({ key, source_name: name })) } : {}),
      ...(jobs.length > 0 ? { jobs: jobs.map(job => this.told(job)) } : {}),
    }
    const { store, her, loading, exporting, playing } = this.bench.state
    if (!store) return { data: { project: null, how: 'No film is open. Begin one with open_project.', ...others } }
    const { film } = plan ? this.works(true) : store
    // The user goes on while sounds are listened to: it is of the film as it is told here.
    const rev = revOf(store)
    // A ready action the user has opened and not changed: it is gone once another is opened.
    const kept = store.rev > 1 || films.some(({ id }) => id === film.id)
    const inRange = film.segments.filter(segment => endOf(segment) > from && segment.start < to && (rows ? rows.includes(segment.row) : segment.row !== 'mouth' && !(film.action?.lines && segment.row === 'sound'))).sort((a, b) => a.start - b.start)
    const given = inRange.slice(0, MOST_SEGMENTS)
    const mouth = film.segments.filter(({ row, who }) => row === 'mouth' && who === undefined)
    const own = film.figure && here.find(({ key }) => key === film.figure!.key)
    const newer = own && current(own) !== film.figure!.package ? current(own) : null
    const heard = sounds ? await this.heard(film, from, to) : null
    const written = film.action ? await this.written(film) : { mp4: { short_sides: sidesFor(film.frame), at_most_mb: Object.fromEntries(QUALITIES.map(quality => [quality, Math.ceil(megabytesOf(film, { ...asItIs(film), quality }))])) } }
    return {
      data: {
        rev,
        project: {
          id: film.id, source_name: film.name, ...(kept ? {} : { only_looked_at: true }), ...(film.action ? { action: { ...film.action, ...(film.action.lines ? {} : { frames: framesOf(film) }) } } : {}), seconds: film.seconds, frame: film.frame, stand: film.stand,
          figure: film.figure ? { key: film.figure.key, source_name: film.figure.name, version: film.figure.package, ...(film.figure.livliv ? { livliv: film.figure.livliv } : {}), ready: her !== null, ...(her ? {} : loading ? { loading: true } : { how: 'She could not be loaded. Put her in again with open_project.' }), ...(newer ? { newer_version: newer } : {}), ...this.idle(film, undefined), ...(mouth.length > 0 ? muteOf(her) : {}) } : null,
          ...(film.mouthShift ? { mouthShift: film.mouthShift } : {}), ...(film.mouthSize !== undefined ? { mouthSize: film.mouthSize } : {}), ...(film.fades ? { fades: film.fades } : {}), ...(film.draft ? { draft: film.draft } : {}), ...(film.captions ? { captions: film.captions } : {}), ...(film.lettering ? { lettering: film.lettering, ...designOf(film) } : {}), ...(film.noShots ? { no_shots: 'There are to be none: they were taken out, or a draft was made without. A draft makes none until shots is true.' } : {}),
          ...written,
          // The kinds of shots there are for her where she stands, and how many times nearer each is.
          ...(her && !film.action ? { shots: framingsOf({ ...film, stand: standsMost(film) }, her.run) } : {}),
        },
        ...(film.others ? { cast: this.cast(film, from, to), drawn_from_back_to_front: inOrder(film).map(idOf) } : {}),
        ...(film.words ? { words: await this.words(film, wordsFrom, whole) } : {}),
        ...(film.action?.lines ? await this.lines(film, from, to) : {}),
        ...musicOf(film, from, to),
        ...heard,
        media: Object.entries(film.media).map(([id, { name, kind, seconds, width, height }]) => ({ id, kind, source_name: name, seconds, width, height })),
        ...(film.recordings ? { recordings: Object.entries(film.recordings).map(([id, { name, seconds }]) => ({ id, source_name: name, seconds })) } : {}),
        missing: this.bench.state.missing,
        ...(film.scenes ? { scenes: this.scenes.list(film) } : {}),
        ...(store.film.plan ? { plan: planTold(store.film), ...(plan ? { these_are_of_the_plan: otherIn(store.film) } : {}) } : {}),
        segments: given.map(this.plainIn(film)),
        ...(inRange.length > given.length ? { next_from: inRange[MOST_SEGMENTS].start } : {}),
        mouth: { shapes: mouth.length, ...(mouth.length > 0 ? { spoken: spoken(mouth, from, to) } : {}) },
        user: { looks_at: this.bench.time, playing, ...chosenOf(this.bench.chosen), exporting: exporting !== null },
        ...remarksTold(ofFilm(film.id), film.frame, ({ at = 0, plan }) => ({ ...(plan === undefined ? {} : { of_the_plan: plan === true ? 'all of it' : plan }), at: Math.round(at * 1000) / 1000, on_then: film.segments.filter(segment => segment.row !== 'mouth' && segment.row !== 'sound' && at >= segment.start && at < endOf(segment)).slice(0, 12).map(({ id }) => id) }), ({ plan }) => plan === undefined || store.film.plan !== undefined),
        lately: store.recent.slice(-8).map(({ rev, by, label, touched }) => ({ rev: `${store.opening}.${rev}`, by: by.name ?? 'the user', label, touched: touched.slice(0, 8) })),
        ...others,
      },
    }
  }

  /** What `film` has for `who` that there is nothing for in them: put in for another figure, it stays, for when that one is back. */
  private idle(film: Film, who: Who): object {
    const her = this.bench.member(who)
    /** What does nothing, by why. */
    const idle = new Map<string, string[]>()
    for (const segment of film.segments) {
      const why = segment.who === who && segment.part ? whyNot(film, her, segment) : null
      if (why) idle.set(whyNotTold(why, her), [...idle.get(whyNotTold(why, her)) ?? [], segment.id])
    }
    const all = [...idle.values()].flat()
    if (all.length === 0) return {}
    return { does_not_do: all.slice(0, MOST_NOTES), does_not_do_how: `${all.length} segments of this film do nothing on ${film.others ? idOf(who) : 'her'}: ${[...idle.keys()].join(' ')} They stay, for another figure. Tell the user.` }
  }

  private notesOn(film: Film, changed: readonly Segment[]): { notes?: string[] } {
    // Of one that is not loaded yet nothing is known.
    const { notes = [] } = notesOn(film, changed, (who) => {
      const run = this.bench.member(who)?.run
      return run ? run.rises ?? AS_ANYONE : null
    })
    const bare = changed.filter(({ mask, only }) => isPart(mask) && !this.bench.has(mask, only === 'all' ? undefined : only))
    const all = [...notes, ...(bare.length > 0 ? [`Nothing is seen of ${bare.map(({ id, mask }) => `${id} (mask ${mask})`).join(', ')}: no figure it is on has that part. get_figure tells what there is of each, in roles.`] : [])]
    return all.length > 0 ? { notes: all } : {}
  }

  /** Everyone in the film, where they stand and when they are seen. */
  private cast(film: Film, from = 0, to = Infinity): object[] {
    return everyone(film).map(who => {
      const own = filmOf(film, who)
      const her = this.bench.member(who)
      const shows = showsOf(film, who)
      const mouth = own.segments.filter(({ row }) => row === 'mouth')
      return {
        id: idOf(who), key: own.figure!.key, source_name: own.figure!.name, version: own.figure!.package, ...(own.figure!.livliv ? { livliv: own.figure!.livliv } : {}), ready: her !== null, stand: own.stand,
        seen: shows.length === 0 ? 'all along' : shows.map(({ start, duration, stand, ...rest }) => ({ from: start, to: thousandths(start + duration), ...comesAndGoes(rest), ...(stand ? { stand, ...(her ? { shots: framingsOf({ ...own, stand }, her.run) } : {}) } : {}) })),
        voice: own.segments.some(({ kind, who: whose }) => kind === 'voice' && whose === who) ? 'their own' : own.segments.some(({ kind }) => kind === 'voice') ? 'goes by that of c1' : null,
        ...(own.draft ? { draft: own.draft } : {}), ...(who !== undefined && own.words && own.words !== film.words ? { source_words: own.words.text } : {}),
        ...(her ? { shots: framingsOf({ ...own, stand: standsMost(own) }, her.run) } : {}),
        ...(who === undefined ? {} : this.idle(film, who)),
        ...(mouth.length > 0 ? { mouth: { shapes: mouth.length, spoken: spoken(mouth, from, to) }, ...(who === undefined ? {} : muteOf(her)) } : {}),
      }
    })
  }

  /** Whom `id` names in `film`. */
  private whoIn(film: Film, id: string | undefined): Who {
    const who = whoOf(id)
    if (who !== undefined && !otherOf(film, who)) throw new NotDone('not_found', `There is no figure ${id} in the film: ${everyone(film).map(idOf).join(', ') || 'it has none'}. get_project lists them in cast.`)
    return who
  }

  private async words(film: Film, from = 0, whole = false): Promise<Record<string, unknown>> {
    const { words } = film
    const lines = linesOf(words!.text)
    const read = words!.language === 'en' ? null : await readingsOf(this.host, words!).catch(() => null)
    // Of what has no reading her mouth makes nothing.
    const mute = read ? unreadIn(lines.map(({ text }) => text), read, words!) : []
    return { language: words!.language, ...(mute.length > 0 ? { without_reading: { lines: mute.length, first: mute[0], how: 'Kanji or hanja are left in read_as of these lines: no reading was found, and her mouth passes over them. Give readings (add_media: words), then fit_mouth.' } } : {}), ...(whole ? { source_text: words!.text } : {}), lines: lines.slice(from, from + MOST_LINES).map(({ text, at, until }, index) => ({ source_text: text, ...(at === undefined ? {} : { at }), ...(until === undefined ? {} : { until }), ...(read ? { read_as: read[from + index] } : {}) })), ...(lines.length > from + MOST_LINES ? { words_go_on_from: from + MOST_LINES } : {}), ...(words!.readings && Object.keys(words!.readings).length > 0 ? { readings: words!.readings } : {}) }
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
      lines: given.map(({ id, name, start, duration, text, media }, index) => ({ id, source_name: name, start, seconds: duration, ...(this.bench.state.missing.includes(media!) ? { missing: true } : {}), ...(text ? { source_text: text, ...(read ? { read_as: read[index] } : {}) } : { by_sound_only: true }) })),
      ...(inRange.length > given.length ? { lines_go_on_from: inRange[MOST_LINES].start } : {}),
    }
  }

  /** How loud each sound is along the film, and of the voice where something is said: what the user sees of them. */
  private async heard(film: Film, from: number, to: number): Promise<{ sounds: object[], sounds_go_on_from?: number }> {
    await this.bench.loadMedia()
    const { sounds } = this.bench
    const [begin, end] = [Math.max(0, from), Math.min(film.seconds, to)]
    const each = Math.max(LEAST_LEVEL, Math.ceil((end - begin) / MOST_LEVELS * 100) / 100)
    const said = film.segments.some(({ kind }) => kind === 'voice') ? await this.bench.hearing.hear(film, sounds, { said: null, lines: [], mouth: false, captions: false }) : null
    const phrases = said?.phrases.filter(phrase => phrase.end > begin && phrase.start < end) ?? []
    const all = film.segments.filter(segment => segment.row === 'sound' && segment.start < end && endOf(segment) > begin).sort((a, b) => a.start - b.start)
    const told = all.slice(0, MOST_LINES).map(segment => {
      const sound = sounds.get(segment.media!)
      if (!sound) return { segment: segment.id, kind: segment.kind, missing: true }
      const [first, last] = [Math.max(begin, segment.start), Math.min(end, endOf(segment))]
      const loud = loudness(sound)
      const within = phrases.filter(phrase => phrase.end > first && phrase.start < last)
      return {
        segment: segment.id, kind: segment.kind,
        ...(segment.kind === 'voice' ? { said: within.slice(0, MOST_LEVELS).map(phrase => ({ start: thousandths(phrase.start), end: thousandths(phrase.end), db: Math.round(phrase.loud * 10) / 10 })), ...(within.length > MOST_LEVELS ? { said_goes_on_from: thousandths(within[MOST_LEVELS].start) } : {}) } : {}),
        levels_from: thousandths(first), levels_each: each,
        levels: Array.from({ length: Math.max(1, Math.ceil((last - first) / each - 1e-6)) }, (_, index) => {
          const at = (segment.into ?? 0) + first - segment.start + index * each
          return Math.round(loud.between(at, at + each - 0.005) * 100) / 100
        }),
      }
    })
    return { sounds: told, ...(all.length > MOST_LINES ? { sounds_go_on_from: all[MOST_LINES].start } : {}) }
  }

  /** What an action comes to once it is written: how large its frames can be on a sheet, and what else can go with it. */
  private async written(film: Film): Promise<Record<string, unknown>> {
    if (!film.action!.sheet || film.action!.lines) return {}
    const beside = await this.bench.besides(film).catch(() => null)
    const others = await this.bench.others().catch(() => [])
    return {
      drawn_at: this.bench.drawnAt(film, beside ?? []),
      ...(beside ? {} : { with_how: REASONS['action-lost'][1] }),
      can_go_with: others.slice(0, MOST_FILMS).map(({ id, name }) => ({ id, source_name: name })),
    }
  }

  /** Has a segment of `film` told as `plain` does, a shot with what of the frame it is of, before it moves. */
  private plainIn(film: Film): (segment: Segment) => Record<string, unknown> {
    const her = this.bench.state.her?.run
    const cuts = cutsOf(film)
    return segment => {
      if (segment.row === 'caption' && cuts.has(segment.id)) return { ...plain(segment), cuts: cuts.get(segment.id) }
      if (segment.row !== 'camera' || !her) return plain(segment)
      const { x, y, width, height } = aimOf(film, her, segment)
      const share = (value: number, of: number) => Math.round(value / of * 1000) / 1000
      return { ...plain(segment), sees: { left: share(x, film.frame.width), top: share(y, film.frame.height), right: share(x + width, film.frame.width), bottom: share(y + height, film.frame.height) } }
    }
  }

  private async figure({ figure: key, bones, code, ...more }: { figure?: string, bones?: boolean, code?: string, versions?: boolean, compare?: string[], health?: boolean }): Promise<Done> {
    const film = this.bench.film?.figure
    const { opened } = this.her
    key ??= film?.key ?? opened?.key
    if (key !== undefined && characterOf(key)) return this.character(key)
    if (!key) throw new NotDone('cannot_do', 'The film has no figure. Name one by its key, from get_project.')
    const { here } = await this.figures()
    const figure = here.find(figure => figure.key === key)
    const shown = figure?.versions[figure.shown ?? figure.versions.length - 1]
    const isOpen = key === opened?.key
    const told = await this.library.more(key, more)
    if (code !== undefined && !isOpen) throw new NotDone('cannot_do', 'Code is read of the figure that is open to be changed: open_figure first.')
    if (bones && !isOpen) throw new NotDone('cannot_do', 'Bones are read of the figure that is open to be changed: open_figure first.')
    const id = isOpen ? opened!.version : key === film?.key ? film.package : shown
    if (!id) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    const playback = (await this.host.manifest(id)).anime25dPlayback as Parameters<typeof gesturesOf>[0]
    const hands = gesturesOf(playback)
    const waves = wavesOf(playback)
    const flatOf = (side: 'L' | 'R') => hands[side].filter(gesture => !playback.layers.some(layer => layer.role === 'arm-variant' && layer.side === side && layer.armVariant?.gesture === gesture && layer.armVariant.model))
    const flat = { L: flatOf('L'), R: flatOf('R') }
    return {
      data: {
        key, source_name: figure?.name ?? film?.name, version: id, versions: figure?.versions ?? [id],
        full_body: typeof (playback as { anchors?: { groundY?: unknown } }).anchors?.groundY === 'number',
        gestures: { L: hands.L, R: hands.R, ...(hands.L.length + hands.R.length === 0 ? { how: 'No gesture was drawn for her. Do without; the user can draw some on the website.' } : {}) },
        ...(flat.L.length + flat.R.length > 0 ? { drawn_flat: { ...flat, how: 'These arms have no bones: they are seen as they were drawn, and what is worn on the hand is not. Raised, they do not wave.' } } : {}),
        // As her player has it: seen near, a hand waves slower.
        ...(waves.length > 0 ? { waves: { hands: waves, a_second: playback.layers.some(layer => layer.armVariant?.gesture === 'wave' && layer.armVariant.model && 'restHand' in layer.armVariant.model) ? 1.6 : 1.15, how: 'How often a hand to and fro in a wave by itself: rate is times that, reach how far. To wave with music, have it go to and fro once in a beat or two.' } } : {}),
        ...madeTold(playback),
        curves: curvesTold(controlsOf(playback as Playback)),
        roles: { of: askable((playback as unknown as Playback).layers.map(({ role }) => role as string)), how: 'What she is drawn of beside her face, for parts of a scene.' },
        kinds: Object.fromEntries((Object.keys(KINDS) as Part[]).filter(part => part !== 'gesture' && part !== 'toggle').map(part => [part, part === 'face' ? facesFor(looksOf(playback)) : bodyFor(part, liftsOf(playback).length > 0)])),
        rises_to: risesOf(playback as Playback),
        usual: { ...usuals(), caption: { fadeIn: CAPTION_FADE, fadeOut: CAPTION_FADE } },
        ...told,
        ...(isOpen ? { edit: await this.her.told(bones, code) } : opened ? { open_to_be_changed: { key: opened.key, source_name: opened.name, how: 'This is another figure than the one read here. To change that one, read it by its key.' } } : {}),
        ...(!isOpen && here.some(figure => figure.key === key) ? { pieces: takeable(playback as Playback), how: madeOf(playback) ? 'Its licence keeps these to figures made of the same character: they cannot be put on another.' : 'These can be put on another figure with edit_figure: add, with this figure’s key and the piece’s id.' } : {}),
        ...(isOpen && key === film?.key && film.package !== id ? { in_the_film: film.package } : {}),
      },
    }
  }

  /** A character of others': what it can do in a film, and on what terms it is. */
  private async character(key: string): Promise<Done> {
    const openFilm = this.bench.film
    /** Each of it in the film that is open. */
    const members = openFilm ? everyone(openFilm).map(who => ({ who, figure: figureOf(openFilm, who)! })).filter(({ figure }) => figure.key === key) : []
    const about = this.bench.state.characters.find(character => characterKey(character) === key)?.about
    if (!about && members.length === 0) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    const { kind } = characterOf(key)!
    const { whole, faces, own = [], toggles = [], without } = await this.bench.characterCan(key)
    const kindOwn = ownTo(kind)
    const kindsOf = (part: Part): readonly string[] => {
      if (part === 'toggle') return toggles.map(({ id }) => ownKind(id))
      if (part === 'face') return facesFor([...looksOf({}), ...faces.filter(isLook)])
      return bodyFor(part, false, kindOwn.acts).filter(each => !lackedBy(without, part, each))
    }
    return {
      data: {
        key, source_name: about?.name ?? members[0].figure.name, [kind]: true, full_body: whole,
        ...(about ? { source_author: about.author, source_license: about.license } : {}),
        gestures: { L: [], R: [], how: notFor(without) },
        ...(kind === 'livliv'
          ? {
              faces_drawn: faces,
              own_faces: own.map(({ id, labels }) => ({ id: ownKind(id), source_name: faceName(id, labels, 'en') })),
              toggles: toggles.map(({ id, labels, group, defaultOn }) => ({ id: ownKind(id), source_name: nameIn(id, labels, 'en'), source_group: group ? line(group, 64) : null, on: defaultOn })),
              ...(members.length > 0 ? { in_film: members.map(({ who, figure: { livliv } }) => ({
                who: idOf(who),
                toggles: Object.fromEntries(Object.entries(statesOf(toggles, livliv?.toggles)).map(([id, on]) => [ownKind(id), on])),
                feel: Object.fromEntries(FEELS.map(name => [name, livliv?.feel?.[name] ?? 1])),
              })) } : {}),
              ...(openFilm && !lightsLivLiv(openFilm) ? { light_off_in_film: LIVLIV_LIGHT_OFF } : {}),
            }
          : {}),
        kinds: Object.fromEntries((Object.keys(KINDS) as Part[]).filter(part => !without.includes(part)).map(part => [part, kindsOf(part)]).filter(([, kinds]) => kinds.length > 0)),
        ...(kindOwn.acts.length > 0 ? { own_moves: ACTS_TOLD } : {}),
        curves: curvesTold(kindOwn.controls),
        rises_to: AS_ANYONE,
        usual: { ...usuals(kindOwn.acts.length > 0), caption: { fadeIn: CAPTION_FADE, fadeOut: CAPTION_FADE } },
        how: `A character of ${MAKERS[kind].name}’s, drawn by ${MAKERS[kind].name}’s own player: for films only, not for actions, and it cannot be changed here${kind === 'livliv' ? `; manage_figure with convert makes a figure of it that can.${about?.watermark.kind === 'other' ? MARKS.other : ' The mark its file asks for is on the picture.'} Tell the user its author and terms (source_license) before the film is shown to others.` : '. Its file does not say who made it or on what terms: tell the user to make sure of that before the film is shown to others.'}`,
      },
    }
  }

  private async bringCharacter(path: string, by: By): Promise<Done> {
    refuseElsewhere(path)
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    return this.character(characterKey(await this.bench.takeCharacter(path)))
  }

  /** One of LivLiv's shelves, brought here. */
  private async bringLivLiv(asked: { shelf: Shelf, id: string }, by: By): Promise<Done> {
    if (!this.livliv) throw new NotDone('cannot_do', 'LivLiv shelves are not available here.')
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    return this.character(characterKey(await this.livliv.bring(asked, by.signal)))
  }

  private async lookFigure({ figure: key, ...asked }: Omit<Look, 'figure'> & { figure?: string }): Promise<Done> {
    if (key === undefined) return this.her.look(asked)
    const { here } = await this.figures()
    const figure = here.find(figure => figure.key === key)
    if (!figure) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    return this.her.look({ ...asked, figure })
  }

  private async openFigure({ figure: key, show }: { figure: string, show?: string }, by: By): Promise<Done> {
    const { here } = await this.figures()
    const figure = here.find(figure => figure.key === key)
    if (!figure) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    // It may take the user from the film.
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    return this.her.open(figure, by, () => this.bench.free(HELD), show)
  }

  /** One the user marked is done. */
  private async finish({ of, remark, said }: { of: string, remark: number, said: string }, by: By): Promise<Done> {
    // Named, not whichever is open: the user may have opened another since.
    return { data: finishRemark([ofFilm(of), ofFigure(of)].find(about => remarksOf(about).length > 0) ?? ofFilm(of), remark, said, by) }
  }

  private async look({ plan = false, at, from, to, count = 12, view = 'whole', size = 1200, tries, remark: number, who: id }: { plan?: boolean, who?: string, remark?: number, tries?: Try[], at?: number[], from?: number, to?: number, count?: number, view?: 'whole' | 'her' | 'face', size?: number }): Promise<Done> {
    const { film } = this.works(plan)
    const who = this.whoIn(film, id)
    if (who !== undefined && view === 'whole') throw new NotDone('bad_value', 'who goes with view her or face.')
    const last = Math.max(0, film.seconds - 1 / film.frame.fps)
    if (number !== undefined && [at, from, to, tries].some(given => given !== undefined)) throw new NotDone('bad_value', 'remark shows its own moment: give no at, from, to or tries with it.')
    if (number !== undefined && view !== 'whole') throw new NotDone('bad_value', 'remark is a place in the whole frame: give no other view with it.')
    const remark = number === undefined ? null : remarkOf(ofFilm(film.id), number)
    let times = at ?? [remark?.at ?? this.bench.time]
    if (!at && (from !== undefined || to !== undefined)) {
      const [begin, end] = [Math.min(last, from ?? 0), Math.min(last, to ?? last)]
      if (end <= begin) throw new NotDone('bad_value', `from must be before to, and before the film’s end (${film.seconds} s).`)
      times = Array.from({ length: count }, (_, index) => begin + (end - begin) * index / (count - 1))
    }
    // On the film's own frames, in order, each once.
    const { fps } = film.frame
    times = [...new Set(times.map(time => Math.round(Math.min(last, time) * fps) / fps))].sort((a, b) => a - b)
    // The user goes on while it is drawn.
    const rev = revOf(this.store())
    if (tries) {
      if (tries.length * times.length > 24) throw new NotDone('bad_value', `${tries.length} tries at ${times.length} moments are more than 24 pictures. Give fewer.`)
      const films = tries.map((each, index) => this.tried(film, each, index))
      await designed(films[0])
      const { image } = await this.looker.look(this.bench, { times, view, who, size, tries: films })
      // What is on at those moments: for the whole of each there is get_project.
      const on = (film: Film) => [...cutsOf(film)].flatMap(([segment, cuts]) => cuts.filter(({ from, to }) => times.some(time => time >= from && time < to)).map(cut => ({ segment, ...cut })))
      return { data: { rev, tries: films.map((film, index) => ({ try: index + 1, ...designOf(film), cuts: on(film) })), how: 'Nothing was changed. Set the one you take with edit_timeline.' }, image }
    }
    const framed = remark && boxIn(remark.area, film.frame)
    const { image, moments, stopped } = await this.looker.look(this.bench, { times, view, who, size, ...(plan ? { instead: film } : {}), ...(framed ? { framed } : {}) })
    // Where a picture or a video cannot be read there is only the ground: that is not how the film looks.
    const drawnWith = ({ id, scene, values = {} }: Segment) => (scene ? [...Object.values(values), ...(this.bench.scenes.known(id)?.params ?? []).map(param => values[param.key] ?? param.value)] : [])
    const unread = film.segments.filter(segment => { const { row, media, mask, covers, start, duration } = segment; return row !== 'sound' && [...mediaOf({ media, mask, covers }), ...drawnWith(segment)].some(id => typeof id === 'string' && film.media[id] !== undefined && this.bench.state.missing.includes(id)) && times.some(time => time >= start && time < start + duration) }).map(({ id }) => id)
    return { data: { rev, moments, ...(stopped.length > 0 ? { scenes_not_seen: stopped.map(({ segment, at, trouble }) => ({ segment, at: thousandths(at), ...stoppedAs(trouble, codeOn(film, segment)) })) } : {}), ...(unread.length > 0 ? { media_not_seen: unread, media_how: 'Their files cannot be read (get_project: missing): in this picture they are left out. Put them in again with add_media.' } : {}), ...(framed ? { framed, words: remark.words } : {}) }, image }
  }

  /** `film` as it would be with one of what is tried. */
  private tried(film: Film, { lettering, id, ...own }: Try, index: number): Film {
    const steps: AskedStep[] = [...(lettering ? [{ do: 'film', set: { lettering } }] : []), ...(id === undefined ? [] : [{ do: 'change', id, set: own }])] as AskedStep[]
    const wrong = lettering && against(LETTERING, lettering, `lettering of try ${index + 1}`)
    if (wrong) throw new NotDone('bad_value', wrong)
    if (steps.length === 0 && Object.keys(own).length === 0) throw new NotDone('bad_value', `Try ${index + 1} is empty: give lettering, or the id of a caption with take, layout or strong.`)
    if (id === undefined && Object.keys(own).length > 0) throw new NotDone('bad_value', `Try ${index + 1}: ${Object.keys(own).join(', ')} is of one caption: give its id. A take of the whole film goes in lettering.`)
    if (id !== undefined && !film.segments.some(segment => segment.id === id && segment.row === 'caption')) throw new NotDone('not_found', `There is no caption ${id}.`)
    const tried = steps.reduce((now, step) => done(now, [stepOf(step, index, now)], 'agent'), film)
    if (!tried.lettering) throw new NotDone('bad_value', 'The captions are plain ones: give lettering in the tries, {} as usual.')
    return tried
  }

  private async writeScene({ base_rev, plan, ...asked }: Writing & { base_rev: string, place?: Place, plan?: boolean }, by: By): Promise<Done> {
    await this.bench.loaded()
    return this.scenes.write(asked, { store: this.works(plan), read: this.read(base_rev), by })
  }

  private async check({ from = 0, to = Infinity, who: id, plan = false }: { plan?: boolean, from?: number, to?: number, who?: string }, by: By): Promise<Done> {
    const store = this.works(plan)
    const { film } = store
    const [begin, end] = [Math.max(0, from), Math.min(film.seconds, to)]
    if (end - begin < 0.1) throw new NotDone('bad_value', `from must be before to, and before the film’s end (${film.seconds} s).`)
    const rev = revOf(store)
    const found: Seen[] = []
    /** What is of the film is found of each of them. */
    const known = new Set<string>()
    for (const who of id === undefined ? everyone(film) : [this.whoIn(film, id)]) {
      for (const each of await this.looker.check(this.bench, { from: begin, to: end, who, signal: by.signal, ...(plan ? { instead: film } : {}) })) {
        const same = JSON.stringify(each)
        if (known.has(same)) continue
        known.add(same)
        found.push(film.others ? { ...each, who: idOf(who) } : each)
      }
    }
    if (id === undefined) {
      const scenes = await this.scenes.check(film, begin, end, by.signal)
      // Captions that a scene shows itself are not where they would be.
      const seen = found.filter(({ what, from, to }) => !(/^(caption|lettering)_/.test(what) && scenes.says.some(span => from >= span.from && to <= span.to)))
      found.splice(0, found.length, ...seen, ...scenes.found)
    }
    return { data: { rev, checked: { from: begin, to: end }, found: found.slice(0, MOST_FOUND), ...(found.length > MOST_FOUND ? { more: found.length - MOST_FOUND } : {}), ...this.notesOn(film, film.segments.filter(segment => segment.start < end && endOf(segment) > begin)), how: found.length === 0 ? 'Nothing was measured to be wrong. Whether it looks right, only look tells.' : 'Look at each before you change it: what is measured may be meant.' } }
  }

  private async open({ file, ...asked }: { file?: string, project?: string, new?: string, figure?: string, version?: string, action?: string, beside?: boolean, who?: string, base_rev?: string }, by: By): Promise<Done> {
    if (file === undefined) return this.openKept(asked, by)
    if (Object.keys(asked).length > 0) throw new NotDone('bad_value', 'file goes alone.')
    refuseElsewhere(file)
    const lost = await this.bench.takeFile(file, by.signal)
    this.onShow()
    const { data } = await this.project({}, by)
    return { data: { ...data, ...lostOf(lost) } }
  }

  private async openKept({ project, new: name, figure: key, version, action, beside = false, who: id, base_rev }: { project?: string, new?: string, figure?: string, version?: string, action?: string, beside?: boolean, who?: string, base_rev?: string }, by: By): Promise<Done> {
    if (project !== undefined && name !== undefined) throw new NotDone('bad_value', 'Give project or new, not both.')
    if (project === undefined && name === undefined && key === undefined) throw new NotDone('bad_value', 'Give project, new or figure.')
    if (action !== undefined && name === undefined) throw new NotDone('bad_value', 'action begins a new one: give new, its name, too.')
    const current = name === undefined && (project === undefined || project === this.bench.film?.id)
    const store = current ? this.store() : null
    if ((beside || id !== undefined) && !(current && key !== undefined)) throw new NotDone('bad_value', 'beside and who go with figure, for the film that is open.')
    if (beside && id !== undefined) throw new NotDone('bad_value', 'Give beside or who, not both.')
    if (beside && store!.film.action) throw new Error('action-alone')
    const who = store ? this.whoIn(store.film, id) : undefined
    if (current && key !== undefined && base_rev === undefined) throw new NotDone('bad_value', 'base_rev is needed to put another figure in the open film.')
    const read = current && key !== undefined ? this.read(base_rev) : undefined
    const { here } = await this.figures()
    const figure = here.find(figure => figure.key === key)
    const character = this.bench.state.characters.find(character => characterKey(character) === key)
    if (key !== undefined && !figure && !character) throw new NotDone('not_found', `There is no figure ${key}. get_project lists them.`)
    if (character && (action !== undefined || (current && store!.film.action))) throw new Error('livliv-action')
    if (version !== undefined && !figure?.versions.includes(version)) throw new NotDone('not_found', 'That figure has no such version. get_figure lists them.')
    if (project !== undefined && !current && !(await this.bench.list()).some(({ id }) => id === project)) throw new NotDone('not_found', `There is no film ${project}. get_project lists them.`)
    // She is had first: a film is not begun for one that cannot be.
    const ready = (figure ? await this.bench.ready(figure, figure.name, version) : character && await this.bench.readyCharacter(character)) ?? (action === undefined ? undefined : await this.bench.own())
    if (action !== undefined && !ready) throw new NotDone('bad_value', 'An action needs a figure. Name one by its key, from get_project.')
    refuseCut(by.signal)
    if (store && this.bench.state.store !== store) throw new Error('film-changed')
    if (action !== undefined) await this.bench.act(name!.trim() || action, action === 'lines' ? DIALOGUE : readyAction(action) ?? BLANK, ready!, { keep: true, signal: by.signal })
    else if (name !== undefined) await this.bench.create(name.trim() || 'Film', ready ?? undefined, by.signal)
    const lost = project !== undefined ? await this.bench.open(project, by.signal) : 0
    refuseCut(by.signal)
    this.onShow()
    if (ready && name === undefined) {
      if (beside && this.bench.film?.figure) await this.bench.joinFigure(ready, { by, read })
      else await this.bench.putFigure(ready, { by, read, who })
    }
    await Promise.all([this.bench.loaded(), this.bench.loadMedia()])
    const { data } = await this.project({}, by)
    return { data: { ...data, ...lostOf(lost) } }
  }

  private async edit({ base_rev, label, dry_run = false, steps, plan = false }: { plan?: boolean, base_rev: string, label: string, dry_run?: boolean, steps: AskedStep[] }, by: By): Promise<Done> {
    await this.bench.loaded()
    const store = this.works(plan)
    const read = this.read(base_rev)
    const { film } = store
    // One the user took away since is no mistake of the AI's.
    if (read !== undefined) store.refuseStale(read, by, steps.flatMap(({ id, ids = [] }) => [...(id === undefined ? [] : [id]), ...ids]).filter(id => !film.segments.some(segment => segment.id === id)))
    if (plan && steps.some(({ do: what }) => what === 'insert_time' || what === 'remove_time')) throw new NotDone('cannot_do', 'A plan has segments and scenes only: time is put into the film itself, or taken out of it. Do that without plan. Nothing was done.')
    // Places that were read of what is seen are made places of the picture, by the shots as they are now.
    steps = steps.map(step => {
      const [segment, set] = [step.segment, step.set]
      if (segment?.values) return { ...step, segment: { ...segment, values: this.scenes.lookedAt(segment.values as never, film, segment.row ?? 'backdrop') as Segment['values'] } }
      const row = step.id === undefined ? undefined : film.segments.find(({ id }) => id === step.id)?.row
      return set?.values && row ? { ...step, set: { ...set, values: this.scenes.lookedAt(set.values as never, film, row) } } : step
    })
    const { her } = this.bench.state
    const toggles: Toggles = new Map()
    for (const figure of everyone(film).map(who => figureOf(film, who)!)) toggles.set(figure.key, (await this.can(figure))?.toggles ?? [])
    const rated: (() => void)[] = []
    const written = (step: AskedStep, now: Film) => this.asWritten(step, now, her?.run.size, rated)
    const asked = (film.action?.lines || steps.some(({ do: what, make_room: room, row, segment, set }) => TOGETHER.includes(what) || room || row !== undefined || segment?.stand || ((set?.stand || set?.place || set?.keys || set?.look) && steps.length > 1)) || steps.filter(({ do: what }) => what === 'film' || what === 'cast' || what === 'leave').length > 1 ? stepsOf(steps, film, her?.run.size, written, await this.actionsOf(steps, film), toggles) : steps.map((step, index) => stepOf(written(step, film), index, film, her?.run.size, toggles))).map(step => (her && step.do === 'split' ? { ...step, her: her.run } : step))
    const after = done(film, asked, 'agent')
    const touched = touchedBetween(film, after)
    const now = new Map(after.segments.map(segment => [segment.id, segment]))
    const all = touched.flatMap(id => now.get(id) ?? [])
    // Of many that are only elsewhere now it is enough to know how many.
    const were = new Map(film.segments.map(segment => [segment.id, segment]))
    const changed = steps.some(({ do: what }) => TOGETHER.includes(what)) && all.length > MOST_MOVED ? all.filter(segment => !isMoved(were.get(segment.id), segment)) : all
    await this.refuseGestures(changed, after, film)
    await this.refuseLivLivToggles(steps, after)
    await this.scenes.refuseWrong(after, new Map(asked.flatMap((step, index): [string, Record<string, never>][] => (step.do === 'change' && step.set.values ? [[step.id, step.set.values as never]] : step.do === 'add' && step.segment.values ? [[changed.find(segment => segment.scene === step.segment.scene && segment.start === step.segment.start && !film.segments.some(({ id }) => id === segment.id))?.id ?? `steps[${index}]`, step.segment.values as never]] : []))))
    if (dry_run) {
      store.refuseSteps(asked, after)
      store.refuseStale(read!, by, touched)
    } else {
      store.perform(asked, label.trim() || 'change', { by, read })
      for (const keep of rated) keep()
    }
    await designed(after)
    return {
      data: {
        rev: revOf(store),
        ...(dry_run ? { dry_run: true } : {}),
        changed: changed.map(this.plainIn(after)),
        ...(changed.length < all.length ? { moved: all.length - changed.length, moved_how: 'So many others begin at another time now, and are as they were: get_project tells when.' } : {}),
        removed: touched.filter(id => !id.startsWith('film.') && !now.has(id)),
        ...(touched.some(id => id.startsWith('film.')) ? { film: { source_name: after.name, ...(after.action ? { action: after.action } : {}), seconds: after.seconds, frame: after.frame, stand: after.stand, ...(after.figure?.livliv ? { livliv: after.figure.livliv } : {}), ...(after.others ? { cast: this.cast(after), drawn_from_back_to_front: inOrder(after).map(idOf) } : {}), mouthShift: after.mouthShift, mouthSize: after.mouthSize, ...(after.captions ? { captions: after.captions } : {}), ...(after.lettering ? { lettering: after.lettering, ...designOf(after) } : {}), ...(after.fades ? { fades: after.fades } : {}), ...(after.action ? await this.written(after) : {}) } } : {}),
        ...(touched.includes('film.beats') ? musicOf(after) : {}),
        ...this.notesOn(after, changed),
      },
    }
  }

  /** Lays a plan before the user: what the film is about, part by part, with a picture of each. */
  private async plan({ base_rev, title, idea, parts, anew = false, label }: { base_rev: string, title?: string, idea?: string, parts?: (Omit<PlanPart, 'id'> & { id?: string })[], anew?: boolean, label?: string }, by: By): Promise<Done> {
    await this.bench.loaded()
    const store = this.store()
    const read = this.read(base_rev)
    const { film } = store
    if (film.action) throw new NotDone('cannot_do', 'An action is she alone: a plan is of a film.')
    // Put away by the user since it was read, it is not to come back by itself.
    if (!film.plan && read !== undefined) store.refuseStale(read, by, ['film.plan'])
    /** What of a plan is changed here: its parts, and with `anew` all there is in it. */
    const also = [`${IN_PLAN}parts`, ...(anew ? [...film.plan?.gone ?? [], ...film.plan?.put.map(({ id }) => id) ?? []].map(id => `${IN_PLAN}${id}`) : [])]
    if (film.plan && read !== undefined) store.refuseStale(read, by, also)
    const had = anew ? undefined : film.plan
    if (!had && (!title || !parts)) throw new NotDone('bad_value', 'A new plan needs title and parts.')
    const lost = parts?.find(({ id }) => id !== undefined && !had?.parts.some(part => part.id === id))
    if (lost) throw new NotDone('not_found', `There is no part ${lost.id} in the plan: ${had?.parts.map(({ id }) => id).join(', ') || 'it is a new one'}. Leave id out for a new part. Nothing was done.`)
    let next = Math.max(0, ...[...had?.parts ?? []].map(({ id }) => Number(id.slice(1))))
    const said: Pick<Plan, 'title' | 'idea' | 'parts'> = {
      title: title ?? had!.title, idea: idea ?? had?.idea,
      // What the user left out stays so.
      parts: parts ? parts.map(({ id = `p${next += 1}`, ...part }) => { const take = had?.parts.find(each => each.id === id)?.take; return { ...part, id, ...(take === undefined ? {} : { take }) } }) : had!.parts,
    }
    const wrong = wrongParts(said, film.seconds)
    if (wrong) throw new NotDone('bad_value', `${wrong}. Nothing was done.`)
    // What is still asked of the one before is asked of all of the one that takes its place; of one that was put away it is not.
    if (!had) {
      const about = ofFilm(film.id)
      dropRemarks(about, ({ plan, done }) => plan !== undefined && (!film.plan || done === true))
      for (const { id, plan } of remarksOf(about)) if (plan !== undefined) changeRemark(about, id, { plan: true })
    }
    /** What the plan has where a part began or ended that does not any more: it stays there. */
    const edges = (of: Pick<Plan, 'parts'>) => spansOf(of, film.seconds).flatMap(({ from, to }) => [from, to])
    const left = had ? edges(had).filter(at => edges(said).every(other => Math.abs(other - at) > 0.05)) : []
    const behind = film.plan?.put.filter(segment => left.some(at => Math.abs(segment.start - at) < 0.05 || Math.abs(endOf(segment) - at) < 0.05)).map(({ id }) => id) ?? []
    const from = had ? film : { ...film, plan: undefined }
    this.bench.perform([{ do: 'plan', plan: replanned(from, planned(from), said) }], label?.trim() || said.title, { by, ...(parts || title || idea || anew ? { also } : {}) })
    const { fps } = film.frame
    const now = store.film
    const times = momentsOf(now).slice(0, 24).map(time => Math.round(Math.min(time, now.seconds - 1 / fps) * fps) / fps)
    const rev = revOf(store)
    // It is laid before the user by now: that it cannot be seen here is said beside it.
    const { image, stopped, lost: unseen } = await this.looker.look(this.bench, { times: [...new Set(times)], view: 'whole', size: 1200, instead: planned(now) }).then(seen => ({ ...seen, lost: false }), error => { refuseCut(by.signal); console.error(error); return { image: undefined, stopped: [], lost: true } })
    return {
      data: {
        rev, plan: planTold(now), moments: times,
        ...(momentsOf(now).length > times.length ? { without_picture: `The parts after the ${times.length}th: look, plan: true, shows them.` } : {}),
        ...(behind.length > 0 ? { still_where_they_were: behind, move_them: 'These begin or end where a part did that you moved: parts are words only. Change their start and duration with edit_timeline, plan: true.' } : {}),
        ...(unseen ? { no_picture: 'The plan is there, and no picture of it could be drawn here: look, plan: true, tells why.' } : {}),
        ...(stopped.length > 0 ? { scenes_not_seen: stopped.map(({ segment, at }) => ({ segment, at: thousandths(at) })) } : {}),
        how: `The user sees this now, part by part, with these pictures; the film is as it was. ${now.plan!.put.length + now.plan!.gone.length === 0 ? 'Nothing in it is otherwise yet: build it with edit_timeline and write_scene, plan: true, then call this again without parts to see each picture.' : 'Tell the user it is there to look at, and stop: they take it, leave parts out, or say what to change (remarks with of_the_plan).'}`,
      },
      ...(image ? { image } : {}),
    }
  }

  /** `step` with the frames a second that a sheet wants, or that the frames had, where it turns to one and does not say; `rated`: what is to be remembered of that once it is done. */
  private asWritten(step: AskedStep, film: Film, canvas: Size | undefined, rated: (() => void)[]): AskedStep {
    const { action, frame, seconds } = (step.do === 'film' ? step.set ?? {} : {}) as { action?: Partial<Film['action']>, frame?: Partial<Film['frame']>, seconds?: number }
    if (!film.action || film.action.lines || typeof action?.sheet !== 'boolean' || action.sheet === (film.action.sheet ?? false) || frame?.fps !== undefined) return step
    const { sheet } = action
    const next = { ...film, ...(seconds === undefined ? {} : { seconds }), ...(frame ? { frame: { ...film.frame, ...shaped(frame, film, canvas ?? film.frame) } } : {}) }
    const fps = this.bench.rateAs(next, sheet, true)
    rated.push(() => this.bench.rateAs(next, sheet))
    return fps === film.frame.fps ? step : { ...step, set: { ...step.set, frame: { ...frame, fps } } }
  }

  /** The user's own actions that `steps` put in, by their ids. */
  private async actionsOf(steps: readonly AskedStep[], film: Film): Promise<ReadonlyMap<string, Film>> {
    const all = new Map<string, Film>()
    for (const { do: what, action: id, who } of steps) {
      if (what !== 'put_action' || id === undefined) continue
      const { figure } = filmOf(film, whoOf(who))
      const action = await this.bench.ownAction(id, figure?.key).catch(() => null)
      if (!action) throw new NotDone('not_found', `${id} is none of the user’s own actions of ${figure?.name ?? 'this figure'} that can be read whole: get_project lists them in films, those with action. Nothing was done.`)
      all.set(id, action)
    }
    return all
  }

  /** `figure` as it is loaded for the film that is open, wherever it stands: it may have taken another's place. */
  private loaded(figure: Film['figure'] | undefined): Her | null {
    return everyone(this.bench.film!).map(who => this.bench.member(who)).find(her => her && her.package === figure?.package) ?? null
  }

  /** What `figure` can do in a film; null when that cannot be told. */
  private async can(figure: Film['figure'] | undefined): Promise<Can | null> {
    return figure?.kind === 'livliv' ? this.bench.characterCan(figure.key).catch(() => null) : this.loaded(figure)
  }

  /** A gesture or a look she was not drawn with would do nothing, nor would light on one it cannot fall on. */
  private async refuseGestures(segments: readonly Segment[], film: Film, was?: Film) {
    for (const segment of segments) {
      const { id, row, start, part, kind, side = kind === 'beat' ? 'R' : 'both', who, values } = segment
      const figure = figureOf(film, who)
      const her = this.loaded(figure)
      const can = await this.can(figure)
      const why = whyNot(film, can, segment)
      if (why) throw new NotDone('cannot_do', `The ${part ?? row} ${kind} at ${start} s: ${whyNotTold(why, can)} Nothing was done.`)
      if (!her) continue
      if (part === 'face' && isLook(kind) && !her.looks.includes(kind)) throw new NotDone('cannot_do', `The face ${kind} at ${start} s was not drawn for this figure. Drawn: ${her.looks.join(', ')}. Nothing was done.`)
      if (kind === 'beat' && !(side === 'both' ? her.lifts.length === 2 : her.lifts.includes(side))) throw new NotDone('cannot_do', `The beat at ${start} s: ${her.lifts.length === 0 ? 'the arms of this figure hang, and go only with its body. A small nod, a shrug or a lean does instead' : `only the hand ${her.lifts[0]} of this figure comes up by itself`}. Nothing was done.`)
      if (isAct(kind) && !her.acts.includes(kind)) throw new NotDone('cannot_do', `The ${kind} at ${start} s is a move of LivLiv’s own player: only a LivLiv character drawn by it does it. get_figure has what this figure does. Nothing was done.`)
      // One that was there may stay as it is, whoever it was made for; of what is cut off it, it is not known which.
      const had = was?.segments.find(each => each.id === id) ? [was.segments.find(each => each.id === id)!] : was?.segments.filter(each => each.kind === 'curves' && each.who === who) ?? []
      const still = Object.keys(values ?? {}).filter(name => !her.controls.includes(name as ControlName) && !had.some(each => name in (each.values ?? {})))
      if (kind === 'curves' && still.length > 0) throw new NotDone('cannot_do', `The curves at ${start} s: ${still.join(', ')} would move nothing of this figure. There are ${her.controls.join(', ')}. Nothing was done.`)
      if (part === 'gesture' && !canGesture(her.gestures, kind as never, side)) throw new NotDone('cannot_do', `The gesture ${kind} at ${start} s: it was not drawn for ${side === 'both' ? 'both hands' : `the hand ${side}`}. Drawn: L ${her.gestures.L.join(', ') || 'none'}; R ${her.gestures.R.join(', ') || 'none'}. Nothing was done.`)
    }
  }

  /** What is set of a character's toggles for the whole film must be of those it has. */
  private async refuseLivLivToggles(steps: readonly AskedStep[], film: Film) {
    for (const step of steps) {
      if (step.do !== 'film' && step.do !== 'cast') continue
      const { toggles } = (step.set?.livliv ?? {}) as TogglesAndFeel
      const can = toggles && await this.can(figureOf(film, step.do === 'cast' ? whoOf(step.who) : undefined))
      if (!can) continue
      const known = (can.toggles ?? []).map(({ id }) => ownKind(id))
      const missing = Object.keys(toggles).filter(id => !known.includes(id) && !known.includes(ownKind(id)))
      if (missing.length > 0) throw new NotDone('cannot_do', `Unknown toggle ${missing.join(', ')} for this figure. Available: ${known.join(', ') || 'none'}. Nothing was done.`)
    }
  }

  /** An action has nothing to be heard or seen but her. */
  private refuseAction(film: Film) {
    if (film.action) throw new NotDone('cannot_do', 'The open project is an action: she alone, for a game, without sounds, words or pictures. Place what she does with edit_timeline, or begin a film with open_project.')
  }

  /** Voices of dialogue, a line for each, or what is said in them. */
  private async addLines({ as: role, path, text: given, language, readings }: { as: string, path?: string, text?: string, language?: Words['language'], readings?: Record<string, string> }, more: { by: By, read?: number }): Promise<Done> {
    const store = this.store()
    if (role !== 'voice' && role !== 'words') throw new NotDone('cannot_do', 'The open project is dialogue for a game: only voices, and words said in them, go in it.')
    const text = role === 'words' ? await this.wordsIn(store, given, path) : given
    if (role === 'words') {
      if (text === undefined && !language && !readings) throw new NotDone('bad_value', 'text is needed for words: a table of the lines’ names and what is said in them.')
      const set = { ...(language ? { language } : {}), ...(readings ? { readings: corrected(store.film.action!.lines!.readings, readings) } : {}) }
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

  /** The words an AI gives, or those in the file it names. */
  private async wordsIn(store: FilmStore, text: string | undefined, path: string | undefined): Promise<string | undefined> {
    if (path === undefined) return text
    if (text !== undefined) throw new NotDone('bad_value', 'Give text or path, not both.')
    refuseElsewhere(path)
    // As the user's own choosing of a file: tables are for dialogue.
    if (!store.film.action?.lines && /\.(csv|tsv)$/i.test(path)) throw new NotDone('bad_value', 'csv and tsv are for the lines of dialogue. The words of a film are read from txt, lrc, srt and vtt.')
    const words = await this.host.wordsIn(path)
    if (words.length > MOST_WORDS) throw new Error('words-long')
    if (this.bench.state.store !== store) throw new Error('film-changed')
    return words
  }

  private async addMedia({ as: role, path, text: given, language, readings, at, who: id, base_rev }: { who?: string, as: 'voice' | 'backing' | 'effect' | 'picture' | 'image' | 'words' | 'performance', path?: string, text?: string, language?: Words['language'], readings?: Record<string, string>, at?: number, base_rev: string }, by: By): Promise<Done> {
    const store = this.store()
    const read = this.read(base_rev)
    const who = this.whoIn(store.film, id)
    if (role === 'performance') {
      if (path === undefined) throw new NotDone('bad_value', 'path is needed for performance.')
      refuseElsewhere(path)
      const { segment, recording, unseen } = await this.bench.addPerformance(path, { at: at ?? 0, by, read, who }).catch(error => {
        if (!(error instanceof Error && error.message === 'cut') || (by.signal?.aborted && by.signal.reason !== CANCELLED)) throw error
        throw new NotDone('stopped', by.signal?.aborted ? 'It was stopped. Nothing was put in.' : 'The user stopped it. Nothing was put in.')
      })
      const made = store.film.segments.find(({ id }) => id === segment)!
      return { data: { rev: revOf(store), segment: plain(made), video_seconds: recording.seconds, film_seconds: store.film.seconds, ...(unseen > 0 ? { no_face_for: unseen } : {}), how: 'Look at some moments of it. amount makes it more or less; into, start and duration cut it.', ...this.notesOn(store.film, [made]) } }
    }
    if (store.film.action?.lines) return this.addLines({ as: role, path, text: given, language, readings }, { by, read })
    this.refuseAction(store.film)
    if (who !== undefined && role !== 'voice' && role !== 'words') throw new NotDone('bad_value', `who goes with voice, words and performance: ${role} is of the whole film.`)
    if (role === 'words') {
      const text = await this.wordsIn(store, given, path)
      refuseCut(by.signal)
      if (who !== undefined && !store.film.segments.some(segment => segment.kind === 'voice' && segment.who === who)) throw new NotDone('cannot_do', `${id} has no voice of their own and goes by that of c1: its words are put in without who.`)
      const had = filmOf(store.film, who).words
      if (text === undefined && !(had && (language || readings))) throw new NotDone('bad_value', had ? 'Give text, language or readings.' : 'text is needed for words.')
      // Without text they are the same words, read otherwise; a reading of nothing is as usual again.
      const words = text === undefined ? { ...had!, ...(language ? { language } : {}), ...(readings ? { readings: corrected(had!.readings, readings) } : {}) } : text.trim() === '' ? null : {
        // Mended words are in the language they were in, and read as they were put right.
        text, language: language ?? (had && languageOf(had.text) === languageOf(text) ? had.language : languageOf(text)), ...(had?.readings || readings ? { readings: corrected(had?.readings, readings) } : {}),
      }
      this.bench.perform([who === undefined ? { do: 'film', set: { words } } : { do: 'cast', who, set: { words } }], 'words', { by, read })
      const now = filmOf(store.film, who)
      return { data: { rev: revOf(store), ...(now.words ? { words: await this.words(now) } : {}), how: 'Check read_as; correct it with readings. Then draft_timeline, or fit_mouth when there is a draft.' } }
    }
    if (path === undefined) throw new NotDone('bad_value', `path is needed for ${role}.`)
    refuseElsewhere(path)
    const { media, segment } = await this.bench.addMedia(path, role, { at: at ?? 0, by, read, who })
    const { seconds, width, height } = store.film.media[media]
    if (role === 'image') return { data: { rev: revOf(store), media, width, height, how: `It is on no row. Use it as the mask of a segment (mask: "${media}"), for what of a backdrop stands before the figures (covers: "${media}", white where it is), or in a scene with a param of the type image that draws it: set that to this media, in values.` } }
    return { data: { rev: revOf(store), media, segment, seconds, width, height, film_seconds: store.film.seconds, ...(role === 'backing' ? musicOf(store.film) : {}), ...(role === 'voice' ? { how: store.film.words ? 'Now draft_timeline.' : 'Put in the words too, then draft_timeline.' } : {}) } }
  }

  private async fit({ base_rev, only: one, lively, take, captions, shots, from, to, who: id }: { who?: string, base_rev: string, only?: 'shots' | 'captions' | 'beats', lively?: number, take?: number, captions?: boolean, shots?: boolean, from?: number, to?: number }, whole: boolean, by: By): Promise<Done> {
    const store = this.store()
    if (!store.film.action?.lines) this.refuseAction(store.film)
    const read = this.read(base_rev)
    await this.bench.loaded()
    const who = this.whoIn(store.film, id)
    if (one) {
      if (lively !== undefined || take !== undefined || captions !== undefined || shots !== undefined) throw new NotDone('bad_value', 'only goes without lively, take, captions and shots.')
      if (store.film.action) throw new NotDone('cannot_do', 'only is for a film.')
      if (one === 'beats') return { data: { found: await this.bench.findBeats({ by, read }), rev: revOf(store), ...musicOf(store.film) } }
      const { shots: taken, captions: seen } = await this.bench.fit({ whole: false, mouth: false, captions: one === 'captions', shots: one === 'shots', by, read, from, to, who })
      return { data: { rev: revOf(store), [one]: one === 'shots' ? taken : seen, ...(one === 'shots' && taken === 0 ? { how: NO_SHOTS } : one === 'captions' && seen === 0 ? { how: NO_CAPTIONS } : {}), segments: store.film.segments.filter(({ row }) => row === (one === 'shots' ? 'camera' : 'caption')).map(this.plainIn(store.film)).slice(0, MOST_SEGMENTS) } }
    }
    if (whole && !store.film.figure) throw new NotDone('cannot_do', 'The film has no figure to make a draft for. Put one in with open_project.')
    const had = filmOf(store.film, who).draft ?? { lively: 1, take: 0 }
    const settings = lively === undefined && take === undefined ? undefined : { lively: lively ?? had.lively, take: take ?? had.take }
    const { mouth, byWords, musicOnly, captions: seen, shots: taken, unsaid } = await this.bench.fit({ whole, captions, shots, settings, by, read, from, to, who })
    const hers = store.film.segments.filter(segment => segment.row === 'her' && segment.who === who)
    if (unsaid !== undefined) {
      return { data: { rev: revOf(store), mouth_shapes: mouth, ...(unsaid > 0 ? { by_sound_only: unsaid, how: 'Those lines have no words: the lips do not close on m, b and p. Put them in with add_media, as words.' } : {}), ...(whole ? { segments: hers.length, kept: hers.filter(({ locked }) => locked).length } : {}) } }
    }
    return {
      data: {
        rev: revOf(store), by_words: byWords, mouth_shapes: mouth, captions: seen, ...muteOf(this.bench.member(who)),
        ...(seen > 0 && !store.film.lettering && store.film.segments.some(({ kind }) => kind === 'backing') ? { captions_how: 'They are plain captions now. For a song, lettering makes them the moving type of a music video: see edit_timeline, film.' } : {}),
        ...(musicOnly ? { how: 'There is no voice: she goes with the music alone, and her mouth stays as it is.' } : byWords ? {} : { how: 'It went by loudness alone: the lips do not close on m, b and p. Put in the words with add_media.' }),
        ...(whole ? { shots: taken, segments: hers.length, kept: hers.filter(({ locked }) => locked).length, first: hers.toSorted((a, b) => a.start - b.start).slice(0, 60).map(plain) } : {}),
      },
    }
  }

  private async export({ dir, name, what, at, from, to, every, short_side: side, fps, quality, sound }: { what?: 'film' | 'file' | 'sound' | Pictures['what'], at?: number, from?: number, to?: number, every?: number, dir?: string, name?: string, short_side?: number, fps?: number, quality?: Quality, sound?: boolean }, by: By): Promise<Done> {
    const { film } = this.store()
    if (dir !== undefined) refuseElsewhere(dir)
    const wanted = { ...(side ? { side } : {}), ...(fps ? { fps } : {}), ...(quality ? { quality } : {}), ...(sound === undefined ? {} : { sound }) }
    if (film.action && Object.keys(wanted).length > 0) throw new NotDone('cannot_do', 'short_side, fps, quality and sound are for a film. An action is written as its own frame says: set that with edit_timeline, film.')
    if (side && !sidesFor(film.frame).includes(side)) throw new NotDone('cannot_do', `This film can be written with a short_side of ${sidesFor(film.frame).join(', ')}.`)
    const as = asWanted(film, wanted)
    const wrong = [at, from, to].some(time => time !== undefined && time > film.seconds) || (from ?? 0) > (to ?? film.seconds)
    if (what === 'file') {
      const path = await this.bench.saveFile(film.id, dir ?? await this.host.filmsFolder(), by.signal)
      return { data: { path, how: 'The film itself as a project file, with its figures, sounds, pictures and videos: open_project with file opens it, here or in another studio, where her versions that are in the film can be changed on.' } }
    }
    if (what && what !== 'film' && what !== 'sound') {
      if (film.action) throw new NotDone('cannot_do', 'An action is written as its frames: leave what out.')
      if (wrong) throw new NotDone('bad_value', `The film is ${film.seconds} s long.`)
      const pictures: Pictures = what === 'picture' ? { what, at: at ?? this.bench.time } : what === 'sheet' ? { what, from: from ?? 0, to: to ?? film.seconds, every: Math.max(1, Math.round(every ?? 3)) } : { what }
      const cells = pictures.what === 'picture' ? 1 : cellsOf(film, pictures, as.fps).length
      if (cells === 0) throw new NotDone('cannot_do', 'Nothing in the film is cut.')
      if (sheetsOf(cells) > SHEETS) throw new NotDone('bad_value', `That is ${cells} frames on ${sheetsOf(cells)} sheets; at most ${SHEETS} are written at a time. Give from and to, or a larger every.`)
      const { paths } = await this.bench.export(dir ?? await this.host.filmsFolder(), name?.trim() || film.name, { as, pictures, signal: by.signal })
      return { data: { paths, frames: cells, ...(what === 'cuts' ? { how: `Each row is one cut: the ${BESIDE} frames before it and the ${BESIDE} after, the first after it marked.` } : {}) } }
    }
    const cut = from !== undefined || to !== undefined
    if (cut && film.action) throw new NotDone('cannot_do', 'An action is written whole: from and to are for a film.')
    if (cut && (wrong || (from ?? 0) === (to ?? film.seconds))) throw new NotDone('bad_value', `The film is ${film.seconds} s long, and to comes after from.`)
    const part = cut ? { from: from ?? 0, to: to ?? film.seconds } : undefined
    const seconds = part ? part.to - part.from : film.seconds
    if (what === 'sound') {
      if (film.action) throw new NotDone('cannot_do', 'An action is written as its frames: leave what out.')
      const { path } = await this.bench.export(dir ?? await this.host.filmsFolder(), name?.trim() || film.name, { alone: true, part, signal: by.signal })
      return { data: { path, seconds, ...(part ? { from: part.from, to: part.to } : {}), how: 'A WAV, 48 kHz, stereo, 16 bits: all sounds together, as loud as they are set.' } }
    }
    const { path, sheets } = await this.bench.export(dir ?? await this.host.filmsFolder(), name?.trim() || film.name, { as, part, signal: by.signal })
    if (film.action?.lines) {
      const { writes } = film.action.lines
      const lines = `${HOW_LINES} ${writes === 'cues' ? 'mouths has a picture of her for each shape. What else she does is not in it: for that set action.lines.writes to sheet or frames.' : writes === 'sheet' ? `Each line is a sheet too: ${sheets ? sheetsTold(film, sheets).how.replace(/^path is a folder: /, '') : ''}` : 'Each line is a folder of PNGs too.'}`
      return { data: { path, lines: linesIn(film).length, writes, ...(writes !== 'cues' ? { fps: film.frame.fps } : {}), ...(sheets ? { drawn_at: sheets[0].frame } : {}), how: lines } }
    }
    return { data: { path, seconds, ...(part ? { from: part.from, to: part.to } : {}), ...(film.action ? {} : { quality: as.quality, sound: as.sound, at_most_mb: Math.ceil(megabytesOf({ ...film, seconds }, as)) }), frame: film.action ? film.frame : { ...film.frame, ...sizedTo(film.frame, as.side), fps: as.fps }, ...(film.action ? { action: film.action, ...(sheets ? sheetsTold(film, sheets) : { frames: framesOf(film), how: 'path is a folder: index.json, and the PNGs under the action’s name.' }) } : {}) } }
  }

  private async exportFigure({ dir, piece, layers, ...asked }: Exporting & { piece?: string, layers?: string[], dir?: string }, by: By): Promise<Done> {
    if (dir !== undefined) refuseElsewhere(dir)
    const where = dir ?? await this.host.filmsFolder()
    if (asked.what === undefined || asked.what === 'layers') {
      const done = await this.her.layersOut({ piece, layers }, where, by)
      return { ...done, data: { ...done.data as object, ...madeTold(this.her.out().out.playback) } }
    }
    if (piece !== undefined || layers) throw new NotDone('bad_value', `piece and layers go with layers, not with ${asked.what}.`)
    return this.library.export(asked, where, by)
  }

  private async undo({ of = 'film', again = false }: { of?: 'film' | 'figure', again?: boolean }, by: By): Promise<Done> {
    if (of === 'figure') return this.her.undo(by, again)
    if (!(await this.bench.free(HELD))) throw new NotDone('busy', MOVING)
    refuseCut(by.signal)
    const store = this.store()
    const label = store.undoOwn(by, again)
    if (label === null) throw new NotDone('cannot_do', again ? 'There is nothing you undid to do again, or you have changed something since.' : 'There is no change of yours left to undo.')
    return { data: { rev: revOf(store), [again ? 'done_again' : 'undone']: label } }
  }

  dispose() {
    this.looker.dispose()
  }
}

/** The code of the scene that is on `segment` of `film`. */
const codeOn = (film: Film, segment: string) => film.scenes?.[film.segments.find(({ id }) => id === segment)?.scene ?? '']?.code ?? ''
/** When each part of `film`'s plan is shown best. */
const momentsOf = (film: Film): number[] => spansOf(film.plan!, film.seconds).map(({ from, to }, index) => film.plan!.parts[index].at ?? (from + to) / 2)

/** The plan of `film`, as an AI is told of it: what of it goes in, as the user has it now. */
const planTold = (film: Film): object => ({
  title: film.plan!.title, ...(film.plan!.idea ? { idea: film.plan!.idea } : {}),
  parts: partsNow(film).map(({ id, from, to, name, picture, why, at, take, changed, on }) => ({ id, from, to, ...(name ? { name } : {}), picture, ...(why ? { why } : {}), ...(at === undefined ? {} : { at }), ...(take === false ? { left_out: 'by the user' } : changed ? { changed_since: on ? 'The film was changed there since, by the user or by you without plan. The user takes this part all the same.' : 'The film was changed there since, by the user or by you without plan: it stays as it is, unless the user chooses this part. Look at both, and put what is still right into the plan.' } : {}) })),
})

/** What is otherwise in the plan than in the film, by ids. */
const otherIn = ({ plan, segments }: Film): object => {
  const were = new Set(segments.map(({ id }) => id))
  return { new: plan!.put.filter(({ id }) => !were.has(id)).map(({ id }) => id), changed: plan!.put.filter(({ id }) => were.has(id)).map(({ id }) => id), taken_out: plan!.gone, scenes: Object.keys(plan!.scenes ?? {}) }
}

const revOf = (store: Pick<FilmStore, 'opening' | 'rev'>) => `${store.opening}.${store.rev}`

/** So many that were moved are told of one by one. */
const MOST_MOVED = 30
/** Whether `now` is what it was, at another time. */
const isMoved = (was: Segment | undefined, now: Segment) => was !== undefined && besideTime(was) === besideTime(now)
const besideTime = ({ start: _, source: __, locked: ___, of: ____, ...segment }: Segment) => JSON.stringify(segment)

/** What the part motion can move. */
/** `can`: those that move something of whom it is told of. */
const curvesTold = (can: readonly ControlName[]) => ({ ...Object.fromEntries(can.map(name => [name, { min: CONTROLS[name].min, max: CONTROLS[name].max, rest: CONTROLS[name].rest }])), how: 'For segments of the part motion, in values. Left and right are the picture’s: turn, tilt, lean and lookX go left below 0, right above. up and lookY: up above 0. bend: forward above 0. lidLeft, lidRight: 0 shut, 1 open. lips: down below 0, a smile above. browLeft, browRight: each on top of brows. torso turns the body by itself; follow is how much of the head’s turn it goes along with. armsOut: both arms away from the body above 0; armsAside: both to one side; armLeft, armRight: one up. iris: how large. shut…: how her eyes are drawn while they are shut. browsTilt: the inner ends down (angry) above 0, up (sad) below, over which browLeftTilt and browRightTilt turn one, clockwise above 0. open, mouthSize: the mouth, but from a second before something is said to a second after the voice has both; mouthUp, mouthTilt: the shut mouth. bangs…: a lock of the fringe to the side. frontSway, backSway, frontSoft, backSoft: how far the hair swings and how softly, 0 for not at all. Of these only what is listed here moves anything of this one.' })

/** Steps that are made of several, or after which others are elsewhere. */
const TOGETHER: readonly string[] = ['copy', 'shift', 'insert_time', 'remove_time', 'put_action']
interface AskedStep { do: string, id?: string, who?: string, row?: Row, make_room?: boolean, at?: number, seconds?: number, ids?: string[], from?: number, to?: number, by?: number, action?: string, fix?: BeatFix, segment?: Segment, set?: Record<string, unknown> }

/** One value `asked` for what changes in `was` would change nothing: it is what its moments say. `stand`: where they stood by then. */
function stillChanging(was: Segment, asked: Partial<Segment>, stand: Film['stand'] | undefined, index: number): void {
  if (!was.keys) return
  const given: Record<string, unknown> = { ...asked, ...asked.place, ...asked.stand }
  const had: Record<string, unknown> = { ...was, ...was.place, ...stand }
  const names = Object.keys(was.keys).filter(name => given[name] !== undefined && given[name] !== (had[name] ?? usualOf(was, name as Changing)) && !(given.keys && name in (given.keys as object)))
  if (names.length > 0) throw new Refused(index, `${names.join(', ')} of ${was.id} is set at moments. Set keys.${names[0]} instead, or with it keys: { ${names[0]}: [] } for one value all along`)
}

/** `look` without what is an empty text: that is as usual. */
const taken = <T extends object>(look: T): T => Object.fromEntries(Object.entries(look).filter(([name, value]) => value !== '' || name === 'back')) as T
/** Where a text is to begin with. */
const FIRST_TEXT: Placed = { x: 0.5, y: 0.5, size: TEXT_SIZE }

/** The toggles of those in the film, by their figures' keys. */
type Toggles = Map<string, readonly ToggleSlot[]>

/** A step as the bench does it, of what an AI gave. */
function stepOf(step: AskedStep, index: number, film: Film, canvas: Size = film.frame, toggles: Toggles = new Map()): Step {
  const need = <T>(value: T | undefined, name: string): T => {
    if (value === undefined) throw new Refused(index, `${name} is needed to ${step.do}`)
    return value
  }
  switch (step.do) {
    case 'add': {
      const segment = need(step.segment, 'segment')
      // As far as is usual where it is not said: all the way is rarely meant.
      const { who: id, stand, place, ...plain } = segment
      const who = whoOf(id)
      const amount = segment.row === 'her' && segment.amount === undefined && segment.part && segment.kind ? { amount: usual(segment.part, segment.kind, 0).amount } : {}
      const mouth = String(segment.mouth) === 'voice' ? { mouth: undefined } : {}
      return { do: 'add', segment: { ...still(ways(plain as Segment, segment.row)), ...(who === undefined ? {} : { who }), ...amount, ...mouth, ...(stand && Object.keys(stand).length > 0 ? { stand: { ...(otherOf(film, who) ?? film).stand, ...stand } } : {}), ...(place || segment.kind === 'text' ? { place: { ...(segment.kind === 'text' ? FIRST_TEXT : firstPlace(film, segment.media)), ...place } } : {}), ...(segment.row === 'front' && segment.layer === undefined ? layerOver(film, segment as Segment) : {}), locked: segment.locked ?? true } }
    }
    case 'change': {
      const id = need(step.id, 'id')
      // One who is seen all along has no segment of it yet.
      const was = lined(film).segments.find(segment => segment.id === id)
      const set = still(ways(only(need(step.set, 'set'), ['move', 'zoom', 'x', 'y', 'roll', 'turn', 'depth', 'hand', 'beat', 'slide', 'alone', 'part', 'kind', 'start', 'duration', 'amount', 'side', 'peak', 'fadeIn', 'fadeOut', 'ease', 'curve', 'shift', 'via', 'repeat', 'rate', 'reach', 'overlap', 'then', 'cut', 'together', 'locked', 'media', 'mouth', 'into', 'gain', 'text', 'under', 'look', 'strong', 'take', 'layout', 'who', 'stand', 'enter', 'leave', 'scene', 'values', 'row', 'layer', 'place', 'keys', 'opacity', 'dim', 'lights', 'covers', 'contact', 'blend', 'mask', 'only'], index), was?.row))
      if (set.row !== undefined && !(was && isLaid(was.row) && isLaid(set.row))) throw new Refused(index, `row is changed between ${LAID.join(' and ')} only`)
      if ('who' in set) Object.assign(set, { who: whoOf(set.who) })
      if (String(set.layout) === '') Object.assign(set, { layout: undefined })
      if (set.take === 0) Object.assign(set, { take: undefined })
      if (String(set.mouth) === 'voice') Object.assign(set, { mouth: undefined })
      if (set.stand && Object.keys(set.stand).length > 0) Object.assign(set, { stand: { ...(was?.stand ?? (otherOf(film, 'who' in set ? set.who : was?.who) ?? film).stand), ...(set.stand as Partial<Film['stand']>) } })
      else if ('stand' in set) Object.assign(set, { stand: undefined })
      // Nothing of it: it fills the frame again.
      if (set.place) Object.assign(set, { place: Object.keys(set.place).length > 0 ? { ...(was?.place ?? firstPlace(film, 'media' in set ? set.media : was?.media)), ...(set.place as Partial<Placed>) } : undefined })
      // What is taken away of it (an empty text) is as usual again; nothing of it at all: so is all of it.
      if (set.look) Object.assign(set, { look: Object.keys(set.look).length > 0 ? taken({ ...was?.look, ...(set.look as Segment['look']) }) : undefined })
      if (was) stillChanging(was, step.set!, was.row === 'show' ? was.stand ?? (otherOf(film, was.who) ?? film).stand : undefined, index)
      // What it was aimed at aside was aside of the other kind.
      return { do: 'change', id, set: was?.row === 'camera' && set.kind !== undefined && set.kind !== was.kind ? { zoom: undefined, x: undefined, y: undefined, ...set, ...(was.keys ? { keys: { x: [], y: [], zoom: [], ...set.keys as object } } : {}) } : set }
    }
    case 'remove': return { do: 'remove', id: need(step.id, 'id') }
    case 'beats': {
      const backing = film.segments.find(({ id, kind, media }) => kind === 'backing' && (step.id === undefined || id === step.id) && film.media[media!]?.beats)
      if (!backing) throw new Refused(index, step.id === undefined ? 'the film has no music whose beats were found' : `${step.id} is no music whose beats were found`)
      return { do: 'beats', media: backing.media!, fix: need(step.fix, 'fix') }
    }
    case 'split': return { do: 'split', id: need(step.id, 'id'), at: need(step.at, 'at') }
    case 'insert_time': return { do: 'insert', at: need(step.at, 'at'), seconds: need(step.seconds, 'seconds') }
    case 'remove_time': return { do: 'excise', from: need(step.from, 'from'), to: need(step.to, 'to') }
    case 'leave': return { do: 'leave', who: whoOf(need(step.who, 'who')) }
    case 'cast': {
      const who = whoOf(need(step.who, 'who'))
      const { stand, step: way, livliv } = only(need(step.set, 'set'), ['stand', 'step', 'livliv'], index) as { stand?: Partial<Film['stand']>, step?: string, livliv?: TogglesAndFeel }
      if (stand && who === undefined) throw new Refused(index, 'where c1 stands is set with film')
      if (livliv !== undefined && who === undefined) throw new Refused(index, 'livliv of c1 is set with film')
      const own = who === undefined ? undefined : otherOf(film, who)
      if (who !== undefined && !own) throw new Refused(index, `there is no figure ${who}`)
      const figure = livliv && withLivLiv(own!.figure, livliv, toggles, index)
      return { do: 'cast', who, set: { ...(stand ? { stand: { ...own!.stand, ...stand } } : {}), ...(figure ? { figure } : {}), ...(way === undefined ? {} : { step: way === 'forward' ? 1 : -1 }) } }
    }
    default: {
      const { frame, stand, action, captions, lettering, livliv, ...set } = only(need(step.set, 'set'), ['name', 'seconds', 'frame', 'stand', 'mouthShift', 'mouthSize', 'action', 'captions', 'lettering', 'fades', 'livliv'], index) as Partial<Film> & { livliv?: TogglesAndFeel }
      const figure = livliv && withLivLiv(film.figure, livliv, toggles, index)
      return { do: 'film', set: { ...set, ...(figure ? { figure } : {}), ...(frame ? { frame: { ...film.frame, ...shaped(frame, film, canvas) } } : {}), ...(stand ? { stand: { ...film.stand, ...stand } } : {}), ...(captions ? { captions: Object.fromEntries(Object.entries(captions).map(([name, value]) => [name, value === '' ? usualCaptions(film.frame)[name as keyof Captions] : name === 'below' && value !== null && typeof value === 'object' ? (Object.keys(value).length > 0 ? { ...usualBelow, ...film.captions?.below, ...value } : undefined) : value])) } : {}), ...(lettering ? { lettering: letteringAsked(lettering) } : {}), ...(action ? { action: film.action && { ...film.action, ...action, ...(action.lines && film.action.lines ? { lines: { ...film.action.lines, ...action.lines, readings: corrected(film.action.lines.readings, action.lines.readings) } } : {}) } } : {}) } }
    }
  }
}

/** `figure` with what is asked of its toggles and its feel: none of either is as its file has it, and so is a feel of 1. */
function withLivLiv(figure: Film['figure'], { toggles: named, feel }: TogglesAndFeel, known: Toggles, index: number): NonNullable<Film['figure']> {
  if (figure?.kind !== 'livliv') throw new Refused(index, 'livliv settings are for a LivLiv character only')
  // Named as a segment's kind is, or as in the film.
  const toggles = named && Object.fromEntries(Object.entries(named).map(([id, on]) => [ownId(id) ?? id, on]))
  const { livliv: had } = figure
  const slots = known.get(figure.key) ?? []
  const isNone = (asked: object) => Object.keys(asked).length === 0
  const livliv = tidyLivLiv({
    toggles: !toggles ? had?.toggles : isNone(toggles) ? undefined : slots.length > 0 ? nextToggles(slots, had?.toggles, toggles) : { ...had?.toggles, ...toggles },
    feel: !feel ? had?.feel : isNone(feel) ? undefined : Object.fromEntries(Object.entries({ ...had?.feel, ...feel }).filter(([, much]) => much !== 1)),
  })
  return { ...figure, livliv }
}

type Size = { width: number, height: number }

/** An action's frame of which one side is given has the other by her canvas, so that all of her stays in it. */
function shaped(frame: Partial<Film['frame']>, film: Film, canvas: Size): Partial<Film['frame']> {
  const { width, height } = frame
  if (!film.action || (width === undefined) === (height === undefined)) return frame
  return { ...frame, ...(width !== undefined ? frameOf(canvas, width) : { width: Math.max(16, 2 * Math.round(height! * canvas.width / canvas.height / 2)) }) }
}

/** The readings there are with others put to them; one that is empty takes its own away. */
const corrected = (had: Readonly<Record<string, string>> = {}, more: Readonly<Record<string, string>> = {}): Record<string, string> => Object.fromEntries(Object.entries({ ...had, ...more }).filter(([, said]) => said !== ''))

const NO_SHOTS = 'None were made: her figure is seen no nearer than she is, or is not loaded, or nothing is said and there is no music to change them by.'
const NO_CAPTIONS = 'None were made: there are no words, or none of them were heard in the voice. Put them in with add_media.'

/**
 * Steps that take others with them, each by the film as it is then: a line of dialogue goes with all that is in it,
 * and what comes after closes up; a whole row is taken out; what is beside one that is put in, moved or taken out
 * makes room, or closes up.
 */
function stepsOf(steps: readonly AskedStep[], film: Film, canvas: Size | undefined, written: (step: AskedStep, now: Film) => AskedStep, /** The user's own actions that are asked for, by their ids. */ actions: ReadonlyMap<string, Film>, toggles: Toggles): Step[] {
  let now = film
  /** Every id there was: what is made here is named here, for it to be the same one when all are done as one. */
  const used = idsOf(film)
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  const dialogue = film.action?.lines !== undefined
  return steps.flatMap((step, index) => {
    if (step.row !== undefined && step.do !== 'shift') {
      if (step.do !== 'remove' || step.id !== undefined || step.make_room) throw new Refused(index, 'row goes with remove alone, without id: all that is on it is taken out')
      if (dialogue && step.row === 'sound') throw new Refused(index, 'lines of dialogue are taken out one by one, by id')
      const all = now.segments.filter(({ row, who }) => row === step.row && (step.who === undefined || who === whoOf(step.who))).map(({ id }): Step => ({ do: 'remove', id }))
      now = done(now, all, 'agent')
      return all
    }
    if (step.make_room && !['add', 'change', 'remove'].includes(step.do)) throw new Refused(index, 'make_room goes with add, change or remove')
    if (step.do === 'copy' || step.do === 'shift') {
      const all = step.do === 'copy' ? copiesOf(step, index, now, used) : shiftOfThose(step, index, now)
      now = done(now, all, 'agent')
      for (const { id } of now.segments) used.add(id)
      return all
    }
    if (step.do === 'put_action') {
      if (step.action === undefined || step.at === undefined) throw new Refused(index, 'action and at are needed to put_action')
      const who = whoOf(step.who)
      if (who !== undefined && !otherOf(now, who)) throw new Refused(index, `there is no figure ${step.who}`)
      if (dialogue) throw new Refused(index, 'an action is not put into dialogue: give each line its own moves')
      if (step.action === now.id) throw new Refused(index, 'that is the one that is open')
      if (!(step.at >= 0 && step.at < now.seconds)) throw new Refused(index, `at is within the film, which is ${now.seconds} s long`)
      const all = putIn(filmOf(now, who), actions.get(step.action)!, step.at, who, used).steps
      now = done(now, all, 'agent')
      return all
    }
    let own = stepOf(written(step, now), index, now, canvas, toggles)
    if (own.do === 'add') own = { ...own, segment: { ...own.segment, id: name() } }
    if (own.do === 'split') own = { ...own, as: name() }
    const of = 'id' in own ? own.id : undefined
    const line = dialogue ? linesIn(now).find(({ id }) => id === of) : undefined
    if (dialogue && own.do === 'add' && own.segment.row === 'sound') throw new Refused(index, 'a voice is put in with add_media')
    if (own.do === 'split' && line) throw new Refused(index, 'a line of dialogue cannot be split')
    if (own.do === 'change' && line && Object.keys(own.set).some(key => key !== 'text')) throw new Refused(index, 'of a line only its text can be changed; it lies after the one before it, as long as its voice')
    if (dialogue && own.do === 'film' && own.set.seconds !== undefined) throw new Refused(index, 'dialogue is as long as its lines')
    let first: Step[] = []
    if (own.do === 'change' && line && own.set.text !== undefined) {
      // As the page does it: on one row, and the first words tell the language.
      const said = oneRow(own.set.text)
      own = { ...own, set: { text: said || undefined } }
      first = languageStep(now, said ? [said] : [])
    }
    let all = own.do === 'remove' && line ? withoutLine(now, line) : [...first, own]
    try {
      let next = done(now, all, 'agent')
      if (step.make_room && !line) {
        const id = own.do === 'add' ? own.segment.id : (own as { id: string }).id
        const [was, put] = [now, next].map(({ segments }) => segments.find(segment => segment.id === id))
        all = [...all, ...(was ? around(now, was, put ?? null, used, true) : roomFor(now, put!, used, true))]
        next = done(now, all, 'agent')
      }
      // What goes on to the film's end is made to as all is done as one: what is copied or moved next finds it so already.
      if (own.do === 'film' && own.set.seconds !== undefined && steps.some(({ do: what }) => what === 'copy' || what === 'shift')) {
        const had = new Map(now.segments.map(segment => [segment.id, segment.duration]))
        all = [...all, ...next.segments.filter(({ id, duration }) => had.get(id) !== duration).map(({ id, duration }): Step => ({ do: 'change', id, set: { duration }, beside: true }))]
      }
      now = next
      // Some are made by making room.
      for (const { id } of now.segments) used.add(id)
    } catch (error) {
      throw error instanceof Refused ? new Refused(index, error.message) : error
    }
    return all
  })
}

/** Those that are named, as they are in `film`; refused where one is not there, or is a line of dialogue. */
function named(step: AskedStep, index: number, film: Film): Segment[] {
  const lines = film.action?.lines ? new Set(linesIn(film).map(({ id }) => id)) : null
  return [...new Set(step.ids)].map(id => {
    const segment = film.segments.find(segment => segment.id === id)
    if (!segment) throw new Refused(index, `there is no segment ${id}`)
    if (lines?.has(id)) throw new Refused(index, `${id} is a line of dialogue: it lies after the one before it, and is there once`)
    return segment
  })
}

/** Has those that are named there once more; none is called as one of `used`. */
function copiesOf(step: AskedStep, index: number, film: Film, used: ReadonlySet<string>): Step[] {
  if (!step.ids?.length || step.at === undefined) throw new Refused(index, 'ids and at are needed to copy')
  const who = step.who === undefined ? undefined : { who: whoOf(step.who) }
  if (who?.who !== undefined && !otherOf(film, who.who)) throw new Refused(index, `there is no figure ${step.who}`)
  const those = named(step, index, film)
  if (who && new Set(those.filter(({ row }) => row === 'her' || row === 'mouth').map(({ who }) => who)).size > 1) throw new Refused(index, 'who is for copies of what one figure does: copy those of each by themselves')
  const { steps, left } = copied(film, those, step.at, who, used)
  if (left > 0) throw new Refused(index, `${left} of them would begin after the film’s end, ${film.seconds} s: make it longer first, or copy fewer`)
  return steps
}

/** Moves those that are named, or all that begin from a time on, together. */
function shiftOfThose(step: AskedStep, index: number, film: Film): Step[] {
  const { ids, from, to = Infinity, by, row } = step
  if (by === undefined || (ids === undefined) === (from === undefined) || (ids && (row !== undefined || step.to !== undefined))) throw new Refused(index, 'shift takes by, and either ids or from, with to and row where only some of those are meant')
  const line = (segment: Segment) => film.action?.lines !== undefined && segment.row === 'sound'
  const those = ids ? named(step, index, film) : film.segments.filter(segment => segment.start >= from! - 0.0005 && segment.start < to && (row === undefined || segment.row === row) && (step.who === undefined || (segment.who === whoOf(step.who) && (segment.row === 'camera' ? row === 'camera' : ['show', 'her', 'mouth', 'caption'].includes(segment.row) || segment.kind === 'voice'))) && !line(segment))
  if (those.length === 0) throw new Refused(index, 'nothing begins there')
  const all = new Set(those.map(({ id }) => id))
  const far = shiftOf(film, all, barred(film, all), by)
  if (Math.abs(far - by) > 0.002) throw new Refused(index, `they can go ${thousandths(far)} s at most: farther they would leave the film, or lie on a caption or a mouth shape that stays`)
  return shifted(film, all, by)
}

/** How one comes and goes, said by one word: at once, fading, or some way; as long as is usual for it, where that is not said. */
function ways<T extends object>(set: T, row: string | undefined): T {
  if (row !== 'show') return set
  let next = set
  for (const [name, long, out] of [['enter', 'fadeIn', false], ['leave', 'fadeOut', true]] as const) {
    const { [name]: way, [long]: takes } = set as Record<string, unknown>
    if (PASSAGES.includes(way as Passage)) next = { ...next, ...passing(way as Passage, out), ...(takes === undefined || way === 'cut' ? {} : { [long]: takes }) }
  }
  return next
}

/** What is said of how one comes and goes; nothing of what is at once. */
const comesAndGoes = (visit: Parameters<typeof passageOf>[0]) => Object.fromEntries(([['enter', false], ['leave', true]] as const).map(([name, out]) => [name, passageOf(visit, out)]).filter(([, way]) => way !== 'cut'))

/** A shot said to stand still has no move. */
const still = <T extends object>(set: T): T => ({ ...set, ...('move' in set && set.move === 'still' ? { move: undefined } : {}), ...('cut' in set && set.cut === 'none' ? { cut: undefined } : {}), ...('together' in set && set.together === false ? { together: undefined } : {}), ...('shift' in set && set.shift === 'none' ? { shift: undefined } : {}), ...('via' in set && set.via === 'none' ? { via: undefined } : {}) })

function only(set: Record<string, unknown>, names: readonly string[], index: number): Record<string, never> {
  const other = Object.keys(set).find(name => !names.includes(name))
  if (other) throw new Refused(index, `${other} cannot be set here; ${names.join(', ')} can`)
  return set as Record<string, never>
}

const lostOf = (lost: number) => (lost > 0 ? { lost_segments: lost, lost_how: 'So many segments of this film could not be read, and are not in it. Tell the user.' } : {})

/** A segment for an AI to read: what is as usual is left out, and who made it is said. */
function plain({ source, locked, of: _, leans: __, whole: ___, ...segment }: Segment): Record<string, unknown> {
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
  return { beats: { a_minute: perMinute(pulse.each), seconds_apart: thousandths(pulse.each), in_a_bar: pulse.bar, loud, bars_begin: bars.slice(0, MOST_BARS).map(({ start }) => thousandths(start)), ...(bars.length > MOST_BARS ? { bars_go_on_from: thousandths(bars[MOST_BARS].start) } : {}), ...(Math.min(to, film.seconds) - from <= BEATS_TOLD ? { beats_at: pulse.beats.filter(at => at >= from && at < to).map(thousandths) } : {}) } }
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

/** Of each segment that is not alone for all its time where only one counts, one that is there with it. */
function oversIn(film: Film): Map<string, Segment> {
  const overs = new Map<string, Segment>()
  /** The one that goes on longest so far. */
  const lasts = new Map<string, Segment>()
  for (const segment of film.segments.toSorted((a, b) => a.start - b.start)) {
    // Those before everyone lie over each other, sounds are heard at once, and what is done once is added.
    if (segment.row === 'front' || segment.kind === 'effect' || isAdded(segment.kind) || (segment.row === 'caption' && isArranged(film, segment))) continue
    const lane = String(laneOf(segment))
    const last = lasts.get(lane)
    if (last && endOf(last) > segment.start + 0.01) {
      overs.set(segment.id, last)
      if (!overs.has(last.id)) overs.set(last.id, segment)
    }
    if (!last || endOf(segment) > endOf(last)) lasts.set(lane, segment)
  }
  return overs
}

const MOST_NOTES = 20

/** What may not be meant about `changed` in `film`. */
function notesOn(film: Film, changed: readonly Segment[], most: (who: Who) => Rises | null): { notes?: string[] } {
  const notes: string[] = []
  const overs = oversIn(film)
  for (const segment of changed) {
    // What is in a line of dialogue ends with it.
    const line = film.action?.lines && segment.row !== 'sound' ? lineAt(film, segment.start) : undefined
    const ends = line ? endOf(line) : film.seconds
    if (line && endOf(segment) > ends + 0.1) notes.push(`${segment.id} goes on after its line’s end (${thousandths(ends)} s) and is cut off there.`)
    if (endOf(segment) > film.seconds + 0.001) notes.push(loops(film) ? segment.start >= film.seconds ? `${segment.id} begins after the loop’s end (${film.seconds} s): it is never seen.` : `${segment.id} goes on over the loop’s end, into its beginning.` : `${segment.id} goes on after the film’s end (${film.seconds} s).`)
    if (segment.part === 'gesture' && loops(film) && (segment.then === 'hold' || segment.duration > film.seconds - 0.3)) notes.push(`${segment.id}: a hand cannot stay up all the way round a loop. It is lowered and raised again each time round.`)
    if (segment.part === 'gesture' && film.action && !loops(film) && segment.then !== 'hold' && endOf(segment) > ends - LOWERED + 0.01) notes.push(`${segment.id}: the hand is still coming down when the ${line ? 'line' : 'action'} ends. ${line ? `End it by ${thousandths(ends - LOWERED)} s, or leave it out of a line this short.` : `${ends - LOWERED - segment.start >= 1.5 ? `End it by ${Math.round((ends - LOWERED) * 100) / 100} s, or make` : 'Make'} the action longer.`}`)
    const far = segment.kind === 'rise' || segment.kind === 'sink' ? most(segment.who)?.[segment.kind] : undefined
    if (far !== undefined && segment.amount > far) notes.push(`${segment.id}: this figure goes no further than ${far}: more changes nothing.`)
    if (segment.part === 'gesture' && segment.amount < 1) notes.push(`${segment.id}: a gesture is as it was drawn; its amount changes nothing.${segment.kind === 'wave' ? ' How far a hand waves is its reach.' : ''}`)
    if (segment.part === 'gesture' && segment.duration < 1.5) notes.push(`${segment.id}: shorter than 1.5 s a hand is hardly up before it is lowered.`)
    if (segment.row === 'caption' && segment.amount < 1) notes.push(`${segment.id}: the amount of a caption changes nothing. Taken out, it is not seen.`)
    if (segment.kind === 'wind' && loops(film)) notes.push(`${segment.id}: the wind never comes round again, so a loop leaves it out.`)
    const long = segment.kind === 'video' ? film.media[segment.media!]?.seconds : undefined
    if (long !== undefined && !segment.overlap && (segment.into ?? 0) + segment.duration * (segment.rate ?? 1) > long + 0.05) notes.push(`${segment.id} begins again after ${thousandths(long)} s of it, and jumps there. overlap: 1 lets its end pass into its beginning; rate below 1 makes it last longer.`)
    const lasts = segment.row === 'sound' ? film.media[segment.media!]?.seconds : undefined
    const past = lasts === undefined ? 0 : (segment.into ?? 0) + segment.duration - lasts
    if (past > 0.05) notes.push(`${segment.id} goes on ${thousandths(past)} s after its sound is over: there is nothing to be heard.`)
    if (segment.part === 'performance' && segment.mouth === undefined && film.segments.some(each => each.row === 'mouth' && each.who === segment.who && each.start < endOf(segment) && endOf(each) > segment.start)) notes.push(`${segment.id}: where there are mouth shapes they move her mouth, not what was recorded. mouth: own has it the other way.`)
    const over = overs.get(segment.id)
    if (over && segment.row === 'backdrop') notes.push(`${segment.id} and ${over.id} are both there from ${thousandths(Math.max(segment.start, over.start))} to ${thousandths(Math.min(endOf(segment), endOf(over)))}, on one layer: the one that begins later lies over the other. If only one is meant, make_room.`)
    else if (over && segment.row === 'caption' && Math.min(endOf(segment), endOf(over)) - Math.max(segment.start, over.start) > BOTH_SEEN) notes.push(`${segment.id} and ${over.id} (${over.start} to ${thousandths(endOf(over))}) are there at once: both are seen, one above the other. If one is to follow the other, end the first sooner.`)
    else if (over) notes.push(`${segment.id} and ${over.id} (${over.kind}, ${over.start} to ${Math.round(endOf(over) * 1000) / 1000}) ${segment.row === 'caption' || segment.row === 'camera' ? 'are there' : 'move the same part'} at once: the later one takes over.`)
  }
  return notes.length > 0 ? { notes: notes.length > MOST_NOTES ? [...notes.slice(0, MOST_NOTES), `${notes.length - MOST_NOTES} more.`] : notes } : {}
}

function refusal(error: unknown, cancelled = false): AgentAnswer {
  if (error instanceof NotDone) return { ok: false, code: error.code, how: error.how, ...error.more }
  if (error instanceof Refused) return { ok: false, code: 'bad_value', how: `steps[${error.step}]: ${error.message}. Nothing was done.` }
  if (error instanceof Conflict) return { ok: false, code: 'changed_meanwhile', how: 'Someone has changed the same since you read it. Read the project again and decide from what is there now; when in doubt, ask the user. Nothing was done.', changed: error.changed.slice(0, 20) }
  if (error instanceof SceneStopped) return { ok: false, code: 'cannot_do', how: `The scene on ${error.segment} cannot be drawn at ${thousandths(error.time)} s (${error.trouble.message.slice(0, 300)}). Put it right with write_scene, or take it out. No file was left.` }
  const text = error instanceof Error ? error.message : String(error)
  if (text === 'cut' && cancelled) return { ok: false, code: 'stopped', how: 'It was stopped, and nothing was changed. Files written before that are still there.' }
  const newer = newerBy(text)
  if (newer !== null) return { ok: false, code: 'needs_update', how: needsNewer(newer) }
  const known = REASONS[text]
  if (known) return { ok: false, code: known[0], how: known[1] }
  console.error(error)
  return { ok: false, code: 'failed', how: `It could not be done (${text.slice(0, 200)}).` }
}

/** What the user has chosen: the one, or the first of several and how many they are. */
const chosenOf = (chosen: string | readonly string[] | null) => (typeof chosen === 'string' || chosen === null || chosen.length <= MOST_CHOSEN ? { chosen } : { chosen: chosen.slice(0, MOST_CHOSEN), chosen_in_all: chosen.length })

/** One of several designs to be looked at beside each other: of the whole film, or of one caption. */
interface Try { lettering?: object, id?: string, take?: number, layout?: string, strong?: boolean }

/** Settles once the design of `film` can be told of; without the engine it is left out. */
const designed = (film: Film) => letteringFor(film).catch(() => {})

/** The style and the colours that the design of `film` came to. */
function designOf(film: Film): Record<string, unknown> {
  const own = styleOf(film)
  return own ? { design: { style: own.key, colours: { ground: own.colours.bg, text: own.colours.fg, accent: own.colours.accent } } } : {}
}

/** The lettering as an agent asks for it: not `on` it is none, and what is empty is taken away. */
function letteringAsked({ on, ...asked }: Partial<Lettering> & { on?: boolean }): Partial<Lettering> | null {
  if (on === false) return null
  return Object.fromEntries(Object.entries(asked).map(([name, value]) => [name, value === '' || (name === 'colours' && Object.keys(value as object).length === 0) ? undefined : value]))
}
