// What an AI does with the figure that is open to be changed (../figureDesk.ts): reads her pieces,
// changes them in the draft the user sees, looks at her as a save would make her, and saves her on
// this computer. Nothing here reaches the site.

import type { Added, Change, Draft, PieceRow, Playback } from '../edits.ts'
import type { FigureDesk, FigureHands, FigureOut } from '../figureDesk.ts'
import type { Clash } from '../figureLog.ts'
import type { Figure, KeptImage, StudioHost, Taken } from '../host.ts'
import type { Held, Pose } from '../looking.ts'
import type { Brought, FigureStep } from './figureSteps.ts'
import type { By } from './filmStore.ts'
import { classOf, mountsFor, pieceRows } from '../edits.ts'
import { touchedBetween } from '../figureLog.ts'
import { AT_REST, canGesture, gesturesOf, handFor, headOf } from '../looking.ts'
import { canvasOf } from '../newPiece.ts'
import { drawShape, shapeOf } from '../shape.ts'
import { takenWithBones } from '../takeOut.ts'
import { bodyOf, skeletonOf } from '../skeleton.ts'
import { Refused } from './commands.ts'
import { drawSheet, regionOf } from './figureSheet.ts'
import { ADDED_CAN, canDo, figureDone } from './figureSteps.ts'
import { NotDone } from './notDone.ts'

/** How long (ms) the user is waited for. */
const HELD = 10_000

interface Asked { head?: 'straight' | Pose, face?: Held['face'], gesture?: Held['gesture'], hand?: Held['hand'] }
interface Look { poses?: readonly Asked[], view?: 'whole' | 'face' | 'piece', piece?: string, saved?: boolean, size?: number }
interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

/** As much of her as tells whether what was changed sits right, when nothing is asked for. */
const USUAL: readonly Asked[] = [{ head: 'straight' }, { head: 'turn-left' }, { head: 'turn-right' }, { head: 'pitch-down' }]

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

  private out(): { hands: FigureHands, out: FigureOut } {
    const hands = this.desk?.hands
    const out = hands?.read()
    if (!hands || !out) throw new NotDone('cannot_do', 'No figure is open to be changed. Open one with open_figure.')
    return { hands, out }
  }

  private async free(by: By, other = false) {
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
  get opened(): { key: string, name: string, version: string, versions: readonly string[] } | null {
    const out = this.desk?.hands?.read()
    return out ? { key: out.figure.key, name: out.name, version: out.version, versions: out.figure.versions } : null
  }

  /** What there is to change of the figure that is open. */
  async told(): Promise<Record<string, unknown>> {
    await this.out().hands.ready()
    const { hands, out } = this.out()
    const { rows, draft, editable, unsaved, figure, playback } = out
    const rev = revOf(hands)
    const { opening, lately } = hands.log
    if (!editable) return { can_be_changed: false, how: 'She was changed elsewhere, on a package that is not here: she can only be looked at.' }
    // The package's own, which is not what a piece painted over is turned from.
    const colours = new Map(await Promise.all(rows.map(async row => [row.target, canDo(row).includes('colour') && !draft.changes[row.target]?.redrawn ? await out.colourOf(row).then(colour => colour ?? 'grey', () => undefined) : undefined] as const)))
    // Those that can be changed are among the pieces already.
    const changeable = new Set(rows.filter(row => canDo(row).length > 0).map(({ target }) => target))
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
          ...(row.arms ? {} : { at: boxOf(playback, row.layers) }),
          ...(row.arms || row.holdsSkin ? {} : { motion: row.mixedParts ? 'several' : row.motion?.motion ?? 'none' }),
          ...(row.mixedParts ? { how: 'Its parts hang from different places: motion can only be none, or reset.' } : {}),
          ...(change ? { changed: plain(change) } : {}),
        }
      }).concat((draft.added ?? []).map(piece => ({ id: piece.target, source_name: piece.label, kind: classOf(piece.target), added: plainAdded(piece), can: [...ADDED_CAN] }) as never)),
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
    const there = new Set([...out.rows, ...out.draft.added ?? []].map(({ target }) => target))
    refuseClash(out, hands.log.since(read, by, steps.flatMap(({ do: what, piece }) => (what === 'add' || piece === undefined || there.has(piece) ? [] : [piece]))))
    const done = (draft: Draft) => figureDone(draft, out.rows, out.references, steps, { playback: out.playback, brought, nameless: out.nameless })
    const after = done(out.draft)
    const touched = touchedBetween(out.draft, after)
    refuseClash(out, hands.log.since(read, by, touched))
    if (!dry_run && touched.length > 0) hands.change(by, label.trim() || 'change', done)
    const whole = steps.flatMap(({ piece }, at) => { const what = brought.get(at); return what && 'taken' in what && (what.taken as Taken & { whole?: boolean }).whole ? [piece!] : [] })
    const names = new Map(out.rows.map(row => [row.target, out.called(row)]))
    const added = (draft: Draft, id: string) => draft.added?.find(({ target }) => target === id)
    return {
      data: {
        rev: revOf(hands),
        ...(dry_run ? { dry_run: true } : {}),
        ...(whole.length > 0 ? { notes: [`Of the pieces ${whole.join(', ')} the bones could not be brought: each swings as a whole.`] } : {}),
        changed: touched.map(id => {
          const piece = added(after, id)
          if (piece) return { id, source_name: piece.label, added: plainAdded(piece) }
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
      if (what !== 'add') continue
      if (path !== undefined ? key !== undefined || target !== undefined : key === undefined || target === undefined) throw new Refused(at, 'give path, a picture; or figure and piece, what is taken from which')
      refuseCut(by)
      if (path !== undefined) {
        if (/^[\\/]{2}/.test(path)) throw new Refused(at, 'only files on this computer')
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

  private async picture({ poses = USUAL, view = 'whole', piece, saved = false, size = 1200 }: Look): Promise<Done> {
    await this.out().hands.ready()
    const { hands, out } = this.out()
    const layers = view === 'piece' ? out.rows.find(({ target }) => target === piece)?.layers : undefined
    const own = view === 'piece' ? out.draft.added?.find(({ target }) => target === piece) : undefined
    if (view === 'piece' && !layers && !own) throw new NotDone(piece === undefined ? 'bad_value' : 'not_found', piece === undefined ? 'piece is needed for the view piece.' : `There is no piece ${piece}. get_figure lists them.`)
    const gestures = gesturesOf(out.playback)
    const helds = poses.map(({ head = 'straight', face = 'rest', gesture = 'rest', hand }): Held => {
      const by = hand ?? handFor(gestures, gesture, 'both')
      if (by === null || !canGesture(gestures, gesture, by)) throw new NotDone('cannot_do', `The gesture ${gesture} was not drawn for ${hand === undefined || hand === 'both' ? 'both hands' : `the hand ${hand}`}. Drawn: L ${gestures.L.join(', ') || 'none'}; R ${gestures.R.join(', ') || 'none'}.`)
      return { ...AT_REST, ...(head === 'straight' ? {} : headOf(head)), face, gesture, hand: by }
    })
    const names = poses.map(({ head = 'straight', face, gesture }) => [head, face, gesture].filter(name => name && name !== 'rest').join(', '))
    const rev = revOf(hands)
    const { id, leftOut, notes } = saved ? { id: out.version, leftOut: [], notes: [] } : await hands.made()
    const region = regionOf(out.playback, view, own ?? layers)
    const image = await drawSheet(this.host, id, helds, names, { region, size })
    return { data: { rev, showing: saved || !out.unsaved ? 'as she is saved' : 'with what is unsaved', pictures: names, shows: Object.fromEntries(Object.entries(region).map(([name, value]) => [name, Math.round(value)])), ...toldOf(leftOut, notes) }, image }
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

  async undo(by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    const own = hands.log.own(by)
    if (!own) throw new NotDone('cannot_do', 'There is no change of yours to her left to undo.')
    refuseClash(out, own.clash)
    hands.back(by, own.label, own.without)
    own.taken()
    return { data: { rev: revOf(hands), undone: own.label } }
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
    ...(motion === undefined ? {} : { motion: motion === null ? 'none' : { motion: motion.motion, stiffness: motion.stiffness, weight: motion.weight } }),
    ...(redrawn ? { drawn_over_by_the_user: true } : {}),
  }
}
