// What an AI may change of a figure's pieces, as data: the same changes the piece's editor makes
// (../PieceEditor.tsx), within the same bounds, a batch of them done whole or not at all.

import type { Change, Draft, MotionKind, PieceRow, Recolor } from '../edits.ts'
import { motionFor, NO_SHIFT, withChange } from '../edits.ts'
import { Refused } from './commands.ts'

export interface FigureStep {
  do: 'colour' | 'take_off' | 'put_on' | 'rename' | 'order' | 'motion' | 'reset'
  piece: string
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
}

/** What may be done to a piece. */
export function canDo(row: PieceRow): FigureStep['do'][] {
  if (row.holdsSkin) return []
  return ['colour', 'take_off', 'put_on', ...(row.label === undefined ? [] : ['rename' as const]), 'order', 'motion', 'reset']
}

/** `draft` with `steps` done to it; throws Refused at the first that cannot be. `references`: what a piece may be put in front of or behind. */
export function figureDone(draft: Draft, rows: readonly PieceRow[], references: readonly string[], steps: readonly FigureStep[]): Draft {
  let next = draft
  for (const [at, step] of steps.entries()) {
    const row = rows.find(({ target }) => target === step.piece)
    if (!row) throw new Refused(at, `there is no piece ${step.piece}`)
    if (!canDo(row).includes(step.do)) throw new Refused(at, row.holdsSkin ? `${step.piece} cannot be changed here: skin or hair is drawn in one with it` : `${step.piece} cannot do ${step.do}; ${canDo(row).join(', ')} can be done`)
    const other = (Object.keys(step) as (keyof FigureStep)[]).find(name => name !== 'do' && name !== 'piece' && step[name] !== undefined && !TAKES[step.do].includes(name))
    if (other) throw new Refused(at, `${step.do} does not take ${other}${TAKES[step.do].length > 0 ? `; it takes ${TAKES[step.do].join(', ')}` : ''}`)
    const now = next.changes[step.piece]
    if (now?.removed && !['put_on', 'take_off', 'reset'].includes(step.do)) throw new Refused(at, `${step.piece} is taken off: put_on first`)
    next = withChange(next, step.piece, tidied(changedBy(now, row, references, step, at)))
  }
  return next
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
