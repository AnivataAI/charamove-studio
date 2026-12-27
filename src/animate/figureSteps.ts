// What an AI may change of a figure's pieces, as data: the same changes the piece's editor makes
// (../PieceEditor.tsx) and that of one added (../AddedEditor.tsx), within the same bounds, a batch of
// them done whole or not at all.

import type { Added, AddedClass, Assigned, Change, Draft, Motion, MotionKind, PieceRow, Playback, Recolor } from '../edits.ts'
import type { KeptImage, Taken } from '../host.ts'
import type { Arrived } from '../newPiece.ts'
import type { Area, Cut } from '../splitting.ts'
import type { Arms } from '../worn.ts'
import type { Anew, Over } from './figurePaint.ts'
import type { Frame } from './paintCode.ts'
import { areaIds, ADDED_CLASSES, addedRow, carried, classOf, defaultMount, joinable, motionFor, mountsFor, mountTarget, newPieceId, NO_SHIFT, splitKinds, splitOff, withChange, withLayer, withSplit } from '../edits.ts'
import { isStill } from '../boundSteps.ts'
import { canvasOf, pieceFromFigure, pieceFromPicture, pieceOfKind, withPiece } from '../newPiece.ts'
import { matrixOf, repainted, SCALE, shapeOf } from '../shape.ts'
import { lookOf, putAt, seenOn, STEADY } from '../worn.ts'
import { armPut, bonesPut, boundReset, holdPut, jointPut, strandsPut, turnPut } from './boneSteps.ts'
import { Refused } from './commands.ts'

export interface FigureStep {
  do: 'colour' | 'take_off' | 'put_on' | 'rename' | 'order' | 'motion' | 'reset' | 'add' | 'place' | 'drop' | 'split' | 'redraw' | 'bones' | 'strands' | 'joint' | 'arm' | 'hold' | 'turn'
  piece?: string
  /** What the steps after it call the piece it makes. */
  as?: string
  hue?: number
  saturation?: number
  lightness?: number
  tint?: string
  tint_strength?: number
  name?: string
  above?: string
  below?: string
  motion?: MotionKind | 'none'
  stiffness?: number
  weight?: number
  what?: 'colour' | 'name' | 'order' | 'motion' | 'picture' | 'split' | 'unmatched' | 'bones' | 'strands' | 'joints' | 'arms' | 'hold' | 'turns' | 'all'
  path?: string
  /** What draws the picture (../scenes/paint.ts). */
  code?: string
  figure?: string
  kind?: AddedClass
  worn_on?: string
  x?: number
  y?: number
  width?: number
  height?: number
  turn?: number
  flip?: boolean
  layer?: string
  area?: Area
  from?: string
  /** Which of several areas split into a piece. */
  index?: number
  chains?: [number, number][][]
  strands?: { x: number, root: number, tip: number }[]
  joint?: string
  gesture?: string
  side?: 'L' | 'R'
  out?: number
  up?: number
  forward?: number
  elbow?: number
  part?: string
  way?: string
  wide?: number
  high?: number
}

/**
 * What a step brings, taken in already: a picture (with `frame`, drawn by code) or a piece of the figure `from` to add,
 * what a `split` cuts out of which layer, layers drawn over, another picture for a piece that was added (null: the one
 * it has), or her arms with the hand up that a piece is put on.
 */
export type Brought = { image: KeptImage, frame?: Frame } | { taken: Taken, from: Playback, name: string } | { cut: Cut, /** The other layers drawn there. */ under?: readonly string[] } | { over: readonly Over[] } | { anew: Anew | null } | { arms: Arms }

/** What pieces are added to: the package she is changed on, what each step `add` brings (by its place among the steps), and what one with no name is called. */
export interface Adding {
  playback: Playback
  brought: ReadonlyMap<number, Brought>
  nameless: string
}

/** The steps that take fields, and which. */
const TAKES: Record<FigureStep['do'], readonly (keyof FigureStep)[]> = {
  colour: ['hue', 'saturation', 'lightness', 'tint', 'tint_strength'],
  take_off: [],
  put_on: [],
  rename: ['name'],
  order: ['above', 'below'],
  motion: ['motion', 'stiffness', 'weight', 'x', 'y'],
  reset: ['what', 'index', 'layer', 'joint', 'gesture', 'side', 'part', 'way'],
  add: ['path', 'code', 'figure', 'as', 'name', 'kind', 'worn_on', 'x', 'y', 'width', 'height', 'turn', 'flip', 'above', 'below', 'motion', 'stiffness', 'weight'],
  place: ['x', 'y', 'width', 'turn', 'flip', 'worn_on', 'kind', 'gesture'],
  drop: [],
  split: ['area', 'from', 'as', 'name', 'kind', 'worn_on'],
  redraw: ['layer', 'path', 'code', 'width', 'height'],
  bones: ['layer', 'chains'],
  strands: ['layer', 'strands'],
  joint: ['joint', 'x', 'y'],
  arm: ['gesture', 'side', 'joint', 'x', 'y'],
  hold: ['gesture', 'side', 'out', 'up', 'forward', 'elbow'],
  turn: ['part', 'way', 'x', 'y', 'wide', 'high'],
}
/** What may be done to a piece that was added. */
export const ADDED_CAN = ['colour', 'place', 'rename', 'order', 'motion', 'bones', 'redraw', 'reset', 'drop'] as const

/** Bones say themselves where they hang from. */
const BY_BONES = (piece: string) => `${piece} swings by its bones: where it hangs from is their first joint (bones), not x and y`

/** What may be done to a piece. */
export function canDo(row: PieceRow): FigureStep['do'][] {
  if (row.holdsSkin) return ['redraw', 'reset']
  return ['colour', 'take_off', 'put_on', ...(row.label === undefined ? [] : ['rename' as const]), 'order', 'motion', 'bones', 'redraw', 'reset', ...(row.split ? ['drop' as const] : [])]
}

/** `draft` with `steps` done to it; throws Refused at the first that cannot be. `references`: what a piece may be put in front of or behind. */
export function figureDone(draft: Draft, rows: readonly PieceRow[], references: readonly string[], steps: readonly FigureStep[], adding: Adding): Draft {
  return stepsDone(draft, rows, references, steps, adding).draft
}

/** The same, and `names`: which piece each name is that a step gave the one it made (`as`). */
export function stepsDone(draft: Draft, rows: readonly PieceRow[], references: readonly string[], steps: readonly FigureStep[], adding: Adding): { draft: Draft, names: ReadonlyMap<string, string> } {
  let next = draft
  const names = new Map<string, string>()
  // Bones go with their piece step by step: a name one step frees, the next may give to another.
  const others = references.filter(target => !rows.find(row => row.target === target)?.split)
  for (const [at, step] of steps.entries()) {
    const there = [...others, ...splitOff(next).map(({ target }) => target)]
    const now = withSplit(rows, next.assigned)
    if (step.as !== undefined) refuseName(step, [...now, ...next.added ?? []].map(({ target }) => target).concat(there), names, at)
    const after = carried(next, stepDone(next, now, there, meant(step, names), at, adding, draft.assigned))
    // Of another kind, or worn on another side, it has another id.
    for (const [name, id] of names) {
      const place = next.added?.findIndex(({ target }) => target === id) ?? -1
      if (place >= 0 && after.added?.length === next.added!.length) names.set(name, after.added[place].target)
      // Dropped, or put back where it was split off: the name is free, and the id another's when it is given again.
      else if (![...after.added ?? [], ...after.assigned ?? []].some(({ target }) => target === id)) names.delete(name)
    }
    if (step.as !== undefined) names.set(step.as, step.do === 'add' ? after.added!.at(-1)!.target : after.assigned!.at(-1)!.target)
    next = after
  }
  return { draft: next, names }
}

/** `step` with the pieces it names by what an earlier step calls them named by their ids. */
export function meant(step: FigureStep, names: ReadonlyMap<string, string>): FigureStep {
  if (names.size === 0) return step
  const own = { ...step }
  // With a figure, piece is one of that one's.
  for (const field of ['piece', 'above', 'below', 'layer'] as const) if (step[field] !== undefined && !(field === 'piece' && step.figure !== undefined)) own[field] = names.get(step[field]) ?? step[field]
  return own
}

function refuseName({ as, do: what, piece }: FigureStep, taken: readonly string[], names: ReadonlyMap<string, string>, at: number) {
  if (what === 'split' && piece !== undefined) throw new Refused(at, `as names a new piece, and this goes into ${piece}, which has an id`)
  if (!as!.trim()) throw new Refused(at, 'as is empty')
  if (names.has(as!) || taken.includes(as!)) throw new Refused(at, `as: ${as} is the name of another piece already`)
}

function stepDone(next: Draft, rows: readonly PieceRow[], references: readonly string[], step: FigureStep, at: number, adding: Adding, were: readonly Assigned[] = []): Draft {
  refuseOther(step, at)
  const added = next.added ?? []
  // They are put on her before anything is split off: they cannot be stacked by what is.
  const byBase = references.filter(target => !rows.find(row => row.target === target)?.split)
  if (step.do === 'add') {
    const [came, piece] = made(added, byBase, step, at, adding)
    const first = withPiece(next, came)
    // Its bones go with it to where the step puts it.
    return carried(first, { ...first, added: [...added, piece] })
  }
  const { playback } = adding
  switch (step.do) {
    case 'joint': return jointPut(next, bare(step, at), at, playback)
    case 'arm': return armPut(next, bare(step, at), at, playback)
    case 'hold': return holdPut(next, bare(step, at), at, playback)
    case 'turn': return turnPut(next, bare(step, at), at, playback)
    case 'strands': return strandsPut(next, bare(step, at), at, playback)
    case 'split': return split(next, rows, step, at, adding)
    case 'reset': {
      const back = boundReset(next, rows, step, at, playback)
      if (back) return back
      break
    }
  }
  if (step.piece === undefined) throw new Refused(at, `piece is needed to ${step.do}`)
  if (next.changes[step.piece]?.removed && step.do === 'bones') throw new Refused(at, `${step.piece} is taken off: put_on first`)
  if (step.do === 'bones') return bonesPut(next, rows, step, at, playback)
  const own = added.find(({ target }) => target === step.piece)
  if (own) {
    const others = added.filter(piece => piece !== own)
    if (step.do === 'drop') return { ...next, added: others.length > 0 ? others : undefined }
    if (step.do === 'motion' && (step.x !== undefined || step.y !== undefined) && next.chains?.[own.target]) throw new Refused(at, BY_BONES(own.target))
    const came = adding.brought.get(at)
    if (step.do === 'redraw') {
      if (!came || !('anew' in came)) throw new Refused(at, GIVE)
      if (!came.anew) return next
      const { piece, goes } = repainted(own, came.anew)
      const bones = next.chains?.[own.target]
      return { ...next, added: added.map(each => (each === own ? piece : each)), ...(bones ? { chains: { ...next.chains, [own.target]: bones.map(joints => joints.map(goes)) } } : {}) }
    }
    const changed = addedBy(own, others, byBase, step, at, adding.playback, came && 'arms' in came ? came.arms : null)
    return { ...next, added: added.map(piece => (piece === own ? changed : piece)) }
  }
  const row = rows.find(({ target }) => target === step.piece)
  if (!row) throw new Refused(at, `there is no piece ${step.piece}`)
  if (!canDo(row).includes(step.do)) throw new Refused(at, row.holdsSkin ? `${step.piece} cannot do ${step.do}: it is her hair, or skin is drawn in one with it. It can be drawn over (redraw), and what is not skin split off (split, without piece), then changed like any other` : `${step.piece} cannot do ${step.do}; ${canDo(row).join(', ')} can be done${step.do === 'place' || step.do === 'drop' ? '. Only a piece that was added can be moved; one that was added or split off, dropped' : ''}`)
  if (step.do === 'reset' && step.what === 'split') {
    if (step.index === undefined) return withoutSplit(next, step.piece)
    // By the areas there were before the call: that is how they were read.
    const areas = were.filter(({ target }) => target === step.piece)
    const area = areas[step.index]
    if (!area) throw new Refused(at, areas.length === 0 ? `nothing was split into ${step.piece}` : `index must be 0 to ${areas.length - 1}`)
    // The layer it was cut out of may have got another name since.
    const id = areaIds(were).get(area)
    const now = [...areaIds(next.assigned)].find(([, each]) => each === id)?.[0]
    if (!now) throw new Refused(at, `area ${step.index} went back already`)
    return withoutSplit(next, step.piece, now)
  }
  if (step.do === 'drop') return withoutSplit(next, step.piece)
  if (step.index !== undefined) throw new Refused(at, 'index goes with what split')
  const now = next.changes[step.piece]
  if (now?.removed && !['put_on', 'take_off', 'reset'].includes(step.do)) throw new Refused(at, `${step.piece} is taken off: put_on first`)
  if (step.do === 'redraw' || (step.do === 'reset' && step.what === 'picture')) {
    const { layer } = step
    if (layer !== undefined && !row.layers.includes(layer)) throw new Refused(at, `layer must be one of ${row.layers.join(', ')}`)
    const came = adding.brought.get(at)
    if (step.do === 'redraw') {
      if (!came || !('over' in came)) throw new Refused(at, GIVE)
      return withChange(next, step.piece, came.over.reduce<Change | undefined>((change, { layer, drawn }) => withLayer(change, layer, drawn && { ...drawn }), now))
    }
    return withChange(next, step.piece, (layer === undefined ? row.layers : [layer]).reduce<Change | undefined>((change, each) => withLayer(change, each, undefined), now))
  }
  if (step.do === 'motion' && (step.x !== undefined || step.y !== undefined) && (row.swinging ?? row.layers).every(layer => next.chains?.[layer] || row.boned?.includes(layer))) throw new Refused(at, BY_BONES(step.piece))
  return withChange(next, step.piece, tidied(changedBy(now, row, references, step, at, playback)))
}

const GIVE = 'give code, which draws the picture, or path, the file it was drawn in'

/** `step`, which is of her and no piece. */
function bare(step: FigureStep, at: number): FigureStep {
  if (step.piece !== undefined) throw new Refused(at, `${step.do} takes no piece`)
  return step
}

/** The layer of `row` a step is of: the only one, or as it says. */
export function layerOf(row: PieceRow, { layer }: FigureStep, at: number): string {
  if (layer === undefined && row.layers.length > 1) throw new Refused(at, `${row.target} has several layers: say which of ${row.layers.join(', ')}`)
  if (layer !== undefined && !row.layers.includes(layer)) throw new Refused(at, `layer must be one of ${row.layers.join(', ')}`)
  return layer ?? row.layers[0]
}

/** Moves what was marked out of a layer into a piece of its own, or into `step.piece`, which she has. */
function split(next: Draft, rows: readonly PieceRow[], step: FigureStep, at: number, { playback, brought, nameless }: Adding): Draft {
  const came = brought.get(at)
  if (!came || !('cut' in came)) throw new Refused(at, 'give area, what is to be split off')
  const { from, mask, x, y } = came.cut
  const assigned = next.assigned ?? []
  if (step.piece !== undefined) {
    if (step.name !== undefined || step.kind !== undefined || step.worn_on !== undefined) throw new Refused(at, 'what goes into a piece she has takes no name, kind or worn_on')
    const row = rows.find(({ target }) => target === step.piece)
    if (!row || !joinable(row)) throw new Refused(at, `it can go into ${rows.filter(joinable).map(({ target }) => target).join(', ') || 'no piece of hers'}, or, without piece, become one`)
    if (next.changes[step.piece]?.removed) throw new Refused(at, `${step.piece} is taken off: put_on first`)
    return { ...next, assigned: [...assigned, { target: step.piece, from, mask, x, y }] }
  }
  const kinds = splitKinds(playback)
  const kind = step.kind ?? (kinds.includes('objects') ? 'objects' : kinds[0])
  if (!kinds.includes(kind)) throw new Refused(at, `on her what is split off cannot be ${kind}: it would be changed with the rest of her ${kind}. ${kinds.join(', ')} can be, worn on the same`)
  const mounts = mountsFor(kind, playback)
  const worn = step.worn_on ?? defaultMount(kind, playback)
  if (worn === undefined || !mounts.includes(worn)) throw new Refused(at, `a piece of ${kind} cannot be worn on ${worn ?? 'anything of hers'}; ${mounts.join(', ') || 'nothing of hers'} can be`)
  return { ...next, assigned: [...assigned, { target: newPieceId(kind, worn, playback, [...next.added ?? [], ...assigned], 'split'), label: step.name === undefined ? nameless : named(step, at), from, mask, x, y, mount: worn }] }
}

/** `draft` with what was split into `target` back where it came from; `area`: that one alone. */
function withoutSplit(draft: Draft, target: string, area?: Assigned): Draft {
  const left = (draft.assigned ?? []).filter(each => (area ? each !== area : each.target !== target))
  return { ...draft, assigned: left.length > 0 ? left : undefined }
}

function refuseOther(step: FigureStep, at: number) {
  const other = (Object.keys(step) as (keyof FigureStep)[]).find(name => name !== 'do' && name !== 'piece' && step[name] !== undefined && !TAKES[step.do].includes(name))
  if (other) throw new Refused(at, `${step.do} does not take ${other}${TAKES[step.do].length > 0 ? `; it takes ${TAKES[step.do].join(', ')}` : ''}`)
  if (step.kind !== undefined && !ADDED_CLASSES.includes(step.kind)) throw new Refused(at, `kind must be one of ${ADDED_CLASSES.join(', ')}`)
}

/** The piece a step `add` puts on her, as it came and as the step has it. */
function made(added: readonly Added[], references: readonly string[], step: FigureStep, at: number, { playback, brought, nameless }: Adding): [Arrived, Added] {
  const what = brought.get(at)
  if (!what || !('image' in what || 'taken' in what)) throw new Refused(at, 'give code or path, a picture; or figure and piece, what is taken from which')
  const came = 'image' in what ? arrived(pieceFromPicture(playback, added, what.image, nameless, step.kind)) : pieceFromFigure(playback, added, what.from, what.taken, what.name)
  if (!came) throw new Refused(at, `she has nothing a piece of ${step.kind ?? 'that kind'} is worn on`)
  const { piece } = came
  const frame = 'image' in what ? what.frame : undefined
  if (frame) return [came, dressed(placed(piece, added, { ...step, width: undefined, ...middleOf(step, piece, frame, playback) }, at, playback), step, references, at, playback)]
  // A picture as large as it came may be larger than she is.
  const most = Math.round(canvasOf(playback).width / 3)
  const width = step.width ?? ('image' in what && piece.width > most ? most : undefined)
  return [came, dressed(placed(piece, added, { ...step, width }, at, playback), step, references, at, playback)]
}

/** `piece`, just put on her, named, stacked and moving as the step that adds it says. */
function dressed(piece: Added, step: FigureStep, references: readonly string[], at: number, playback: Playback): Added {
  let next = piece
  if (step.name !== undefined) next = { ...next, label: named(step, at) }
  if (step.above !== undefined || step.below !== undefined) next = { ...next, place: placeOf(next, references, step, at, playback) }
  return step.motion !== undefined || step.stiffness !== undefined || step.weight !== undefined ? swung(next, { ...step, x: undefined, y: undefined }, at, playback) : next
}

/** Where a picture is drawn by code when the step does not say: where one from a file is put. */
export const usualMiddle = (playback: Playback) => { const { width, height } = canvasOf(playback); return { x: width / 2, y: height / 3 } }

/** Where the middle of `piece` is, which was drawn by code on a canvas whose middle the step puts on her: it is cut to what was drawn. */
function middleOf({ turn = 0, flip = false, ...step }: FigureStep, piece: Added, frame: Frame, playback: Playback): { x: number, y: number } {
  const [a, b, c, d] = matrixOf({ scale: 100, turn, flip })
  const [dx, dy] = [frame.left + (piece.width - frame.width) / 2, frame.top + (piece.height - frame.height) / 2]
  const { x, y } = { ...usualMiddle(playback), ...(step.x === undefined ? {} : { x: step.x }), ...(step.y === undefined ? {} : { y: step.y }) }
  return { x: x + a * dx + c * dy, y: y + b * dx + d * dy }
}

const arrived = (piece: Added | null): Arrived | null => piece && { piece }

/** `piece`, which was added, with a step done to it. */
function addedBy(piece: Added, others: readonly Added[], references: readonly string[], step: FigureStep, at: number, playback: Playback, arms: Arms | null): Added {
  switch (step.do) {
    case 'rename': return { ...piece, label: named(step, at) }
    case 'order': return { ...piece, place: placeOf(piece, references, step, at, playback) }
    case 'motion': return swung(piece, step, at, playback)
    case 'colour': return { ...piece, recolor: colour(piece.recolor ?? NO_SHIFT, step, at) }
    case 'reset': {
      if (step.what !== undefined && step.what !== 'colour') throw new Refused(at, `of ${piece.target}, which was added, colour and bones can be reset`)
      return { ...piece, recolor: undefined }
    }
    case 'place': {
      if (TAKES.place.every(name => name === 'gesture' || step[name] === undefined)) throw new Refused(at, `place needs one of ${TAKES.place.filter(name => name !== 'gesture').join(', ')}`)
      return placed(piece, others, step, at, playback, arms)
    }
    default: throw new Refused(at, `${piece.target} was added: ${ADDED_CAN.join(', ')} can be done${step.do === 'take_off' ? '; drop takes it away' : ''}`)
  }
}

function named({ name }: FigureStep, at: number): string {
  const said = name?.trim()
  if (!said) throw new Refused(at, 'name is needed to rename')
  return said
}

function swung(piece: Added, step: FigureStep, at: number, playback: Playback): Added {
  const next = motion({ motion: piece.motion ?? undefined }, { ...addedRow(piece), motion: undefined }, step, at, playback) ?? null
  return { ...piece, motion: next && hung(next, step), boneless: isStill({ motion: next }) || undefined }
}

/** Where `step` stacks `piece`: by a piece, or what it may be worn on. */
function placeOf(piece: Added, references: readonly string[], step: FigureStep, at: number, playback: Playback): Added['place'] {
  const by = step.above ?? step.below
  if (by === undefined || (step.above !== undefined && step.below !== undefined)) throw new Refused(at, 'give above or below, one of them')
  if (!references.includes(by) && !mountsFor(classOf(piece.target), playback).some(mount => mountTarget(mount, playback) === by)) throw new Refused(at, `a piece cannot be put by ${by}; order_by and the pieces of hers that can be changed are what there is`)
  return step.above !== undefined ? { above: by } : { below: by }
}

/** `piece` where, as large, turned and worn as `step` says: x and y are where its middle is; with `arms`, where it is seen on the hand they have up. */
function placed(piece: Added, others: readonly Added[], step: FigureStep, at: number, playback: Playback, arms: Arms | null = null): Added {
  let next = piece
  if (step.kind !== undefined || step.worn_on !== undefined) {
    const kind = step.kind ?? classOf(piece.target)
    const mounts = mountsFor(kind, playback)
    if (step.worn_on !== undefined && !mounts.includes(step.worn_on)) throw new Refused(at, `a piece of ${kind} cannot be worn on ${step.worn_on}; ${mounts.join(', ') || 'nothing of hers'} can be`)
    if (kind !== classOf(piece.target) || (step.worn_on !== undefined && step.worn_on !== piece.mount)) {
      const other = pieceOfKind(piece, kind, step.worn_on ?? piece.mount, playback, others)
      if (!other) throw new Refused(at, `she has nothing a piece of ${kind} is worn on`)
      // By what it was worn on, unless it was put elsewhere: now by what it is.
      const was = mountTarget(piece.mount, playback) ?? piece.mount
      next = 'above' in piece.place && piece.place.above === was ? { ...other, place: { above: mountTarget(other.mount, playback) ?? other.mount } } : other
    }
  }
  if ([step.x, step.y, step.width, step.turn, step.flip].every(value => value === undefined)) return next
  if (arms && !seenOn(arms, next)) throw new Refused(at, `gesture: ${piece.target} is worn on ${next.mount}, which that gesture does not raise, or raises drawn flat. Leave gesture out, or have it worn on that hand`)
  if (next.width === 0) throw new Refused(at, `the picture of ${piece.target} cannot be read: it cannot be moved or sized`)
  const drawn = shapeOf(next)
  const shape = { ...(next.asks?.shape ?? drawn) }
  if (step.width !== undefined) {
    shape.scale = Math.round(step.width / shape.width * 100)
    const [least, most] = [SCALE.min, SCALE.max].map(scale => Math.round(shape.width * scale / 100))
    if (shape.scale < SCALE.min || shape.scale > SCALE.max) throw new Refused(at, `width must be ${least} to ${most}: its picture is ${shape.width} wide${step.do === 'place' && shape.scale < SCALE.min ? '. One added from a path can be smaller: drop it, and add it again with that width' : ''}`)
  }
  if (step.flip !== undefined) shape.flip = step.flip
  const { width, height } = canvasOf(playback)
  const seen = arms && lookOf(arms, next)
  for (const [name, value, whole] of [['x', step.x, width], ['y', step.y, height]] as const) {
    // What a hand that hangs out of the picture wears is out of it too.
    if (value !== undefined && !(value >= -whole / 2 && value <= whole * 1.5)) throw new Refused(at, `${name} is out of range: her canvas is ${width} by ${height}`)
  }
  if (seen) return putAt(arms, { ...next, asks: { shape } }, { at: [step.x ?? seen.at[0], step.y ?? seen.at[1]], turn: step.turn ?? seen.turn, up: true }, undefined, step.turn === undefined ? STEADY : 0)
  return putAt(null, { ...next, asks: { shape } }, { at: [step.x ?? next.x + drawn.middle[0], step.y ?? next.y + drawn.middle[1]], turn: step.turn ?? shape.turn, up: false })
}

/** Without the fields that are absent: a change with none of its own is none. */
function tidied(change: Change): Change | undefined {
  const kept = Object.entries(change).filter(([, value]) => value !== undefined && value !== false)
  return kept.length > 0 ? Object.fromEntries(kept) : undefined
}

function changedBy(now: Change | undefined, row: PieceRow, references: readonly string[], step: FigureStep, at: number, playback: Playback): Change {
  switch (step.do) {
    case 'take_off': return { ...now, removed: true }
    case 'put_on': return { ...now, removed: undefined }
    case 'rename': {
      const name = step.name?.trim()
      if (!name) throw new Refused(at, 'name is needed to rename')
      return { ...now, name: name === (row.ownLabel ?? row.label) ? undefined : name }
    }
    case 'colour': return { ...now, recolor: colour(now?.recolor ?? NO_SHIFT, step, at) }
    case 'order': {
      const by = step.above ?? step.below
      if (by === undefined || (step.above !== undefined && step.below !== undefined)) throw new Refused(at, 'give above or below, one of them')
      if (by === step.piece || !references.includes(by)) throw new Refused(at, `${step.piece} cannot be put by ${by}; order_by and the other pieces that can be changed are what there is`)
      return { ...now, order: step.above !== undefined ? { above: by } : { below: by } }
    }
    case 'motion': return { ...now, motion: motion(now, row, step, at, playback) }
    case 'reset': {
      const what = step.what ?? 'all'
      // As the button in its panel does: what was drawn over is put back by itself.
      if (what === 'all') return { redrawn: now?.redrawn }
      return { ...now, ...(what === 'colour' ? { recolor: undefined } : what === 'name' ? { name: undefined } : what === 'order' ? { order: undefined } : { motion: undefined }) }
    }
    default: throw new Refused(at, `${step.do} is not for a piece of hers`)
  }
}

function colour(now: Recolor, { hue, saturation, lightness, tint, tint_strength: strength }: FigureStep, at: number): Recolor | undefined {
  if ([hue, saturation, lightness, tint, strength].every(value => value === undefined)) throw new Refused(at, 'colour needs hue, saturation, lightness or tint')
  if (tint !== undefined && tint !== 'none' && !/^#[0-9a-f]{6}$/i.test(tint)) throw new Refused(at, 'tint must be #rrggbb or none')
  const color = tint === 'none' ? undefined : tint?.toLowerCase() ?? now.tint?.color
  if (strength !== undefined && color === undefined) throw new Refused(at, 'tint_strength needs a tint')
  const next = { hue: hue ?? now.hue, saturation: saturation ?? now.saturation, lightness: lightness ?? now.lightness, ...(color ? { tint: { color, strength: strength ?? now.tint?.strength ?? 100 } } : {}) }
  return next.hue === 0 && next.saturation === 0 && next.lightness === 0 && !next.tint ? undefined : next
}

/** `motion` hanging from where `step` says. */
const hung = (motion: Motion, { x, y }: FigureStep): Motion => (x === undefined && y === undefined ? motion : { ...motion, anchor: [x ?? motion.anchor[0], y ?? motion.anchor[1]] })

function motion(now: Change | undefined, row: PieceRow, step: FigureStep, at: number, playback: Playback): Change['motion'] {
  const { motion: kind, stiffness, weight, x, y } = step
  const { width, height } = canvasOf(playback)
  for (const [name, value, whole] of [['x', x, width], ['y', y, height]] as const) if (value !== undefined && !(value >= -whole / 2 && value <= whole * 1.5)) throw new Refused(at, `${name} is out of range: her canvas is ${width} by ${height}`)
  const has = now?.motion !== undefined ? now.motion : row.motion ?? null
  const wanted = kind ?? has?.motion
  if (wanted === undefined) throw new Refused(at, 'motion is needed: she has none of her own there')
  if (wanted === 'none') {
    if ([stiffness, weight, x, y].some(value => value !== undefined)) throw new Refused(at, 'motion none has no stiffness, weight or place it hangs from')
    // As the package has it: no change.
    return row.motion || row.mixedParts ? null : undefined
  }
  if (row.mixedParts) throw new Refused(at, `${row.target} has several moving parts that hang from different places: only none can be asked for, or reset`)
  // As the package has it, or as it is now of that kind, else as is usual for the kind.
  const from = motionFor(row, wanted, row.motion?.motion === wanted && has?.motion !== wanted ? row.motion : has ?? undefined)
  const next = hung({ ...from, stiffness: stiffness ?? from.stiffness, weight: weight ?? from.weight }, step)
  return row.motion && JSON.stringify(next) === JSON.stringify({ ...next, ...row.motion }) ? undefined : next
}
