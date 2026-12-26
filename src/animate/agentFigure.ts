// What an AI does with the figure that is open to be changed (../figureDesk.ts): reads her pieces,
// changes them in the draft the user sees, looks at her as a save would make her, and saves her on
// this computer. Nothing here reaches the site.

import type { Anchor } from '../anchors.ts'
import type { Chain } from '../chains.ts'
import type { Added, Change, Draft, PieceRow, Playback, Redrawn } from '../edits.ts'
import type { FigureDesk, FigureHands, FigureOut } from '../figureDesk.ts'
import type { Clash } from '../figureLog.ts'
import type { Figure, KeptImage, StudioHost, Taken } from '../host.ts'
import type { Gestures, Held, Pose } from '../looking.ts'
import type { Cut } from '../splitting.ts'
import type { Marks } from './figureSheet.ts'
import type { Brought, FigureStep } from './figureSteps.ts'
import type { By } from './filmStore.ts'
import { anchorsOf } from '../anchors.ts'
import { drawnArms } from '../armBind.ts'
import { isStill } from '../boundSteps.ts'
import { classOf, mountsFor, pieceRows } from '../edits.ts'
import { touchedBetween } from '../figureLog.ts'
import { HAIR, hairOf } from '../hair.ts'
import { AT_REST, canGesture, gesturesOf, handFor, headOf, withinReach } from '../looking.ts'
import { canvasOf } from '../newPiece.ts'
import { drawShape, shapeOf } from '../shape.ts'
import { handsOf } from '../reach.ts'
import { bodyOf, skeletonOf } from '../skeleton.ts'
import { atlasPixels, keepMask, maskOfArea, sourcesUnder } from '../splitting.ts'
import { swungBy, takenWithBones } from '../takeOut.ts'
import { bonedLayers, boundTold, holdTold, splitOff } from './boneSteps.ts'
import { Refused } from './commands.ts'
import { drawSheet, regionOf } from './figureSheet.ts'
import { ADDED_CAN, canDo, figureDone, layerOf, SPLIT_CAN } from './figureSteps.ts'
import { NotDone } from './notDone.ts'

/** How long (ms) the user is waited for. */
const HELD = 10_000

/** How she is held in a picture, as an AI says it. */
export interface Asked { head?: 'straight' | Pose, yaw?: number, pitch?: number, roll?: number, face?: Held['face'], mouth?: Held['mouth'], gesture?: Held['gesture'], hand?: Held['hand'], light?: Held['light'], wind?: boolean }
interface Look { poses?: readonly Asked[], view?: 'whole' | 'face' | 'piece', piece?: string, saved?: boolean, version?: string, shake?: boolean, over?: 'bones' | 'grid', size?: number }
export interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

/** As much of her as tells whether what was changed sits right, when nothing is asked for. */
const USUAL: readonly Asked[] = [{ head: 'straight' }, { head: 'turn-left' }, { head: 'turn-right' }, { head: 'pitch-down' }]

/** When (s) she is seen while she is shaken: as it begins, at each swing's far end, and as what hangs comes to rest. */
const SHAKEN = [0, 0.13, 0.25, 0.38, 0.63, 0.88, 1.4, 1.9, 2.6]

/** What changes the layers' pictures before one is drawn over. */
const GROUND = ['split', 'take_off', 'put_on', 'add', 'drop']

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

  constructor(private readonly host: StudioHost, private readonly desk: FigureDesk | null) {}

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
    return hands && out ? { key: out.figure.key, source_name: out.name, rev: revOf(hands), unsaved: out.unsaved } : null
  }

  /** The key of the figure that is open and the package she is shown as. */
  get opened(): { key: string, name: string, version: string, versions: readonly string[], unsaved: boolean } | null {
    const out = this.desk?.hands?.read()
    return out ? { key: out.figure.key, name: out.name, version: out.version, versions: out.figure.versions, unsaved: out.unsaved } : null
  }

  /** What the player swings the layers of the package she is changed on by, as it is; asked once of each. */
  private swung: { base: string, chains: Promise<Map<string, Chain[]>> } | null = null
  private chainsOf({ base, playback, rows, draft }: FigureOut): Promise<Map<string, Chain[]>> {
    if (this.swung?.base === base) return this.swung.chains
    const layers = rows.filter(row => !row.arms && !row.holdsSkin).flatMap(row => bonedLayers(draft, rows, playback, row.target))
    const chains = layers.length === 0 ? Promise.resolve(new Map<string, Chain[]>()) : this.host.manifest(base).then(manifest => swungBy(this.host, base, manifest, layers))
    this.swung = { base, chains }
    chains.catch(() => { if (this.swung?.chains === chains) this.swung = null })
    return chains
  }

  /** What there is to change of the figure that is open; `bones`: how she is bound, too. */
  async told(bones = false): Promise<Record<string, unknown>> {
    await this.out().hands.ready()
    const chains = bones && this.out().out.editable ? await this.chainsOf(this.out().out) : null
    const { hands, out } = this.out()
    const { rows, draft, editable, unsaved, figure, playback } = out
    const rev = revOf(hands)
    const { opening, lately } = hands.log
    if (!editable) return { can_be_changed: false, how: 'She was changed elsewhere, on a package that is not here: she can only be looked at.' }
    // The package's own, which is not what a piece painted over is turned from.
    const colours = new Map(await Promise.all(rows.map(async row => [row.target, canDo(row).includes('colour') && !draft.changes[row.target]?.redrawn ? await out.colourOf(row).then(colour => colour ?? 'grey', () => undefined) : undefined] as const)))
    // Those that can be changed are among the pieces already.
    const changeable = new Set(rows.filter(row => !row.holdsSkin).map(({ target }) => target))
    return {
      rev,
      unsaved,
      ...(figure.site ? { on_the_site: true } : {}),
      pieces: rows.map(row => {
        const change = draft.changes[row.target]
        return {
          id: row.target, source_name: out.called(row), kind: row.role, ...(row.side ? { side: row.side } : {}),
          ...(colours.get(row.target) ? { own_colour: colours.get(row.target) } : {}),
          can: canDo(row).filter(what => what !== (change?.removed ? 'take_off' : 'put_on')),
          ...(row.arms ? { layers: row.layers.map((layer, index) => ({ layer, gesture: row.arms![index].gesture })) } : { at: boxOf(playback, row.layers), ...(row.layers.length > 1 ? { layers: row.layers } : {}) }),
          ...(row.arms || row.holdsSkin ? {} : { motion: row.mixedParts ? 'several' : row.motion?.motion ?? 'none' }),
          ...(row.mixedParts ? { how: 'Its parts hang from different places: motion can only be none, or reset.' } : {}),
          ...(change ? { changed: plain(change) } : {}),
        }
      }).concat((draft.added ?? []).map(piece => ({ id: piece.target, source_name: piece.label, kind: classOf(piece.target), added: plainAdded(piece), can: [...ADDED_CAN] }) as never)).concat(splitOff(draft).map(piece => ({ id: piece.target, source_name: piece.label, split_off: { from: piece.from, worn_on: piece.mount }, can: [...SPLIT_CAN] }) as never)),
      ...(chains ? { bones: boundTold(draft, rows, playback, chains) } : {}),
      order_by: out.references.filter(name => !changeable.has(name)),
      canvas: canvasOf(playback),
      landmarks: landmarksOf(playback, draft),
      worn_on: { 'headwear, earwear': mountsFor('headwear', playback), 'neckwear': mountsFor('neckwear', playback), 'objects': 'any of these' },
      lately: lately.map(({ rev, by, label, touched, back }) => ({ rev: `${opening}.${rev}`, by: by.name ?? 'the user', label, ...(back ? { taken_back: true } : {}), touched: touched.slice(0, 8) })),
    }
  }

  /** `free`: whether the user can be taken from the film, where they may have begun to move something meanwhile. */
  async open(figure: Figure, by: By, free: () => Promise<boolean>): Promise<Done> {
    const hands = this.desk?.hands
    if (!hands) throw new NotDone('busy', 'The studio is still opening. Try again in a few seconds.')
    const other = this.opened?.key !== figure.key
    await this.free(by, other)
    if (other) await hands.open(figure, by.signal)
    const away = await free()
    refuseCut(by)
    if (away) this.desk!.onShow()
    return { data: { key: figure.key, source_name: this.out().out.name, ...await this.told() } }
  }

  async edit({ base_rev, label, dry_run = false, steps }: { base_rev: string, label: string, dry_run?: boolean, steps: FigureStep[] }, by: By): Promise<Done> {
    await this.free(by)
    const { hands: { ready } } = this.out()
    if (!this.out().out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
    this.read(this.out().hands, this.out().out, base_rev)
    await ready()
    const brought = await this.bring(steps, by)
    // Taking pictures in takes a while, and the user goes on.
    await this.free(by)
    const { hands, out } = this.out()
    const read = this.read(hands, out, base_rev)
    // One that is gone, or has another id now, is no mistake of the AI's.
    const there = new Set([...out.rows, ...out.draft.added ?? [], ...splitOff(out.draft)].map(({ target }) => target))
    refuseClash(out, hands.log.since(read, by, steps.flatMap(({ do: what, piece }) => (what === 'add' || piece === undefined || there.has(piece) ? [] : [piece, `draft.assigned ${piece}`]))))
    if (steps.some(({ do: what }) => what === 'redraw') && steps.some(({ do: what, what: back = 'all' }) => GROUND.includes(what) || (what === 'reset' && ['split', 'all'].includes(back)))) throw new NotDone('bad_value', 'redraw goes by the layers as they are now: do it in a call of its own, after those that split, add or take off.')
    const done = (draft: Draft) => figureDone(draft, out.rows, out.references, steps, { playback: out.playback, brought, nameless: out.nameless })
    const after = done(out.draft)
    const touched = touchedBetween(out.draft, after)
    refuseClash(out, hands.log.since(read, by, touched))
    if (!dry_run && touched.length > 0) hands.change(by, label.trim() || 'change', done)
    const whole = steps.flatMap(({ piece }, at) => { const what = brought.get(at); return what && 'taken' in what && (what.taken as Taken & { whole?: boolean }).whole ? [piece!] : [] })
    const again = [...brought.values()].flatMap(what => ('drawn' in what && what.again ? [what.layer] : []))
    const notes = [
      ...(whole.length > 0 ? [`Of the pieces ${whole.join(', ')} the bones could not be brought: each swings as a whole.`] : []),
      ...(again.length > 0 ? [`In the pictures for ${again.join(', ')} there is still what was split off or taken off: it is seen twice. Take the layers out again and draw on those.`] : []),
    ]
    const names = new Map(out.rows.map(row => [row.target, out.called(row)]))
    const added = (draft: Draft, id: string) => draft.added?.find(({ target }) => target === id)
    return {
      data: {
        rev: revOf(hands),
        ...(dry_run ? { dry_run: true } : {}),
        ...(notes.length > 0 ? { notes } : {}),
        changed: touched.map(id => {
          const piece = added(after, id)
          if (piece) return { id, source_name: piece.label, added: plainAdded(piece) }
          if (id.startsWith('draft.')) return fieldTold(id, after, out.playback)
          return { id, source_name: names.get(id) ?? added(out.draft, id)?.label, ...(after.changes[id] ? { changed: plain(after.changes[id]) } : { changed: null }) }
        }),
        how: touched.length === 0 ? 'Nothing is otherwise than it was.' : dry_run ? 'Nothing was changed.' : 'Look at her with look_figure.',
      },
    }
  }

  /** What the steps `add` put on her: pictures taken in, and pieces out of other figures. */
  private async bring(steps: readonly FigureStep[], by: By): Promise<Map<number, Brought>> {
    const brought = new Map<number, Brought>()
    for (const [at, { do: what, path, figure: key, piece: target, width }] of steps.entries()) {
      if (what === 'split') {
        brought.set(at, { cut: await this.cut(steps[at], at) })
        continue
      }
      if (what === 'redraw') {
        brought.set(at, await this.drawn(steps[at], at))
        continue
      }
      if (what !== 'add') continue
      if (path !== undefined ? key !== undefined || target !== undefined : key === undefined || target === undefined) throw new Refused(at, 'give path, a picture; or figure and piece, what is taken from which')
      refuseCut(by)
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
      brought.set(at, { taken: await takenWithBones(this.host, id, manifest, target!), from: playback, name: out.called(row) })
    }
    return brought
  }

  /** What `step` marks, cut out of the layer it says or, when it says none, the one seen there. */
  private async cut({ area, from }: FigureStep, at: number): Promise<Cut> {
    const { out } = this.out()
    if (!area?.some(({ erase }) => !erase)) throw new Refused(at, 'area is needed: what is to be split off')
    for (const { points, radius } of area) if (points.some(point => point.length !== 2) || (radius === undefined && points.length < 3)) throw new Refused(at, 'a point is [x, y]; what has no radius goes round with 3 points at least')
    const url = await this.host.atlasUrl(out.base)
    const atlas = await atlasPixels(url).finally(() => URL.revokeObjectURL(url))
    const mask = maskOfArea(area, out.playback)
    const sources = sourcesUnder(out.playback, mask, atlas)
    if (sources.length === 0) throw new Refused(at, 'nothing that can be split off is drawn there: only what is worn or held, and hair, can be')
    if (from !== undefined && !sources.some(({ layer }) => layer === from)) throw new Refused(at, `${from} draws nothing there; ${sources.map(({ layer }) => layer).join(', ')} do`)
    const kept = await keepMask(this.host, mask)
    if (!kept) throw new Refused(at, 'the area is empty')
    return { from: from ?? sources[0].layer, ...kept }
  }

  /** The picture at a step's path as its layer drawn over. */
  private async drawn(step: FigureStep, at: number): Promise<{ layer: string, drawn: Redrawn | undefined, again: boolean }> {
    const { hands, out } = this.out()
    const row = out.rows.find(({ target }) => target === step.piece)
    if (!row) throw new Refused(at, step.piece === undefined ? 'piece is needed to redraw' : `there is no piece ${step.piece}`)
    if (step.path === undefined) throw new Refused(at, 'path is needed: the picture export_figure wrote, drawn over')
    refuseAway(step.path, at)
    const layer = layerOf(row, step, at)
    const put = await hands.putLayer(layer, step.path).catch(error => { throw new Refused(at, `the picture could not be taken in (${String(error).slice(0, 160)}); it must be a png`) })
    if ('held' in put) throw new Refused(at, `${layer} holds part of ${put.held.join(', ')}: take that off, or split it off, first`)
    if (String(put.size) !== String(put.needs)) throw new Refused(at, `the picture is ${put.size.join(' by ')} and must be ${put.needs.join(' by ')}, as export_figure wrote it`)
    return { layer, drawn: put.image ? { of: put.of, image: put.image.hash } : undefined, again: put.again }
  }

  /** `image` no larger than there is use for on her: a picture is kept as large as it came, and can be made only so much smaller there. */
  private async fitting(image: KeptImage, width: number | undefined): Promise<KeptImage> {
    const most = Math.max(1, width === undefined ? canvasOf(this.out().out.playback).width / 3 * 2 : width * 4)
    if (image.width <= most * 1.25) return image
    const plain = { image: image.hash, ...image, scale: most / image.width * 100, turn: 0, flip: false, middle: [image.width / 2, image.height / 2] as [number, number] }
    return (await drawShape(this.host, plain)).image
  }

  look(asked: Look): Promise<Done> {
    const looked = this.looking.then(() => this.picture(asked))
    this.looking = looked.catch(() => {})
    return looked
  }

  private async picture({ poses: asked, view = 'whole', piece, saved = false, version, shake = false, over, size = 1200 }: Look): Promise<Done> {
    if (shake && (asked?.length ?? 1) > 1) throw new NotDone('bad_value', 'shake takes one pose: she is shown in it at several moments.')
    if (over && shake) throw new NotDone('bad_value', 'over is drawn on her at rest, not while she is shaken.')
    const poses = asked ?? (shake || over ? [{}] : USUAL)
    if (over && poses.some(({ head = 'straight', yaw, pitch, roll }) => head !== 'straight' || yaw || pitch || roll)) throw new NotDone('bad_value', 'over is drawn where she is at rest: the head must be straight.')
    await this.out().hands.ready()
    const { hands, out } = this.out()
    if (version !== undefined) {
      if (saved || over || view === 'piece') throw new NotDone('bad_value', 'version goes with neither saved, over nor the view piece.')
      if (!out.figure.versions.includes(version)) throw new NotDone('not_found', 'She has no such version. get_figure with versions lists them.')
      if (out.figure.site) await this.host.fetchVersion(out.figure.key, version)
    }
    // One of another package may be drawn on another canvas.
    const playback = version === undefined ? out.playback : (await this.host.manifest(version)).anime25dPlayback as Playback
    const layers = view === 'piece' ? out.rows.find(({ target }) => target === piece)?.layers : undefined
    const own = view === 'piece' ? out.draft.added?.find(({ target }) => target === piece) ?? await this.cutBox(out.draft, piece) : undefined
    if (view === 'piece' && !layers && !own) throw new NotDone(piece === undefined ? 'bad_value' : 'not_found', piece === undefined ? 'piece is needed for the view piece.' : `There is no piece ${piece}. get_figure lists them.`)
    const gestures = gesturesOf(playback)
    const helds = poses.map(pose => heldOf(pose, gestures))
    const names = shake
      ? SHAKEN.map(at => `${at} s`)
      : poses.map(({ head = 'straight', yaw, pitch, roll, face, mouth, gesture, light, wind }) => [yaw === undefined && pitch === undefined && roll === undefined ? head : `${yaw ?? 0}, ${pitch ?? 0}, ${roll ?? 0}`, face, mouth && mouth !== 'rest' && `mouth ${mouth}`, gesture, light && light !== 'off' && `light ${light}`, wind && 'wind'].filter(name => name && name !== 'rest').join(', '))
    const rev = revOf(hands)
    const { id, leftOut, notes } = version !== undefined ? { id: version, leftOut: [], notes: [] } : saved ? { id: out.version, leftOut: [], notes: [] } : await hands.made()
    const region = regionOf(playback, view, own ?? layers)
    const marks = over === 'grid' ? { grid: true } : over === 'bones' ? { bones: await this.marksOf(saved ? { ...out, draft: out.saved } : out, view === 'piece' ? piece : undefined) } : {}
    const image = await drawSheet(this.host, id, helds, names, { region, size, ...marks, ...(shake ? { shaken: SHAKEN } : {}) })
    return { data: { rev, showing: version !== undefined ? 'as she was in that version' : saved || !out.unsaved ? 'as she is saved' : 'with what is unsaved', pictures: names, shows: Object.fromEntries(Object.entries(region).map(([name, value]) => [name, Math.round(value)])), ...toldOf(leftOut, notes) }, image }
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
    const targets = [...rows.filter(row => !row.arms && !row.holdsSkin && !draft.changes[row.target]?.removed), ...draft.added ?? [], ...splitOff(draft)].map(({ target }) => target).filter(target => piece === undefined || target === piece)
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
export function heldOf({ head = 'straight', yaw, pitch, roll, face = 'rest', mouth = 'rest', gesture = 'rest', hand, light = 'off', wind = false }: Asked, gestures: Gestures): Held {
  const by = hand ?? handFor(gestures, gesture, 'both')
  if (by === null || !canGesture(gestures, gesture, by)) throw new NotDone('cannot_do', `The gesture ${gesture} was not drawn for ${hand === undefined || hand === 'both' ? 'both hands' : `the hand ${hand}`}. Drawn: L ${gestures.L.join(', ') || 'none'}; R ${gestures.R.join(', ') || 'none'}.`)
  const turned = { ...AT_REST, ...(head === 'straight' ? {} : headOf(head)), ...(yaw === undefined ? {} : { headYaw: yaw }), ...(pitch === undefined ? {} : { headPitch: pitch }), ...(roll === undefined ? {} : { headRoll: roll }) }
  return { ...withinReach(turned), face, mouth, gesture, hand: by, light, wind }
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

function toldOf(leftOut: readonly { do: string, piece: string, why: string }[], notes: readonly string[]): Record<string, unknown> {
  return { ...(leftOut.length > 0 ? { not_done: leftOut.map(({ why, ...each }) => ({ ...each, why, ...(WHY[why] ? { how: WHY[why] } : {}) })) } : {}), ...(notes.length > 0 ? { notes } : {}) }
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
function plainAdded(piece: Added): Record<string, unknown> {
  const { middle } = shapeOf(piece)
  const { width, height, scale, turn, flip } = piece.asks?.shape ?? shapeOf(piece)
  const size = (side: number) => Math.round(side * scale / 100)
  return {
    x: Math.round(piece.x + middle[0]), y: Math.round(piece.y + middle[1]), ...(width > 0 ? { width: size(width), height: size(height) } : {}), ...(turn ? { turn } : {}), ...(flip ? { flip } : {}),
    worn_on: piece.mount, ...piece.place, motion: piece.motion?.motion ?? 'none',
  }
}

/** A change for an AI to read, in the words of edit_figure. */
function plain({ removed, name, recolor, order, motion, redrawn }: Change): Record<string, unknown> {
  return {
    ...(removed ? { taken_off: true } : {}),
    ...(name === undefined ? {} : { source_name: name }),
    ...(recolor ? { colour: { hue: recolor.hue, saturation: recolor.saturation, lightness: recolor.lightness, ...(recolor.tint ? { tint: recolor.tint.color, tint_strength: recolor.tint.strength } : {}) } } : {}),
    ...(order ? { order } : {}),
    ...(motion === undefined ? {} : { motion: motion === null ? 'none' : { motion: motion.motion, stiffness: motion.stiffness, weight: motion.weight, x: motion.anchor[0], y: motion.anchor[1] } }),
    ...(redrawn ? { drawn_over: Object.entries(redrawn).filter(([, drawn]) => drawn).map(([layer]) => layer) } : {}),
  }
}
