// What an AI may change of a figure's pieces, as data: the same changes the piece's editor makes
// (../PieceEditor.tsx) and that of one added (../AddedEditor.tsx), within the same bounds, a batch of
// them done whole or not at all.

import type { Added, AddedClass, Change, Draft, MotionKind, PieceRow, Playback, Recolor } from '../edits.ts'
import type { KeptImage, Taken } from '../host.ts'
import type { Arrived } from '../newPiece.ts'
import { ADDED_CLASSES, addedRow, carried, classOf, motionFor, mountsFor, mountTarget, NO_SHIFT, withChange } from '../edits.ts'
import { isStill } from '../boundSteps.ts'
import { canvasOf, pieceFromFigure, pieceFromPicture, pieceOfKind, withPiece } from '../newPiece.ts'
import { SCALE, shapeOf } from '../shape.ts'
import { putAt } from '../worn.ts'
import { Refused } from './commands.ts'

export interface FigureStep {
  do: 'colour' | 'take_off' | 'put_on' | 'rename' | 'order' | 'motion' | 'reset' | 'add' | 'place' | 'drop'
  piece?: string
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
  what?: 'colour' | 'name' | 'order' | 'motion' | 'all'
  path?: string
  figure?: string
  kind?: AddedClass
  worn_on?: string
  x?: number
  y?: number
  width?: number
  turn?: number
  flip?: boolean
}

/** What a step `add` puts on her, taken in already: a picture, or a piece of the figure `from`. */
export type Brought = { image: KeptImage } | { taken: Taken, from: Playback, name: string }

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
  motion: ['motion', 'stiffness', 'weight'],
  reset: ['what'],
  add: ['path', 'figure', 'name', 'kind', 'worn_on', 'x', 'y', 'width', 'turn', 'flip', 'above', 'below', 'motion', 'stiffness', 'weight'],
  place: ['x', 'y', 'width', 'turn', 'flip', 'worn_on', 'kind'],
  drop: [],
}
/** What may be done to a piece that was added. */
export const ADDED_CAN = ['place', 'rename', 'order', 'motion', 'drop'] as const

/** What may be done to a piece. */
export function canDo(row: PieceRow): FigureStep['do'][] {
  if (row.holdsSkin) return []
  return ['colour', 'take_off', 'put_on', ...(row.label === undefined ? [] : ['rename' as const]), 'order', 'motion', 'reset']
}

/** `draft` with `steps` done to it; throws Refused at the first that cannot be. `references`: what a piece may be put in front of or behind. */
export function figureDone(draft: Draft, rows: readonly PieceRow[], references: readonly string[], steps: readonly FigureStep[], adding: Adding): Draft {
  let next = draft
  // Bones go with their piece step by step: a name one step frees, the next may give to another.
  for (const [at, step] of steps.entries()) next = carried(next, stepDone(next, rows, references, step, at, adding))
  return next
}

function stepDone(next: Draft, rows: readonly PieceRow[], references: readonly string[], step: FigureStep, at: number, adding: Adding): Draft {
  refuseOther(step, at)
  const added = next.added ?? []
  if (step.do === 'add') {
    const [came, piece] = made(added, references, step, at, adding)
    const first = withPiece(next, came)
    // Its bones go with it to where the step puts it.
    return carried(first, { ...first, added: [...added, piece] })
  }
  if (step.piece === undefined) throw new Refused(at, `piece is needed to ${step.do}`)
  const own = added.find(({ target }) => target === step.piece)
  if (own) {
    const others = added.filter(piece => piece !== own)
    if (step.do === 'drop') return { ...next, added: others.length > 0 ? others : undefined }
    const changed = addedBy(own, others, references, step, at, adding.playback)
    return { ...next, added: added.map(piece => (piece === own ? changed : piece)) }
  }
  const row = rows.find(({ target }) => target === step.piece)
  if (!row) throw new Refused(at, `there is no piece ${step.piece}`)
  if (!canDo(row).includes(step.do)) throw new Refused(at, row.holdsSkin ? `${step.piece} cannot be changed here: skin or hair is drawn in one with it` : `${step.piece} cannot do ${step.do}; ${canDo(row).join(', ')} can be done${step.do === 'place' || step.do === 'drop' ? '. Only a piece that was added can be moved, or dropped' : ''}`)
  const now = next.changes[step.piece]
  if (now?.removed && !['put_on', 'take_off', 'reset'].includes(step.do)) throw new Refused(at, `${step.piece} is taken off: put_on first`)
  return withChange(next, step.piece, tidied(changedBy(now, row, references, step, at)))
}

function refuseOther(step: FigureStep, at: number) {
  const other = (Object.keys(step) as (keyof FigureStep)[]).find(name => name !== 'do' && name !== 'piece' && step[name] !== undefined && !TAKES[step.do].includes(name))
  if (other) throw new Refused(at, `${step.do} does not take ${other}${TAKES[step.do].length > 0 ? `; it takes ${TAKES[step.do].join(', ')}` : ''}`)
  if (step.kind !== undefined && !ADDED_CLASSES.includes(step.kind)) throw new Refused(at, `kind must be one of ${ADDED_CLASSES.join(', ')}`)
}

/** The piece a step `add` puts on her, as it came and as the step has it. */
function made(added: readonly Added[], references: readonly string[], step: FigureStep, at: number, { playback, brought, nameless }: Adding): [Arrived, Added] {
  const what = brought.get(at)
  if (!what) throw new Refused(at, 'give path, a picture; or figure and piece, what is taken from which')
  const came = 'image' in what ? arrived(pieceFromPicture(playback, added, what.image, nameless, step.kind)) : pieceFromFigure(playback, added, what.from, what.taken, what.name)
  if (!came) throw new Refused(at, `she has nothing a piece of ${step.kind ?? 'that kind'} is worn on`)
  const { piece } = came
  // A picture as large as it came may be larger than she is.
  const most = Math.round(canvasOf(playback).width / 3)
  const width = step.width ?? ('image' in what && piece.width > most ? most : undefined)
  let next = placed(piece, added, { ...step, width }, at, playback)
  if (step.name !== undefined) next = { ...next, label: named(step, at) }
  if (step.above !== undefined || step.below !== undefined) next = { ...next, place: placeOf(next, references, step, at, playback) }
  return [came, step.motion !== undefined || step.stiffness !== undefined || step.weight !== undefined ? swung(next, step, at) : next]
}

const arrived = (piece: Added | null): Arrived | null => piece && { piece }

/** `piece`, which was added, with a step done to it. */
function addedBy(piece: Added, others: readonly Added[], references: readonly string[], step: FigureStep, at: number, playback: Playback): Added {
  switch (step.do) {
    case 'rename': return { ...piece, label: named(step, at) }
    case 'order': return { ...piece, place: placeOf(piece, references, step, at, playback) }
    case 'motion': return swung(piece, step, at)
    case 'place': {
      if (TAKES.place.every(name => step[name] === undefined)) throw new Refused(at, `place needs one of ${TAKES.place.join(', ')}`)
      return placed(piece, others, step, at, playback)
    }
    default: throw new Refused(at, `${piece.target} was added: ${ADDED_CAN.join(', ')} can be done${step.do === 'colour' ? '. Colour its picture before it is added' : step.do === 'take_off' ? '; drop takes it away' : ''}`)
  }
}

function named({ name }: FigureStep, at: number): string {
  const said = name?.trim()
  if (!said) throw new Refused(at, 'name is needed to rename')
  return said
}

function swung(piece: Added, step: FigureStep, at: number): Added {
  const next = motion({ motion: piece.motion ?? undefined }, { ...addedRow(piece), motion: undefined }, step, at) ?? null
  return { ...piece, motion: next, boneless: isStill({ motion: next }) || undefined }
}

/** Where `step` stacks `piece`: by a piece, or what it may be worn on. */
function placeOf(piece: Added, references: readonly string[], step: FigureStep, at: number, playback: Playback): Added['place'] {
  const by = step.above ?? step.below
  if (by === undefined || (step.above !== undefined && step.below !== undefined)) throw new Refused(at, 'give above or below, one of them')
  if (!references.includes(by) && !mountsFor(classOf(piece.target), playback).some(mount => mountTarget(mount, playback) === by)) throw new Refused(at, `a piece cannot be put by ${by}; order_by and the pieces of hers that can be changed are what there is`)
  return step.above !== undefined ? { above: by } : { below: by }
}

/** `piece` where, as large, turned and worn as `step` says: x and y are where its middle is. */
function placed(piece: Added, others: readonly Added[], step: FigureStep, at: number, playback: Playback): Added {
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
  const to = [step.x ?? next.x + drawn.middle[0], step.y ?? next.y + drawn.middle[1]] as const
  for (const [name, value, whole] of [['x', step.x, width], ['y', step.y, height]] as const) {
    // What a hand that hangs out of the picture wears is out of it too.
    if (value !== undefined && !(value >= -whole / 2 && value <= whole * 1.5)) throw new Refused(at, `${name} is out of range: her canvas is ${width} by ${height}`)
  }
  return putAt(null, { ...next, asks: { shape } }, { at: [...to], turn: step.turn ?? shape.turn, up: false })
}

/** Without the fields that are absent: a change with none of its own is none. */
function tidied(change: Change): Change | undefined {
  const kept = Object.entries(change).filter(([, value]) => value !== undefined && value !== false)
  return kept.length > 0 ? Object.fromEntries(kept) : undefined
}

function changedBy(now: Change | undefined, row: PieceRow, references: readonly string[], step: FigureStep, at: number): Change {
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
    case 'motion': return { ...now, motion: motion(now, row, step, at) }
    case 'reset': {
      const what = step.what ?? 'all'
      // Pictures drawn over by hand are no change of an AI's to put back.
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

function motion(now: Change | undefined, row: PieceRow, { motion: kind, stiffness, weight }: FigureStep, at: number): Change['motion'] {
  const has = now?.motion !== undefined ? now.motion : row.motion ?? null
  const wanted = kind ?? has?.motion
  if (wanted === undefined) throw new Refused(at, 'motion is needed: she has none of her own there')
  if (wanted === 'none') {
    if (stiffness !== undefined || weight !== undefined) throw new Refused(at, 'motion none has no stiffness or weight')
    // As the package has it: no change.
    return row.motion || row.mixedParts ? null : undefined
  }
  if (row.mixedParts) throw new Refused(at, `${row.target} has several moving parts that hang from different places: only none can be asked for, or reset`)
  // As the package has it, or as it is now of that kind, else as is usual for the kind.
  const from = motionFor(row, wanted, row.motion?.motion === wanted && has?.motion !== wanted ? row.motion : has ?? undefined)
  const next = { ...from, stiffness: stiffness ?? from.stiffness, weight: weight ?? from.weight }
  return row.motion && JSON.stringify(next) === JSON.stringify({ ...next, ...row.motion }) ? undefined : next
}
