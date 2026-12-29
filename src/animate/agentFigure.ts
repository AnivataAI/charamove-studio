// What an AI does with the figure that is open to be changed (../figureDesk.ts): reads her pieces,
// changes them in the draft the user sees, looks at her as a save would make her, and saves her on
// this computer. Nothing here reaches the site.

import type { Anchor } from '../anchors.ts'
import type { Chain } from '../chains.ts'
import type { Added, Change, Draft, Motion, PieceRow, Playback, Recolor } from '../edits.ts'
import type { FigureDesk, FigureHands, FigureOut, LeftOut, Lay } from '../figureDesk.ts'
import type { Clash } from '../figureLog.ts'
import type { Figure, KeptImage, StudioHost, Taken } from '../host.ts'
import type { Gestures, Held, Pose } from '../looking.ts'
import type { Look as Drawn, Sign } from '../looks.ts'
import { isLook, LOOKS, looksOf } from '../looks.ts'
import type { Cut } from '../splitting.ts'
import type { Arms } from '../worn.ts'
import type { Marks } from './figureSheet.ts'
import type { Laid, Over } from './figurePaint.ts'
import type { Brought, FigureStep } from './figureSteps.ts'
import type { By } from './filmStore.ts'
import { anchorsOf } from '../anchors.ts'
import { drawnArms } from '../armBind.ts'
import { isStill } from '../boundSteps.ts'
import { classOf, cutKey, isCutOut, isShift, mountsFor, pieceRows, rowOfLayer, splitOff, withSplit } from '../edits.ts'
import { touchedBetween } from '../figureLog.ts'
import { HAIR, hairOf } from '../hair.ts'
import { current } from '../host.ts'
import { CONTROLS } from './motion.ts'
import { AT_REST, canGesture, controlsOf, facedWith, FINE_NAMES, gesturesOf, handFor, headOf, heldWith, isAtRest, isPosed, withinReach } from '../looking.ts'
import { mayGoOn } from '../livliv/made.ts'
import { canvasOf } from '../newPiece.ts'
import { drawShape, SCALE, shapeOf } from '../shape.ts'
import { handsOf } from '../reach.ts'
import { bodyOf, skeletonOf } from '../skeleton.ts'
import { atlasPixels, keepMask, maskOfArea, sourcesUnder } from '../splitting.ts'
import { armsHeld } from '../still.ts'
import { swungBy, takenWithBones } from '../takeOut.ts'
import { layerOfFile } from '../taken.ts'
import { changeable } from '../versionRead.ts'
import { outOfSight, raisedFor } from '../worn.ts'
import { bonedLayers, boundTold, holdTold, middled } from './boneSteps.ts'
import { boxIn, ofFigure, openRemarks } from '../remarks.ts'
import { aboutBox, remarkOf, remarksTold } from './agentRemarks.ts'
import { Refused } from './commands.ts'
import { drawSheet, regionOf } from './figureSheet.ts'
import { ADDED_CAN, canDo, layerOf, meant, stepsDone, usualMiddle } from './figureSteps.ts'
import { NotDone } from './notDone.ts'
import { codeOf } from './paintCode.ts'

/** How long (ms) the user is waited for. */
const HELD = 10_000

/** How she is held in a picture, as an AI says it. */
export interface Asked { as_the_user?: boolean, head?: 'straight' | Pose, yaw?: number, pitch?: number, roll?: number, face?: Held['face'] | 'half-shut', sign?: Sign | 'none', mouth?: Held['mouth'], gesture?: Held['gesture'], hand?: Held['hand'], light?: Held['light'], wind?: boolean, controls?: Readonly<Record<string, number>> }
export interface Look { /** Another than the one that is open. */ figure?: Figure, poses?: readonly Asked[], view?: 'whole' | 'face' | 'piece' | 'area', piece?: string, x?: number, y?: number, width?: number, height?: number, /** Where the user marked that one, as she was held then. */ remark?: number, saved?: boolean, version?: string, against?: string, shake?: boolean, over?: 'bones' | 'grid', size?: number }
export interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

/** As much of her as tells whether what was changed sits right, when nothing is asked for. */
const USUAL: readonly Asked[] = [{ head: 'straight' }, { head: 'turn-left' }, { head: 'turn-right' }, { head: 'pitch-down' }]

/** When (s) she is seen while she is shaken: as it begins, at each swing's far end, and as what hangs comes to rest. */
const SHAKEN = [0, 0.13, 0.25, 0.38, 0.63, 0.88, 1.4, 1.9, 2.6]

/** What draws pictures of hers, and takes those that were drawn elsewhere: loaded once it is needed. */
export type Painter = Pick<typeof import('./figurePaint.ts'), 'anew' | 'heldOf' | 'layerFrom' | 'layersBy' | 'newBy' | 'takeOut'>

/** The steps of a call as they are taken in. */
interface Bringing {
  brought: Map<number, Brought>
  /** What there is to be told of them beside what they changed. */
  notes: string[]
  /** What the draft had split off and taken off as each layer was drawn over, by the step. */
  cuts: Map<number, string>
}

/** Why a step of the draft would be left out by a save; the others say it by their own names. */
const WHY: Record<string, string> = {
  'holds-others': 'Another piece is drawn only inside of it: take that off too.',
  'target-missing': 'It is not there any more, or what it was to be put by is not.',
  'out-of-range': 'Its new place is out of range.',
  'too-many-parts': 'She has as many moving parts as there can be.',
  'exists': 'She has a piece of that id already: drop it and add it again.',
  'mount-missing': 'What it is worn on is not there any more: place it with another worn_on.',
  'reference-missing': 'What it is to be put by is not there any more: order it by something else.',
  'atlas-full': 'There is no room for its picture in her package: make it smaller, or leave it out.',
  'too-many-layers': 'She has as many layers as there can be: leave it out.',
  'too-many-pieces': 'She has as many pieces as there can be: leave it out.',
  'picture-changed': 'The layer is otherwise than when its picture was taken: take it out again with export_figure, draw on that, and redraw.',
  'holds-pieces': 'Part of another piece is drawn in the layer: take that off, or split it off, first.',
  'no-model': 'That arm is drawn flat for the gesture: it has no bones.',
}

/** What a step of the draft is called in edit_figure. */
export const STEP_NAMES: Record<string, string> = { remove: 'take_off', recolor: 'colour', assign: 'split', replace: 'redraw', chain: 'bones', anchor: 'joint', region: 'colour' }

/** Why a piece worn on a hand is not seen. */
const UNSEEN = {
  flat: 'That gesture is drawn flat: what is worn on the hand is not seen while it is made.',
  below: 'The hand hangs out of her picture: it is seen once a gesture raises it.',
  away: 'The hand hangs out of her picture, and no gesture of hers would show it.',
}

/** Her arms in each gesture that pieces are put on hands in, while a call is done. */
type Stages = Map<string, { arms: Arms, done: () => void }>
const MOST_STAGES = 2

const TOOLS = { pick: 'choosing and changing pieces', add: 'adding a piece', brush: 'splitting', joint: 'bones' }
const BONES = { face: 'those of her face', turns: 'how the parts of her head turn', arms: 'those of her raised arms' }

/** Where the piece `target`, split off in `draft`, was drawn, and what it goes along with. */
const splitTold = (draft: Draft, target: string) => { const piece = splitOff(draft).find(each => each.target === target); return { from: piece?.from, worn_on: piece?.mount } }

/** The piece the user has chosen; one that is there no more is none. */
const chosenOf = ({ onScreen: { chosen }, rows, draft }: FigureOut) => ([...rows, ...draft.added ?? []].some(({ target }) => target === chosen) ? chosen : null)

/** A package's manifest, and its picture's address: to be let go of. */
export async function loaded(host: StudioHost, id: string): Promise<{ manifest: Record<string, unknown>, url: string }> {
  const manifest = await host.manifest(id)
  return { manifest, url: await host.atlasUrl(id) }
}

const BUSY = {
  'moving': 'The user is doing something with the figure just now. Try again in a few seconds.',
  'under-a-sheet': 'The user has something open over the figure. Try again once they have closed it.',
  'painting': 'The user has painted on the figure that is open and not finished it. Ask them to finish or undo it.',
}

const revOf = ({ log }: FigureHands) => `${log.opening}.${log.rev}`

function refuseCut(by: By) {
  if (by.signal?.aborted) throw new Error('cut')
}

export class AgentFigure {
  /** Looks go one after another: what one is drawn from is gone when the next is made. */
  private looking: Promise<unknown> = Promise.resolve()

  constructor(private readonly host: StudioHost, private readonly desk: FigureDesk | null, private readonly painter: () => Promise<Painter> = () => import('./figurePaint.ts')) {}

  out(): { hands: FigureHands, out: FigureOut } {
    const hands = this.desk?.hands
    const out = hands?.read()
    if (!hands || !out) throw new NotDone('cannot_do', 'No figure is open to be changed. Open one with open_figure.')
    return { hands, out }
  }

  /** The page's hands, whether or not a figure is open. */
  desked(by: By): { hands: FigureHands } {
    const hands = this.desk?.hands
    if (!hands) throw new NotDone('busy', 'The studio is still opening. Try again in a few seconds.')
    refuseCut(by)
    return { hands }
  }

  /** Refuses when anyone else has changed anything of her since `base`. */
  refuseChanged(base: string, by: By) {
    const { hands, out } = this.out()
    refuseClash(out, hands.log.since(this.read(hands, out, base), by))
  }

  async free(by: By, other = false) {
    const busy = await this.desk?.free(HELD, other)
    if (busy) throw new NotDone(busy === 'painting' ? 'cannot_do' : 'busy', BUSY[busy])
    refuseCut(by)
  }

  /** The revision `base` names of the figure as she is open now. */
  private read({ log }: FigureHands, out: FigureOut, base: string): number {
    const [opening, rev] = base.split('.')
    if (opening !== log.opening || !(Number(rev) >= 1 && Number(rev) <= log.rev)) throw new NotDone('changed_meanwhile', 'base_rev is not of the figure that is open now, or she was opened again since. Read her again with get_figure, by her key. Nothing was done.', { figure: out.figure.key, rev: `${log.opening}.${log.rev}` })
    return Number(rev)
  }

  /** Which figure is open, in short. */
  shortly(): Record<string, unknown> | null {
    const hands = this.desk?.hands
    const out = hands?.read()
    const chosen = out && chosenOf(out)
    return hands && out ? { key: out.figure.key, source_name: out.name, rev: revOf(hands), unsaved: out.unsaved, ...(chosen === null ? {} : { user_has_chosen: chosen }), ...(openRemarks(ofFigure(out.figure.key)).length > 0 ? { remarks: openRemarks(ofFigure(out.figure.key)).length } : {}) } : null
  }

  /** What there is beside the figures: which workspace the user is in, their language, whether layers can be drawn by words, and which figures have something unsaved. */
  about(figures: readonly Figure[]): { told: Record<string, unknown>, unsaved: ReadonlySet<string> } {
    const [about, hands] = [this.desk?.about(), this.desk?.hands]
    return {
      told: { ...(about ? { user_is_in: about.front, language: about.language } : {}), ...(hands ? { image_service: hands.painter() } : {}) },
      unsaved: new Set(hands ? figures.filter(figure => hands.unsavedOn(figure)).map(({ key }) => key) : []),
    }
  }

  /** What the user has before them of her, as an AI says it. */
  private seen(out: FigureOut): Record<string, unknown> {
    const { onScreen: { bones, tool, showing, held, messages }, unsaved, leftOut } = out
    return {
      chosen: chosenOf(out), tool: TOOLS[tool], ...(bones ? { bones: BONES[bones] } : {}),
      showing: showing === 'saved' && unsaved ? 'her as she was saved last' : showing === 'trial' ? 'her as a save would make her' : 'her as she is now',
      pose: poseTold(held),
      ...(messages.length > 0 ? { told_by_the_studio: messages } : {}),
      ...(leftOut.length > 0 ? { left_out_when_saved: leftOut } : {}),
    }
  }

  /** The pieces of the package shown, the one in front of all last. */
  private stacked: { version: string, order: Promise<string[]> } | null = null
  private backToFront({ version }: FigureOut): Promise<string[]> {
    if (this.stacked?.version === version) return this.stacked.order
    const order = this.host.manifest(version).then(({ anime25dPlayback }) => stackOf(anime25dPlayback as Playback))
    this.stacked = { version, order }
    order.catch(() => { if (this.stacked?.order === order) this.stacked = null })
    return order
  }

  /** The key of the figure that is open and the package she is shown as. */
  get opened(): { key: string, name: string, version: string, versions: readonly string[], unsaved: boolean } | null {
    const out = this.desk?.hands?.read()
    return out ? { key: out.figure.key, name: out.name, version: out.version, versions: out.figure.versions, unsaved: out.unsaved } : null
  }

  /** What the player swings the layers of the package she is changed on by, as it is; asked once of each. */
  private swung: { base: string, chains: Promise<Map<string, Chain[]>> } | null = null
  private chainsOf({ ground: base, playback, rows, draft }: FigureOut): Promise<Map<string, Chain[]>> {
    if (this.swung?.base === base) return this.swung.chains
    const layers = rows.filter(row => !row.arms && !row.holdsSkin).flatMap(row => bonedLayers(draft, rows, playback, row.target))
    const chains = layers.length === 0 ? Promise.resolve(new Map<string, Chain[]>()) : this.host.manifest(base).then(manifest => swungBy(this.host, base, manifest, layers))
    this.swung = { base, chains }
    chains.catch(() => { if (this.swung?.chains === chains) this.swung = null })
    return chains
  }

  /** What there is to change of the figure that is open; `bones`: how she is bound, too; `code`: a piece whose pictures' code is told. */
  async told(bones = false, code?: string): Promise<Record<string, unknown>> {
    await this.out().hands.ready()
    const chains = bones && this.out().out.editable ? await this.chainsOf(this.out().out) : null
    const { hands, out } = this.out()
    const { rows, draft, editable, unsaved, figure, playback } = out
    const rev = revOf(hands)
    const { opening, lately } = hands.log
    if (!editable) return { can_be_changed: false, how: 'She was changed elsewhere, on a package that is not here: she can only be looked at.' }
    // The package's own, which is not what a piece painted over is turned from.
    const places = new Map(await Promise.all(rows.filter(row => !row.arms).map(async row => [row.target, middled(await out.whereOf(row.layers)) ?? boxOf(playback, row.layers)] as const)))
    const areas = await this.areasOf(draft)
    const order = await this.backToFront(out).catch(() => null)
    const colours = new Map(await Promise.all(rows.map(async row => [row.target, canDo(row).includes('colour') && !draft.changes[row.target]?.redrawn ? await out.colourOf(row).then(colour => colour ?? 'grey', () => undefined) : undefined] as const)))
    // Those that can be changed are among the pieces already.
    const changeable = new Set(rows.filter(row => !row.holdsSkin).map(({ target }) => target))
    return {
      rev,
      unsaved,
      ...(figure.site ? { on_the_site: true } : {}),
      ...(code === undefined ? {} : { code: codesOf(code, out) }),
      user: this.seen(out),
      ...remarksTold(ofFigure(figure.key), canvasOf(playback), ({ held = AT_REST, pieces = [] }) => ({ pose: poseTold(held), pieces: pieces.filter(id => [...rows, ...draft.added ?? []].some(({ target }) => target === id)) })),
      pieces: rows.map(row => {
        const change = draft.changes[row.target]
        return {
          id: row.target, source_name: out.called(row), kind: row.role, ...(row.side ? { side: row.side } : {}),
          ...(colours.get(row.target) ? { own_colour: colours.get(row.target) } : {}),
          can: canDo(row).filter(what => what !== (change?.removed ? 'take_off' : 'put_on')),
          ...(row.arms ? { layers: row.layers.map((layer, index) => ({ layer, gesture: row.arms![index].gesture })) } : { at: places.get(row.target), ...(row.layers.length > 1 ? { layers: row.layers } : {}) }),
          ...(row.arms || row.holdsSkin ? {} : { motion: row.mixedParts ? 'several' : row.motion ? motionTold(row.motion, hangsByBones(row.swinging ?? row.layers, draft, row.boned)) : 'none' }),
          ...(row.split ? { split_off: splitTold(draft, row.target) } : {}),
          ...((areas.get(row.target)?.length ?? 0) > (row.split ? 1 : 0) ? { split_into_it: areas.get(row.target)!.map((area, index) => ({ index, ...area })) } : {}),
          ...(row.mixedParts ? { how: 'Its parts hang from different places: motion can only be none, or reset.' } : {}),
          ...(change ? { changed: plain(change) } : {}),
        }
      }).concat((draft.added ?? []).map(piece => ({ id: piece.target, source_name: piece.label, kind: classOf(piece.target), added: plainAdded(piece, draft), can: [...ADDED_CAN] }) as never)),
      ...(chains ? { bones: boundTold(draft, rows, playback, chains) } : {}),
      order_by: out.references.filter(name => !changeable.has(name)),
      ...(order ? { back_to_front: order } : {}),
      ...(draft.unmatched.length > 0 ? { unmatched: draft.unmatched.length, unmatched_how: 'So many earlier changes name what this package does not have. They are kept when she is saved; reset, what unmatched, lets them go.' } : {}),
      canvas: canvasOf(playback),
      landmarks: landmarksOf(playback, draft),
      worn_on: { 'headwear, earwear': mountsFor('headwear', playback), 'neckwear': mountsFor('neckwear', playback), 'objects': 'any of these' },
      lately: lately.map(({ rev, by, label, touched, back }) => ({ rev: `${opening}.${rev}`, by: by.name ?? 'the user', label, ...(back ? { taken_back: true } : {}), touched: touched.slice(0, 8) })),
    }
  }

  /** `free`: whether the user can be taken from the film, where they may have begun to move something meanwhile. */
  async open(figure: Figure, by: By, free: () => Promise<boolean>, piece?: string): Promise<Done> {
    const hands = this.desk?.hands
    if (!hands) throw new NotDone('busy', 'The studio is still opening. Try again in a few seconds.')
    const other = this.opened?.key !== figure.key
    await this.free(by, other)
    if (other) await hands.open(figure, by.signal)
    const away = await free()
    refuseCut(by)
    if (away) this.desk!.onShow()
    if (piece !== undefined) {
      const { out } = this.out()
      if (![...out.rows, ...out.draft.added ?? []].some(({ target }) => target === piece)) throw new NotDone('not_found', `She is open, but has no piece ${piece}. get_figure lists them.`)
      hands.choose(piece)
    }
    return { data: { key: figure.key, source_name: this.out().out.name, ...await this.told() } }
  }

  async edit(asked: { base_rev: string, label: string, dry_run?: boolean, steps: FigureStep[] }, by: By): Promise<Done> {
    const stages: Stages = new Map()
    try {
      return await this.editNow(asked, by, stages)
    } finally {
      for (const { done } of stages.values()) done()
    }
  }

  /** `stages`: what is to be let go of once it is done. */
  private async editNow({ base_rev, label, dry_run = false, steps }: { base_rev: string, label: string, dry_run?: boolean, steps: FigureStep[] }, by: By, stages: Stages): Promise<Done> {
    await this.free(by)
    const { hands: { ready } } = this.out()
    if (!this.out().out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
    this.read(this.out().hands, this.out().out, base_rev)
    await ready()
    const drawing = steps.some(({ do: what, code }) => what === 'redraw' || code !== undefined)
    const { brought, notes: drawn, cuts } = await (drawing ? this.out().hands.onGround(lay => this.bring(steps, by, stages, lay)) : this.bring(steps, by, stages))
    // Taking pictures in takes a while, and the user goes on.
    await this.free(by)
    const { hands, out } = this.out()
    const read = this.read(hands, out, base_rev)
    // One that is gone, or has another id now, is no mistake of the AI's.
    const there = new Set([...out.rows, ...out.draft.added ?? []].map(({ target }) => target))
    refuseClash(out, hands.log.since(read, by, steps.flatMap(({ do: what, piece }) => (what === 'add' || piece === undefined || there.has(piece) || steps.some(({ as }) => as === piece) ? [] : [piece, `draft.assigned ${piece}`]))))
    const all = (draft: Draft) => stepsDone(draft, out.rows, out.references, steps, { playback: out.playback, brought, nameless: out.nameless })
    const done = (draft: Draft) => all(draft).draft
    const { draft: after, names: named } = all(out.draft)
    for (const [at, cut] of cuts) if (cut !== cutKey(after)) throw new Refused(at, 'a later step splits, takes off or puts back something, and the layer would be drawn otherwise then: put redraw after those')
    const touched = touchedBetween(out.draft, after)
    refuseClash(out, hands.log.since(read, by, touched))
    if (!dry_run && touched.length > 0) hands.change(by, label.trim() || 'change', done)
    const whole = steps.flatMap(({ piece }, at) => { const what = brought.get(at); return what && 'taken' in what && (what.taken as Taken & { whole?: boolean }).whole ? [piece!] : [] })
    const over = [...brought.values()].flatMap(what => ('over' in what ? what.over : []))
    const again = over.flatMap(({ layer, again }) => (again ? [layer] : []))
    const others = steps.flatMap(({ do: what, piece, path, layer }, at) => {
      const from = what === 'redraw' && path !== undefined ? layerOfFile(out.base, path) : undefined
      const came = brought.get(at)
      const to = layer ?? (came && 'over' in came ? came.over[0]?.layer : undefined)
      return from !== undefined && to !== undefined && from !== to ? [`${path} was written from ${from === '' ? 'a picture to draw by' : `the layer ${from}`}, not from ${to} of ${piece}: is it the right file?`] : []
    })
    const under = [...brought.values()].flatMap(what => ('cut' in what && what.under && what.under.length > 0 ? [`What was marked was taken from ${what.cut.from}. Also drawn there: ${what.under.join(', ')}; from takes it from one of them.`] : []))
    const notes = [
      ...drawn,
      ...others,
      ...under,
      ...(whole.length > 0 ? [`Of the pieces ${whole.join(', ')} the bones could not be brought: each swings as a whole.`] : []),
      ...(again.length > 0 ? [`In the pictures for ${again.join(', ')} there is still what was split off or taken off: it is seen twice. Take the layers out again and draw on those.`] : []),
    ]
    const names = new Map(out.rows.map(row => [row.target, out.called(row)]))
    const added = (draft: Draft, id: string) => draft.added?.find(({ target }) => target === id)
    return {
      data: {
        rev: revOf(hands),
        ...(dry_run ? { dry_run: true } : {}),
        ...(named.size > 0 ? { named: Object.fromEntries(named) } : {}),
        ...(notes.length > 0 ? { notes } : {}),
        changed: touched.map(id => {
          const piece = added(after, id)
          if (piece) return { id, source_name: piece.label, added: plainAdded(piece, after) }
          if (id.startsWith('draft.')) return fieldTold(id, after, out.playback)
          return { id, source_name: names.get(id) ?? added(out.draft, id)?.label, ...(after.changes[id] ? { changed: plain(after.changes[id]) } : { changed: null }) }
        }),
        how: touched.length === 0 ? 'Nothing is otherwise than it was.' : dry_run ? 'Nothing was changed.' : 'Look at her with look_figure.',
      },
    }
  }

  /** What the steps bring that is not in them: pictures taken in or drawn, and pieces out of other figures. `lay`: where layers are drawn over. */
  private async bring(steps: readonly FigureStep[], by: By, stages: Stages, lay?: Lay): Promise<Bringing> {
    const brought = new Map<number, Brought>()
    const [notes, cuts]: [string[], Map<number, string>] = [[], new Map()]
    const marked: { from: string, mask: ImageData }[] = []
    /** The draft as the steps before `at` leave it, and `at` with what they call their pieces. */
    const before = (at: number) => {
      const { out } = this.out()
      const { draft, names } = stepsDone(out.draft, out.rows, out.references, steps.slice(0, at), { playback: out.playback, brought, nameless: out.nameless })
      return { draft, step: meant(steps[at], names) }
    }
    for (const [at, { do: what, path, code, figure: key, piece: target, width }] of steps.entries()) {
      if (what === 'split') {
        brought.set(at, await this.cut(steps[at], at, marked))
        continue
      }
      if (what === 'place' && steps[at].gesture !== undefined) {
        if (steps.slice(0, at).some(({ do: what, what: back = 'all', piece }) => ['hold', 'arm', 'joint'].includes(what) || (what === 'reset' && piece === undefined && ['hold', 'arms', 'joints'].includes(back)))) throw new Refused(at, 'gesture goes by her arms as they are before this call: put them right in one call, and the piece in the next')
        const { draft, step } = before(at)
        brought.set(at, { arms: await this.armsUp(step, draft, at, stages) })
        continue
      }
      if (what === 'redraw') {
        refuseCut(by)
        const { draft, step } = before(at)
        const own = draft.added?.find(({ target }) => target === step.piece)
        if (own) brought.set(at, await this.repaint(step, own, draft, at, lay!, notes))
        else {
          brought.set(at, { over: await this.drawn(step, draft, at, lay!, notes, by) })
          cuts.set(at, cutKey(draft))
        }
        continue
      }
      if (what !== 'add') continue
      if (path !== undefined || code !== undefined ? (path !== undefined && code !== undefined) || key !== undefined || target !== undefined : key === undefined || target === undefined) throw new Refused(at, 'give code, which draws a picture, or path, the file of one; or figure and piece, what is taken from which')
      refuseCut(by)
      const { height, x, y, turn, flip } = steps[at]
      if (code !== undefined) {
        const [across, down] = sizeOf(width, height, at) ?? []
        if (across === undefined || down === undefined) throw new Refused(at, 'with code, give width and height: the size of what it draws on, in pixels of her canvas')
        const { draft } = before(at)
        const { image, frame, said } = await this.painting(at, async painter => painter.newBy(this.host, this.given(draft, steps[at].name ?? this.out().out.nameless, lay!), code, { width: across, height: down, ...usualMiddle(this.out().out.playback), ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }), turn, flip }))
        notes.push(...saidOf(said, at))
        brought.set(at, { image, frame })
        continue
      }
      if (height !== undefined) throw new Refused(at, 'height goes with code: a picture’s goes with its width')
      if (path !== undefined) {
        refuseAway(path, at)
        if (!/\.(?:png|jpe?g|webp)$/i.test(path)) throw new Refused(at, 'the picture must be a png, jpg or webp')
        const { image } = await this.host.importImage(path).catch(error => { throw new Refused(at, `the picture could not be taken in (${String(error).slice(0, 160)}); png, jpg and webp can be, by the file’s whole path`) })
        brought.set(at, { image: await this.fitting(image, width) })
        continue
      }
      const { out } = this.out()
      const from = key === out.figure.key ? out.figure : (await this.host.figures()).find(figure => figure.key === key && !figure.aside)
      if (!from) throw new Refused(at, `there is no figure ${key} on this computer to take from; get_project lists them`)
      const id = key === out.figure.key ? out.version : from.versions[from.shown ?? from.versions.length - 1]
      const manifest = await this.host.manifest(id)
      const playback = manifest.anime25dPlayback as Playback
      const row = pieceRows(playback).find(row => row.target === target)
      if (!row || row.holdsSkin) throw new Refused(at, row ? `${target} cannot be taken: skin is drawn in one with it` : `${from.name} has no piece ${target} as she was saved last; get_figure with her key lists them`)
      if (!mayGoOn(playback, out.playback)) throw new Refused(at, `${key} was made of a character whose terms and mark would not go with a piece of it: that can only be put on a figure of the same character, and is not to be brought in as a picture either`)
      brought.set(at, { taken: await takenWithBones(this.host, id, manifest, target!), from: playback, name: out.called(row) })
    }
    refuseCut(by)
    return { brought, notes, cuts }
  }

  /** Does `work`, and says of which step it is what could not be drawn in it. */
  private async painting<T>(at: number, work: (painter: Painter) => Promise<T>): Promise<T> {
    const painter = await this.painter()
    return work(painter).catch(error => { throw error instanceof Error && error.name === 'Unpaintable' ? new Refused(at, error.message) : error })
  }

  /** What code that draws a piece is given of her. */
  private given(draft: Draft, name: string, lay: Lay): Parameters<Painter['newBy']>[1] {
    const { playback } = this.out().out
    return { playback, points: landmarksOf(playback, draft), name, laid: () => lay(draft) }
  }

  /** What `step` marks, cut out of the layer it says or, when it says none, the one seen there. `marked`: what the steps before it have cut out; it is told of this one. */
  private async cut({ area, from }: FigureStep, at: number, marked: { from: string, mask: ImageData }[]): Promise<{ cut: Cut, under: string[] }> {
    const { out } = this.out()
    if (!area?.some(({ erase }) => !erase)) throw new Refused(at, 'area is needed: what is to be split off')
    for (const { points, radius } of area) if (points.some(point => point.length !== 2) || (radius === undefined && points.length < 3)) throw new Refused(at, 'a point is [x, y]; what has no radius goes round with 3 points at least')
    const url = await this.host.atlasUrl(out.ground)
    const atlas = await atlasPixels(url).finally(() => URL.revokeObjectURL(url))
    const mask = maskOfArea(area, out.playback)
    // What is taken off is not seen there; said by name, it is what is meant.
    const sources = sourcesUnder(out.playback, mask, atlas, from === undefined ? out.rows.flatMap(row => (out.draft.changes[row.target]?.removed ? row.layers : [])) : [])
    if (sources.length === 0) throw new Refused(at, 'nothing that can be split off is drawn there: only what is worn or held, and hair, can be')
    if (from !== undefined && !sources.some(({ layer }) => layer === from)) throw new Refused(at, `${from} draws nothing there; ${sources.map(({ layer }) => layer).join(', ')} do`)
    const source = from ?? sources[0].layer
    const rest = new ImageData(mask.data.slice(), mask.width, mask.height)
    for (const before of marked) if (before.from === source) for (let i = 3; i < rest.data.length; i += 4) if (before.mask.data[i] >= 128) rest.data[i] = 0
    if (!sourcesUnder(out.playback, rest, atlas).some(({ layer }) => layer === source)) throw new Refused(at, `all that ${source} draws there is split off by a step before this one`)
    marked.push({ from: source, mask })
    const kept = await keepMask(this.host, mask)
    if (!kept) throw new Refused(at, 'the area is empty')
    const cut = { from: source, ...kept }
    return { cut, under: from === undefined ? sources.slice(1).map(({ layer }) => layer) : [] }
  }

  /** Her arms with the hand up that a step puts a piece on. */
  private async armsUp({ gesture, piece, worn_on: mount }: FigureStep, draft: Draft, at: number, stages: Stages): Promise<Arms> {
    const { out } = this.out()
    const worn = draft.added?.find(({ target }) => target === piece)
    if (!worn) throw new Refused(at, `gesture: there is no added piece ${piece}`)
    const on = mount ?? worn.mount
    const held = heldOf({ gesture: gesture as Held['gesture'], ...(/^handwear@[lr]$/.test(on) ? { hand: on.endsWith('l') ? 'L' : 'R' } : {}) }, gesturesOf(out.playback))
    const key = `${held.gesture} ${held.hand}`
    const there = stages.get(key)
    if (there) return there.arms
    // Each is a figure of its own on the graphics card.
    if (stages.size === MOST_STAGES) throw new Refused(at, `pieces are put on her hands in ${MOST_STAGES} gestures at most in one call`)
    // Where nothing of her arms was changed since she was saved, they are those she was saved with.
    const armsOf = ({ arms, reaches, joints, anchors }: Draft) => JSON.stringify([arms, reaches, joints, anchors].map(some => some ?? {}))
    const { manifest, url } = await (armsOf(out.draft) === armsOf(out.saved) ? loaded(this.host, out.version) : this.drafted())
    const stage = await armsHeld(manifest, url, held).finally(() => URL.revokeObjectURL(url))
    stages.set(key, stage)
    return stage.arms
  }

  /** The layers of one of her pieces that a step draws over, by its code or with the picture at its path. `draft`: as the steps before it leave her. */
  private async drawn(step: FigureStep, draft: Draft, at: number, lay: Lay, notes: string[], by: By): Promise<readonly Over[]> {
    const { out } = this.out()
    const { piece, path, code, layer } = step
    const row = withSplit(out.rows, draft.assigned).find(({ target }) => target === piece)
    if (!row) throw new Refused(at, piece === undefined ? 'piece is needed to redraw' : `there is no piece ${piece}`)
    if (draft.changes[row.target]?.removed) throw new Refused(at, `${piece} is taken off: put_on first`)
    refuseBoth(step, at)
    if (step.width !== undefined || step.height !== undefined) throw new Refused(at, 'width and height are of a piece that was added; a layer of hers keeps its size')
    if (path !== undefined) {
      const own = layerOf(row, step, at)
      const over = await this.painting(at, async painter => painter.layerFrom(this.host, await lay(draft), own, draft.changes[row.target]?.redrawn, path))
      if (over.scaled) notes.push(over.scaled)
      return [over]
    }
    // One picture of several is of all of them: a pattern goes on from one to the next.
    const layers = layer === undefined ? row.layers : [layerOf(row, step, at)]
    const laid: Laid = await lay(draft)
    const { made, same, said, bare = [], unsure } = await this.painting(at, painter => painter.layersBy(this.host, laid, layers, draft.changes[row.target]?.redrawn, code!, landmarksOf(out.playback, draft), () => refuseCut(by)))
    const held = made.length < layers.length ? (await this.painter()).heldOf(laid, layers) : []
    notes.push(
      ...held.map(({ layer, pieces }) => `${layer} was not drawn over: it holds part of ${pieces.join(', ')}. Take that off, or split it off, first.`),
      ...sameOf(same, at), ...unsureOf(unsure, at), ...saidOf(said, at),
      ...(bare.length > 0 ? [`steps[${at}]: no sleeve was found in ${bare.join(', ')}: f.sleeve was clear all over.`] : []),
    )
    return made
  }

  /** Another picture for `own`, a piece that was added, by a step's code or from its path. */
  private async repaint(step: FigureStep, own: Added, draft: Draft, at: number, lay: Lay, notes: string[]): Promise<Brought> {
    refuseBoth(step, at)
    const { code, path, layer } = step
    if (layer !== undefined && layer !== own.target) throw new Refused(at, `${own.target} was added, and is one layer: leave layer out`)
    if (path !== undefined && (step.width !== undefined || step.height !== undefined)) throw new Refused(at, 'width and height go with code; place sizes the piece')
    const { made, same, said, unsure } = await this.painting(at, painter => painter.anew(this.host, this.given(draft, own.label, lay), own, code === undefined ? { path: path! } : { code, size: sizeOf(step.width, step.height, at) }))
    notes.push(...(made?.scaled ? [made.scaled] : []), ...sameOf(same, at), ...unsureOf(unsure, at), ...saidOf(said, at))
    return { anew: made }
  }

  /** `image` no larger than there is use for on her: a picture is kept as large as it came, and can be made only so much smaller there. */
  private async fitting(image: KeptImage, width: number | undefined): Promise<KeptImage> {
    const most = Math.max(1, width === undefined ? canvasOf(this.out().out.playback).width / 3 * 2 : width * 4)
    if (image.width <= most * 1.25) return image
    const plain = { image: image.hash, ...image, scale: most / image.width * 100, turn: 0, flip: false, middle: [image.width / 2, image.height / 2] as [number, number] }
    return (await drawShape(this.host, plain)).image
  }

  look(asked: Look): Promise<Done> {
    return this.inTurn(() => this.picture(asked))
  }

  /** Does `work` once what was asked for before is done: a package made to be looked at is there until the next is. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.looking.then(work)
    this.looking = done.catch(() => {})
    return done
  }

  /** The package that a save would make now. */
  drafted(): Promise<{ manifest: Record<string, unknown>, url: string }> {
    const { key } = this.out().out.figure
    return this.inTurn(async () => {
      const { hands, out } = this.out()
      if (out.figure.key !== key) throw new NotDone('busy', 'The user opened another figure meanwhile. Read the project again.')
      return loaded(this.host, (await hands.made()).id)
    })
  }

  private async picture({ figure: other, remark: number, poses: asked, view = 'whole', piece, x, y, width, height, saved = false, version, against, shake = false, over, size = 1200 }: Look): Promise<Done> {
    if (shake && (asked?.length ?? 1) > 1) throw new NotDone('bad_value', 'shake takes one pose: she is shown in it at several moments.')
    if (over && shake) throw new NotDone('bad_value', 'over is drawn on her at rest, not while she is shaken.')
    if (against !== undefined && (shake || over)) throw new NotDone('bad_value', 'against goes with neither shake nor over.')
    if (view === 'area' ? [x, y, width, height].some(value => value === undefined) : [x, y, width, height].some(value => value !== undefined)) throw new NotDone('bad_value', 'x, y, width and height go with the view area, all four.')
    if (number !== undefined && (asked || view !== 'whole' || piece !== undefined || shake || against !== undefined)) throw new NotDone('bad_value', 'remark shows where that one is, as she was held then: give no poses, view, piece, shake or against with it.')
    const poses = asked ?? (shake || over || number !== undefined ? [{}] : USUAL)
    if (other && this.desk?.hands?.read()?.figure.key === other.key) other = undefined
    if (other && (saved || over === 'bones' || poses.some(({ as_the_user: seen }) => seen))) throw new NotDone('bad_value', 'saved, over bones and as_the_user are of the figure that is open: open_figure first.')
    await this.desk?.hands?.ready()
    const now = other ? null : this.out()
    const figure = other ?? now!.out.figure
    const versionOf = async (id: string) => {
      if (!figure.versions.includes(id)) throw new NotDone('not_found', 'She has no such version. get_figure with versions lists them.')
      if (figure.site) await this.host.fetchVersion(figure.key, id)
      return id
    }
    const old = version ?? (other ? current(other) : undefined)
    if (old !== undefined) {
      if (saved || over === 'bones') throw new NotDone('bad_value', 'version goes with neither saved nor over bones.')
      await versionOf(old)
    }
    // One of another package may be drawn on another canvas.
    const playback = old === undefined ? now!.out.playback : (await this.host.manifest(old)).anime25dPlayback as Playback
    const box = view === 'area' ? { x: x!, y: y!, width: width!, height: height! } : view === 'piece' ? await this.boxOfPiece(piece, old === undefined ? now!.out : null, playback) : undefined
    const held = now ? now.out.onScreen.held : AT_REST
    const gestures = gesturesOf(playback)
    const remark = number === undefined ? null : remarkOf(ofFigure(figure.key), number)
    const helds = remark ? [heldWith(remark.held ?? AT_REST, gestures)] : poses.map(pose => heldOf(pose, gestures, held, looksOf(playback), controlsOf(playback)))
    if (over === 'bones' && helds.some(isPosed)) throw new NotDone('bad_value', 'over bones is drawn where she is at rest: the head must be straight, the face one that does not move it, no hand up, and no controls set that move the body, arms or bangs.')
    const names = remark ? [`remark ${remark.id}`] : shake ? SHAKEN.map(at => `${at} s`) : poses.map((pose, index) => nameOf(pose, helds[index]))
    const rev = now && revOf(now.hands)
    const { id, leftOut, notes } = old !== undefined ? { id: old, leftOut: [], notes: [] } : saved ? { id: now!.out.version, leftOut: [], notes: [] } : await now!.hands.made()
    const framed = remark && boxIn(remark.area, canvasOf(playback))
    const region = framed ? aboutBox(framed, canvasOf(playback)) : view === 'area' ? within(box!, canvasOf(playback)) : regionOf(playback, view, box)
    const marks = over === 'grid' ? { grid: true } : over === 'bones' ? { bones: await this.marksOf(saved ? { ...now!.out, draft: now!.out.saved } : now!.out, view === 'piece' ? piece : undefined) } : {}
    const { otherwise, ...image } = await drawSheet(this.host, id, helds, names, { region, size, ...marks, ...(framed ? { framed: [framed] } : {}), ...(shake ? { shaken: SHAKEN } : {}), ...(against === undefined ? {} : { against: against !== 'saved' ? await versionOf(against) : now ? now.out.version : await versionOf(current(figure)) }) })
    const unseen = old === undefined && !saved && !shake ? unseenOf(now!.out, helds, names) : []
    return {
      data: {
        ...(rev ? { rev } : { figure: figure.key }),
        showing: old !== undefined ? version === undefined ? 'as she is saved' : 'as she was in that version' : saved || !now!.out.unsaved ? 'as she is saved' : 'with what is unsaved',
        pictures: names, shows: rounded(region), ...(remark ? { framed, words: remark.words } : {}),
        ...(otherwise ? { otherwise: otherwise.map((boxes, index) => ({ picture: names[index], boxes: boxes.map(({ x, y, w, h }) => rounded({ x, y, width: w, height: h })) })), ...(otherwise.every(boxes => boxes.length === 0) ? { how: 'In these poses the two look alike.' } : {}) } : {}),
        ...(unseen.length > 0 ? { not_seen: unseen } : {}),
        ...toldOf(leftOut, notes),
      },
      image: image as { type: string, data: string },
    }
  }

  /** Where a piece is: one of those of the figure as she is open, or of the package `playback` alone. */
  private async boxOfPiece(piece: string | undefined, out: FigureOut | null, playback: Playback): Promise<Box> {
    if (piece === undefined) throw new NotDone('bad_value', 'piece is needed for the view piece.')
    const row = (out?.rows ?? changeable(playback)).find(({ target }) => target === piece)
    if (row && isCutOut(row, playback)) {
      const drawn = await out?.whereOf(row.layers)
      if (drawn) return { x: drawn.x, y: drawn.y, width: drawn.w, height: drawn.h }
      const { x, y, width, height } = boxOf(playback, row.layers)
      return { x: x - width / 2, y: y - height / 2, width, height }
    }
    const own = out && (out.draft.added?.find(({ target }) => target === piece) ?? await this.cutBox(out.draft, piece))
    if (!own) throw new NotDone('not_found', `There is no piece ${piece}. get_figure lists them.`)
    return own
  }

  /** What was split off or into pieces: from which layer, and where, by the piece it went to. */
  private async areasOf(draft: Draft): Promise<Map<string, { from: string, at: ReturnType<typeof middled> }[]>> {
    const areas = new Map<string, { from: string, at: ReturnType<typeof middled> }[]>()
    for (const { target, from, mask, x, y } of draft.assigned ?? []) {
      const { width, height } = await this.host.imagePixels(mask).catch(() => ({ width: 0, height: 0 }))
      areas.set(target, [...areas.get(target) ?? [], { from, at: width > 0 ? middled({ x, y, w: width, h: height }) : null }])
    }
    return areas
  }

  /** Where what was split off as `piece` is; undefined when nothing was. */
  private async cutBox(draft: Draft, piece: string | undefined): Promise<{ x: number, y: number, width: number, height: number } | undefined> {
    const own = splitOff(draft).some(({ target }) => target === piece) ? draft.assigned!.filter(({ target }) => target === piece) : []
    if (own.length === 0) return undefined
    const cuts = await Promise.all(own.map(async ({ mask, x, y }) => ({ x, y, ...await this.host.imagePixels(mask) })))
    const [x, y] = [Math.min(...cuts.map(cut => cut.x)), Math.min(...cuts.map(cut => cut.y))]
    return { x, y, width: Math.max(...cuts.map(cut => cut.x + cut.width)) - x, height: Math.max(...cuts.map(cut => cut.y + cut.height)) - y }
  }

  /** What of her bones is drawn over her: all, or those of `piece`. */
  private async marksOf(out: FigureOut, piece: string | undefined): Promise<Marks> {
    const { draft, rows, playback } = out
    const own = await this.chainsOf(out)
    const targets = [...rows.filter(row => !row.arms && !row.holdsSkin && !draft.changes[row.target]?.removed), ...draft.added ?? []].map(({ target }) => target).filter(target => piece === undefined || target === piece)
    const still = new Set([...rows.filter(row => isStill(draft.changes[row.target])).map(({ target }) => target), ...(draft.added ?? []).filter(isStill).map(({ target }) => target)])
    return {
      points: piece === undefined ? { ...skeletonOf(playback), ...draft.joints, ...anchorsOf(playback, draft.anchors) } : {},
      chains: targets.filter(target => !still.has(target)).flatMap(target => bonedLayers(draft, rows, playback, target).flatMap(layer => draft.chains?.[layer] ?? own.get(layer) ?? [])),
      strands: piece === undefined || HAIR.includes(piece as never) ? HAIR.filter(role => piece === undefined || role === piece).flatMap(role => hairOf(playback, role, draft.hair).flatMap(({ chains }) => chains)) : [],
      arms: piece === undefined ? drawnArms(playback, draft.arms).map(({ gesture, side, arm }) => ({ gesture, side, joints: [arm.shoulder, arm.elbow, arm.wrist] })) : [],
    }
  }

  /** Writes layers of a piece out, to be drawn over and put back with the step `redraw`. */
  async layersOut({ piece, layers }: { piece?: string, layers?: string[] }, dir: string, by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    const own = out.editable && out.draft.added?.find(({ target }) => target === piece)
    if (own) {
      if (layers?.some(layer => layer !== piece)) throw new NotDone('bad_value', `${piece} was added, and is one layer: leave layers out.`)
      const painter = await this.painter()
      const { path, guide } = await hands.onGround(lay => painter.takeOut(this.host, this.given(out.draft, own.label, lay), own, dir, own.label))
      return { data: { written: [{ layer: own.target, path, guide }], how: 'path is the piece’s picture alone, as large as it came and not turned; guide is all of her at that place, to draw by. Draw on path without changing its proportions, and put it back with edit_figure: redraw, with piece and path. Its place, size and colour stay as they are.' } }
    }
    const row = out.rows.find(({ target }) => target === piece)
    if (!row || !out.editable) throw new NotDone(piece === undefined ? 'bad_value' : 'not_found', piece === undefined ? 'piece is needed: whose layers.' : `There is no piece ${piece} whose layers can be drawn over. get_figure lists them.`)
    const other = layers?.find(layer => !row.layers.includes(layer))
    if (other !== undefined) throw new NotDone('bad_value', `${piece} has no layer ${other}: ${row.layers.join(', ')}.`)
    const { written, held } = await hands.takeLayers(row, layers ?? row.layers, dir, by.signal)
    return { data: { written, ...(held.length > 0 ? { not_written: held.map(({ layer, pieces }) => ({ layer, how: `It holds part of ${pieces.join(', ')}: take that off, or split it off, first.` })) } : {}), how: 'path is the layer alone, on nothing; guide is all of her at that place, to draw by. Draw on path without changing its size, keep it clear where nothing is, and put it back with edit_figure: redraw, with piece, layer and path. Colours changed in the draft are not in it: they go on it again.' } }
  }

  async save({ base_rev, name }: { base_rev: string, name?: string }, by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    if (!out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
    refuseClash(out, hands.log.since(this.read(hands, out, base_rev), by))
    const made = await hands.save(by, name)
    if (!made) throw new NotDone('cannot_do', 'Nothing of her is unsaved.')
    const { figure, leftOut, notes, known } = made
    return {
      data: {
        rev: revOf(hands), key: figure.key, source_name: figure.name, version: figure.versions[figure.shown ?? figure.versions.length - 1], versions: figure.versions.length, ...toldOf(leftOut, notes),
        how: out.figure.site
          ? `She is saved on this computer, ${known ? 'as a new version of the figure that was here already' : 'as a figure'} under key. The site still has her as before, and the draft of the site’s stays open: the user presses save there to have it on the site.`
          : 'A film goes on with the version it was given: open_project with her key puts this one in.',
      },
    }
  }

  /** Takes back the last change `by` made to her; `again`: does again what it took back last. */
  async undo(by: By, again = false): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    const own = hands.log.own(by, again)
    if (!own) throw new NotDone('cannot_do', again ? 'There is nothing you undid on her to do again, or you have changed something since.' : 'There is no change of yours to her left to undo.')
    refuseClash(out, own.clash)
    if (again) hands.change(by, own.label, own.without)
    else hands.back(by, own.label, own.without)
    own.taken()
    return { data: { rev: revOf(hands), [again ? 'done_again' : 'undone']: own.label } }
  }
}

/** Her held as `asked`; refused when a gesture was not drawn for her. */
export function heldOf(asked: Asked, gestures: Gestures, user: Held = AT_REST, looks: readonly Drawn[] = LOOKS, can: readonly string[] = FINE_NAMES): Held {
  const from = asked.as_the_user ? facedWith(user, looks) : AT_REST
  const { head, yaw, pitch, roll, face = from.face, sign = from.sign ?? 'none', mouth = from.mouth, gesture = from.gesture, hand = asked.gesture === undefined && from.gesture !== 'rest' ? from.hand : undefined, light = from.light, wind = from.wind } = asked
  const by = hand ?? handFor(gestures, gesture, 'both')
  if (by === null || !canGesture(gestures, gesture, by)) throw new NotDone('cannot_do', `The gesture ${gesture} was not drawn for ${hand === undefined || hand === 'both' ? 'both hands' : `the hand ${hand}`}. Drawn: L ${gestures.L.join(', ') || 'none'}; R ${gestures.R.join(', ') || 'none'}.`)
  for (const look of [face, sign]) if (isLook(look) && !looks.includes(look)) throw new NotDone('cannot_do', `${look} was not drawn for her: she can be shown with ${looks.join(', ')}.`)
  for (const [name, value] of Object.entries(asked.controls ?? {})) {
    const fine = FINE_NAMES.find(each => each === name)
    if (!fine || !can.includes(name)) throw new NotDone('bad_value', `controls: ${fine ? `${name} would move nothing of her` : `there is no ${name.slice(0, 40)}`}; there are ${FINE_NAMES.filter(each => can.includes(each)).join(', ')}. Her head goes by head, yaw, pitch and roll.`)
    const { min, max } = CONTROLS[fine]
    if (!(typeof value === 'number' && value >= min && value <= max)) throw new NotDone('bad_value', `controls: ${name} is a number from ${min} to ${max}.`)
  }
  const fine = { ...from.fine, ...asked.controls }
  // One picture of her: what she does as time goes on is not in it.
  const { sign: _, fine: __, idle: ___, blinks: ____, talks: _____, follows: ______, ...others } = from
  const turned = { ...others, ...(head === undefined ? {} : head === 'straight' ? { headYaw: 0, headPitch: 0, headRoll: 0 } : headOf(head)), ...(yaw === undefined ? {} : { headYaw: yaw }), ...(pitch === undefined ? {} : { headPitch: pitch }), ...(roll === undefined ? {} : { headRoll: roll }) }
  return { ...withinReach(turned), face: face === 'half-shut' ? 'rest' : face, ...(face === 'half-shut' ? { lids: 0.5 } : {}), ...(sign === 'none' ? {} : { sign }), mouth, gesture, hand: by, light, wind, ...(Object.keys(fine).length > 0 ? { fine } : {}) }
}

/** What a picture is called: by the pose it was asked for, and as far as she is turned in it. */
function nameOf({ as_the_user: seen, head = seen ? undefined : 'straight', yaw, pitch, roll, face, sign, mouth, gesture, light, wind, controls }: Asked, held: Held): string {
  const turned = yaw === undefined && pitch === undefined && roll === undefined ? head : `${held.headYaw}, ${held.headPitch}, ${held.headRoll}`
  return [seen && 'as the user has her', turned, face, sign && sign !== 'none' && `sign ${sign}`, mouth && mouth !== 'rest' && `mouth ${mouth}`, gesture, light && light !== 'off' && `light ${light}`, wind && 'wind', ...Object.entries(controls ?? {}).map(([name, value]) => `${name} ${value}`)].filter(name => name && name !== 'rest').join(', ')
}

/** How she is held, in the words of a pose; `at rest` when she is. */
function poseTold(held: Held): Record<string, unknown> | string {
  if (isAtRest(held)) return 'at rest'
  const { headYaw, headPitch, headRoll, face, sign, mouth, gesture, hand, light, wind, fine } = held
  return {
    ...(headYaw || headPitch || headRoll ? { yaw: headYaw, pitch: headPitch, roll: headRoll } : {}),
    ...(face === 'rest' ? {} : { face }), ...(sign ? { sign } : {}), ...(mouth === 'rest' ? {} : { mouth }), ...(gesture === 'rest' ? {} : { gesture, hand }), ...(light === 'off' ? {} : { light }), ...(wind ? { wind } : {}), ...(fine ? { controls: fine } : {}),
  }
}

/** Which pieces worn on a hand are not seen in which picture, and why. */
function unseenOf({ playback, draft }: FigureOut, helds: readonly Held[], names: readonly string[]): Record<string, unknown>[] {
  return (draft.added ?? []).flatMap(piece => helds.flatMap((held, index) => {
    const why = outOfSight(playback, held, piece, canvasOf(playback).height)
    const by = why === 'below' ? raisedFor(playback, piece.mount) : null
    return why ? [{ piece: piece.target, picture: names[index], how: `${UNSEEN[why]}${by ? ` Look with gesture ${by.gesture}, hand ${by.hand}.` : ''}` }] : []
  }))
}

interface Box { x: number, y: number, width: number, height: number }
const rounded = (box: Box) => Object.fromEntries(Object.entries(box).map(([name, value]) => [name, Math.round(value)]))

/** What of `box` is on a canvas of `size`. */
function within(box: Box, size: { width: number, height: number }): Box {
  const [left, top] = [Math.max(0, box.x), Math.max(0, box.y)]
  const [right, bottom] = [Math.min(size.width, box.x + box.width), Math.min(size.height, box.y + box.height)]
  if (right - left < 8 || bottom - top < 8) throw new NotDone('bad_value', `That is not on her canvas, which is ${size.width} by ${size.height}, or too small: 8 pixels each way at least.`)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** What of her is no piece and is told in what she is drawn of, by its layers' role. */
const UNDER: Record<string, string> = { neck: 'neck', ears: 'ears', face: 'face', irides: 'eyes', eyebrow: 'eyebrows' }

/** What she is drawn of, back to front: each piece where the front-most of its layers is, and what of her is under or over them. */
export function stackOf(playback: Playback): string[] {
  const rows = changeable(playback)
  const layers = playback.layers.flatMap((layer, index) => {
    const name = rowOfLayer(rows, layer.name)?.target ?? UNDER[layer.role ?? '']
    return name === undefined ? [] : [{ name, at: (layer as { z?: number }).z ?? index }]
  }).sort((a, b) => a.at - b.at)
  return layers.flatMap(({ name }, index) => (layers.findLastIndex(other => other.name === name) === index ? [name] : []))
}

/** Whether all that moves in `layers` swings by bones, the package's own or those put by hand. */
const hangsByBones = (layers: readonly string[], draft: Draft, boned: readonly string[] = []) => layers.length > 0 && layers.every(layer => draft.chains?.[layer] !== undefined || boned.includes(layer))

const hundredths = (value: number) => Math.round(value * 100) / 100

/** How a piece moves, in the words of edit_figure. */
function motionTold({ motion, stiffness, weight, anchor }: Motion, bones: boolean): Record<string, unknown> {
  return { motion, stiffness: hundredths(stiffness), weight: hundredths(weight), ...(motion === 'rigid' ? {} : bones ? { swings_by: 'its bones' } : { x: Math.round(anchor[0]), y: Math.round(anchor[1]) }) }
}

function refuseAway(path: string, at: number) {
  if (/^[\\/]{2}/.test(path)) throw new Refused(at, 'only files on this computer')
}

/** What `id`, of no piece, is changed to, in the words of edit_figure; null: it is as the package has it. */
function fieldTold(id: string, draft: Draft, playback: Playback): Record<string, unknown> {
  const [, of, name] = /^draft\.(\w+) ?(.*)$/.exec(id)!
  const [first, last] = [name.slice(0, name.lastIndexOf(' ')), name.slice(name.lastIndexOf(' ') + 1)]
  switch (of) {
    case 'joints': return { joint: name, at: draft.joints?.[name] ?? null }
    case 'anchors': return { joint: name, at: draft.anchors?.[name as Anchor] ?? null }
    case 'chains': return { layer: name, chains: draft.chains?.[name] ?? null }
    case 'hair': return { layer: name, strands: draft.hair?.[name]?.map(({ x, rootY, tipY }) => ({ x, root: rootY, tip: tipY })) ?? null }
    case 'arms': {
      const arm = drawnArms(playback, draft.arms).find(({ layer }) => layer === name)
      return { raised_arm: arm ? { gesture: arm.gesture, side: arm.side, ...arm.arm } : name, ...(draft.arms?.[name] ? {} : { as_the_package_has_it: true }) }
    }
    case 'reaches': {
      const [gesture, side] = name.split('@')
      const hand = handsOf(playback, { gesture: gesture as Held['gesture'], hand: side.toUpperCase() as 'L' | 'R' })[0]
      return { gesture, side: side.toUpperCase(), hold: draft.reaches?.[name] && hand ? holdTold(draft.reaches[name], hand) : null }
    }
    case 'turns': return { part: first, way: last, turn: draft.turns?.[name] ?? null }
    case 'assigned': {
      const own = (draft.assigned ?? []).filter(({ target }) => target === name)
      return { id: name, ...(own[0]?.label === undefined ? {} : { source_name: own[0].label }), split_off: own.length > 0 ? own.map(({ from }) => ({ from })) : null, ...(own.some(({ label }) => label !== undefined) && draft.chains?.[name] ? { chains: draft.chains[name] } : {}) }
    }
    default: return { [of]: 'changed' }
  }
}

function refuseClash({ figure }: FigureOut, clash: readonly Clash[]) {
  if (clash.length > 0) throw new NotDone('changed_meanwhile', 'The same was changed since you read her. Read her again with get_figure, by her key, and decide from what is there now; when in doubt, ask the user. Nothing was done.', { figure: figure.key, changed: clash.slice(0, 20) })
}

function toldOf(leftOut: readonly LeftOut[], notes: readonly string[]): Record<string, unknown> {
  return { ...(leftOut.length > 0 ? { not_done: leftOut.map(({ why, do: what, piece, step }) => ({ do: STEP_NAMES[what] ?? what, piece, ...placeIn(step), why, ...(WHY[why] ? { how: WHY[why] } : {}) })) } : {}), ...(notes.length > 0 ? { notes } : {}) }
}

/** Which part of what it names a step is of. */
function placeIn(step: LeftOut['step']): Record<string, unknown> {
  const { from, layer, gesture, side, joint, way } = (step ?? {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries({ from, layer, gesture, side, joint, way }).filter(([, value]) => typeof value === 'string'))
}

/** The pieces of a figure that can be taken to put on another. */
export function takeable(playback: Playback): { id: string, source_name?: string, kind: PieceRow['role'] }[] {
  return pieceRows(playback).filter(row => !row.holdsSkin).map(({ target, label, role }) => ({ id: target, ...(label === undefined ? {} : { source_name: label }), kind: role }))
}

/** Where `layers` are on the canvas: their middle, and how large they are together. */
function boxOf({ layers: all }: Playback, layers: readonly string[]) {
  const own = all.filter(({ name }) => layers.includes(name))
  const [left, top] = [Math.min(...own.map(({ x = 0 }) => x)), Math.min(...own.map(({ y = 0 }) => y))]
  const [right, bottom] = [Math.max(...own.map(({ x = 0, w = 0 }) => x + w)), Math.max(...own.map(({ y = 0, h = 0 }) => y + h))]
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), width: Math.round(right - left), height: Math.round(bottom - top) }
}

/** Points of hers on the canvas, to place things by. */
function landmarksOf(playback: Playback, { joints }: Draft): Record<string, unknown> {
  const { face } = (playback as { anchors?: { face?: { x0?: number, x1?: number, y0?: number, y1?: number } } }).anchors ?? {}
  const points = { ...bodyOf(playback, canvasOf(playback)).face, ...skeletonOf(playback), ...joints }
  return {
    ...Object.fromEntries(Object.entries(points).map(([name, [x, y]]) => [name, [Math.round(x), Math.round(y)]])),
    ...(face?.x0 !== undefined && face.x1 !== undefined && face.y0 !== undefined && face.y1 !== undefined ? { face: { left: Math.round(face.x0), top: Math.round(face.y0), right: Math.round(face.x1), bottom: Math.round(face.y1) } } : {}),
  }
}

/** A piece added for an AI to read, in the words of edit_figure: as it will be once its picture is drawn so. */
function plainAdded(piece: Added, draft: Draft): Record<string, unknown> {
  const { middle } = shapeOf(piece)
  const { width, height, scale, turn, flip } = piece.asks?.shape ?? shapeOf(piece)
  const size = (side: number) => Math.round(side * scale / 100)
  return {
    x: Math.round(piece.x + middle[0]), y: Math.round(piece.y + middle[1]), ...(width > 0 ? { width: size(width), height: size(height), width_from_to: [Math.ceil(width * SCALE.min / 100), Math.floor(width * SCALE.max / 100)] } : {}), ...(turn ? { turn } : {}), ...(flip ? { flip } : {}),
    worn_on: piece.mount, ...piece.place, ...(isShift(piece.recolor) ? { colour: colourTold(piece.recolor) } : {}), ...(codeOf(shapeOf(piece).image) ? { drawn_by_code: true } : {}), motion: piece.motion ? motionTold(piece.motion, hangsByBones([piece.target], draft)) : 'none',
  }
}

/** A change for an AI to read, in the words of edit_figure. */
function plain({ removed, name, recolor, order, motion, redrawn }: Change): Record<string, unknown> {
  return {
    ...(removed ? { taken_off: true } : {}),
    ...(name === undefined ? {} : { source_name: name }),
    ...(recolor ? { colour: colourTold(recolor) } : {}),
    ...(order ? { order } : {}),
    ...(motion === undefined ? {} : { motion: motion === null ? 'none' : { motion: motion.motion, stiffness: motion.stiffness, weight: motion.weight, x: motion.anchor[0], y: motion.anchor[1] } }),
    ...(redrawn ? { drawn_over: Object.keys(redrawn), ...(Object.values(redrawn).some(({ image }) => codeOf(image)) ? { drawn_by_code: Object.entries(redrawn).filter(([, { image }]) => codeOf(image)).map(([layer]) => layer) } : {}) } : {}),
  }
}

const colourTold = ({ hue, saturation, lightness, tint }: Recolor) => ({ hue, saturation, lightness, ...(tint ? { tint: tint.color, tint_strength: tint.strength } : {}) })

/** The code the pictures of `piece` were drawn by, once for all it drew. */
function codesOf(piece: string, { rows, draft }: FigureOut): Record<string, unknown>[] {
  const added = draft.added?.find(({ target }) => target === piece)
  const row = rows.find(({ target }) => target === piece)
  if (!added && !row) throw new NotDone('not_found', `There is no piece ${piece}. get_figure lists them.`)
  if (added) {
    const own = codeOf(shapeOf(added).image)
    return [own ? { code: own.code, ...(own.frame ? { width: own.frame.width, height: own.frame.height } : {}), ...(own.code === null ? { how: GONE } : {}) } : { code: null, how: UNKNOWN }]
  }
  const layers = new Map<string | null | undefined, string[]>()
  for (const [layer, { image }] of Object.entries(draft.changes[piece]?.redrawn ?? {})) {
    const own = codeOf(image)?.code
    layers.set(own, [...layers.get(own) ?? [], layer])
  }
  return [...layers].map(([code, layers]) => ({ layers, code: code ?? null, ...(typeof code === 'string' ? {} : { how: code === null ? GONE : UNKNOWN }) }))
}
const GONE = 'Code drew it, and is not kept any more. f.original is still the picture from before any code.'
const UNKNOWN = 'Drawn in a file, or by code of which nothing is kept here. f.original is the picture as it is now: look at it first, for what is in it is not to be drawn again.'

/** The size a step says code draws at; undefined when it says none. */
function sizeOf(width: number | undefined, height: number | undefined, at: number): [number, number] | undefined {
  if (width === undefined && height === undefined) return undefined
  if (width === undefined || height === undefined) throw new Refused(at, 'give both width and height')
  const size: [number, number] = [Math.round(width), Math.round(height)]
  // A canvas any graphics card can take, which one drawn on with a shader has to be.
  if (size.some(side => side < 1 || side > MOST_SIDE)) throw new Refused(at, `what code draws on is 1 to ${MOST_SIDE} pixels a side`)
  return size
}
const MOST_SIDE = 4096

function refuseBoth({ code, path }: FigureStep, at: number) {
  if ((code === undefined) === (path === undefined)) throw new Refused(at, code === undefined ? 'give code, which draws the picture, or path, the file it was drawn in' : 'give code or path, not both')
  if (path !== undefined) refuseAway(path, at)
}

const sameOf = (same: readonly string[], at: number) => (same.length > 0 ? [`steps[${at}]: the code left ${same.join(', ')} as ${same.length > 1 ? 'they were' : 'it was'}.`] : [])
const unsureOf = (unsure: readonly string[] = [], at: number) => (unsure.length > 0 ? [`steps[${at}]: how the picture of ${unsure.join(', ')} was drawn is not kept here, so f.original was that picture as it was just now. Look whether anything is in it twice.`] : [])
const saidOf = (said: readonly string[], at: number) => (said.length > 0 ? [`steps[${at}] wrote to its console: ${said.slice(-20).join(' | ')}`] : [])
