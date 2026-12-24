// What of a draft is about how she moves (./chains.ts, ./hair.ts, ./anchors.ts, ./armBind.ts, ./turnBind.ts), as steps
// of the edit record (docs/edit-record.md §4.13–§4.17 in the player), and back.

import type { Anchor } from './anchors.ts'
import type { ArmPut } from './armBind.ts'
import type { Chain } from './chains.ts'
import type { Change, Draft, PieceRow } from './edits.ts'
import type { Strand } from './hair.ts'
import type { Turned, Way } from './turnBind.ts'
import { FACE_POINTS, HEIGHTS, SPINE } from './anchors.ts'
import { armPuts, withPut } from './armBind.ts'
import { FURTHEST } from './armModel.ts'
import { AS_FITTED, turnKey } from './turnBind.ts'

export type BoundStep =
  /** `target` is a layer's name. */
  | { op: 'chain', target: string, chains: Chain[] | null }
  | { op: 'strands', target: string, strands: Strand[] }
  /** `target` is a gesture. */
  | ({ op: 'arm' } & ArmPut)
  /** `x` is left out of a height alone. */
  | { op: 'anchor', target: string, x?: number, y: number }
  /** `target` is a turn key's family. */
  | ({ op: 'turn', target: string, way: Way } & Turned)

const BOUND_OPS = ['chain', 'strands', 'arm', 'anchor', 'turn']
/** How far one step may stretch a part (docs/edit-record.md §4.17). */
export const LEAST_STRETCH = 0.25
export const MOST_STRETCH = 4
const ANCHORS = [...SPINE, ...FACE_POINTS]

export const isBoundStep = (step: { op: string }): step is BoundStep => BOUND_OPS.includes(step.op)

/** Whether `change` has a piece not swing by itself: what bones it had put are then not used. */
export const isStill = (change: Pick<Change, 'motion'> | undefined): boolean => change?.motion === null || change?.motion?.motion === 'rigid'

/** The bones put by hand in pieces that are there and swing, by layer. */
export function chainsOf({ chains, changes, added }: Draft, rows: readonly PieceRow[]): Record<string, Chain[]> {
  const still = new Set([
    ...rows.flatMap(({ target, layers }) => (changes[target]?.removed || isStill(changes[target]) ? layers : [])),
    ...(added ?? []).filter(isStill).map(({ target }) => target),
  ])
  return Object.fromEntries(Object.entries(chains ?? {}).filter(([layer, own]) => own.length > 0 && !still.has(layer)))
}

/** The layers whose own bones go with a piece made by hand to go with the body: a `motion` step leaves them be, and they would swing it. */
const unboned = ({ changes }: Draft, rows: readonly PieceRow[]): Record<string, null> => Object.fromEntries(rows.flatMap(({ target, boned }) => {
  const change = changes[target]
  return change?.boneless && !change.removed && change.motion?.motion === 'rigid' ? (boned ?? []).map(layer => [layer, null]) : []
}))

/** The steps kept as they were read, without the bones they give a piece made still by hand since. */
export function keptOf({ changes, added, unmatched }: Draft, rows: readonly PieceRow[]): Draft['unmatched'] {
  const boneless = (change: Pick<Change, 'motion' | 'boneless'> | undefined) => change?.boneless && isStill(change)
  const gone = new Set([
    ...rows.flatMap(({ target, layers }) => (boneless(changes[target]) ? [target, ...layers] : [])),
    ...(added ?? []).filter(boneless).map(({ target }) => target),
  ])
  return unmatched.filter(step => step.op !== 'chain' || !step.chains || !gone.has(step.target))
}

/** Reads back what `unboned` writes; bones a record says anything else of stay as it has them. */
export function takeBoneless(draft: Draft, rows: readonly PieceRow[]): void {
  for (const { target, layers, boned } of rows) {
    const change = draft.changes[target]
    if (!boned || change?.motion?.motion !== 'rigid') continue
    const said = draft.unmatched.filter(step => step.op === 'chain' && (step.target === target || layers.includes(step.target)))
    if (said.length !== boned.length || !boned.every(layer => said.some(step => step.op === 'chain' && step.target === layer && !step.chains))) continue
    change.boneless = true
    draft.unmatched = draft.unmatched.filter(step => !said.includes(step))
  }
}

const byName = <T>(all: Readonly<Record<string, T>> | undefined) => Object.entries(all ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))

export function boundSteps(draft: Draft, rows: readonly PieceRow[]): BoundStep[] {
  return [
    ...byName({ ...unboned(draft, rows), ...chainsOf(draft, rows) }).map(([target, chains]) => ({ op: 'chain' as const, target, chains })),
    ...byName(draft.hair).map(([target, strands]) => ({ op: 'strands' as const, target, strands })),
    ...armPuts(rows.flatMap(row => row.bones ?? []), draft.arms ?? {}).map(put => ({ op: 'arm' as const, ...put })),
    ...byName(draft.anchors).map(([target, [x, y]]) => ({ op: 'anchor' as const, target, ...(HEIGHTS.includes(target as Anchor) ? {} : { x }), y })),
    ...byName(draft.turns).map(([key, by]) => {
      const cut = key.lastIndexOf(' ')
      return { op: 'turn' as const, target: key.slice(0, cut), way: key.slice(cut + 1) as Way, ...by }
    }),
  ]
}

/**
 * `bound`, what a draft says, with the steps `kept` as they were read. Those of bones come before its own, and not where
 * it says the same itself: after them they would undo them (one of a whole role takes away all its layers' bones).
 */
export function withKept<S extends { op: string, target: string }>(bound: readonly BoundStep[], kept: readonly S[]): (BoundStep | S)[] {
  const ofBones = ({ op }: { op: string }) => op === 'chain' || op === 'strands'
  const own = new Set(bound.map(({ op, target }) => `${op} ${target}`))
  return [...kept.filter(step => ofBones(step) && !own.has(`${step.op} ${step.target}`)), ...bound, ...kept.filter(step => !ofBones(step))]
}

/** `all` without `name`; none when that was the last. */
function without<T>(all: Record<string, T> | undefined, name: string): Record<string, T> | undefined {
  const left = Object.entries(all ?? {}).filter(([each]) => each !== name)
  return left.length > 0 ? Object.fromEntries(left) : undefined
}

/** Puts in `draft` what `step` says; false for one that is of nothing changed here, or that a draft cannot say. */
export function takeBound(draft: Draft, step: BoundStep, rows: readonly PieceRow[]): boolean {
  switch (step.op) {
    case 'chain': {
      const { target, chains } = step
      // Taken away again: none of its own is left before it.
      if (!chains) draft.chains = without(draft.chains, target)
      if (!chains || !(rows.some(row => !row.holdsSkin && row.layers.includes(target)) || draft.added?.some(piece => piece.target === target) || draft.assigned?.some(piece => piece.label !== undefined && piece.target === target))) return false
      // Made still before it, a piece swings by them all the same; of a draft it would not (chainsOf).
      if (isStill(draft.added?.find(piece => piece.target === target)) || rows.some(row => row.layers.includes(target) && isStill(draft.changes[row.target]))) return false
      draft.chains = { ...draft.chains, [target]: chains }
      return true
    }
    case 'strands':
      if (step.strands.length === 0) draft.hair = without(draft.hair, step.target)
      if (step.strands.length === 0 || !rows.some(row => (row.role === 'front-hair' || row.role === 'back-hair') && row.layers.includes(step.target))) return false
      draft.hair = { ...draft.hair, [step.target]: step.strands }
      return true
    case 'arm': {
      const { op: _, ...put } = step
      const arms = withPut(rows.flatMap(row => row.bones ?? []), draft.arms ?? {}, put)
      if (arms) draft.arms = arms
      return arms !== null
    }
    case 'anchor':
      if (!(ANCHORS as readonly string[]).includes(step.target)) return false
      draft.anchors = { ...draft.anchors, [step.target]: [step.x ?? 0, step.y] }
      return true
    case 'turn': {
      const { target, way, x, y, wide, high } = step
      const key = turnKey(target, way)
      // Two of one part add up: each is from where the one before left it.
      const was = draft.turns?.[key] ?? AS_FITTED
      const now = { x: was.x + x, y: was.y + y, wide: was.wide * wide, high: was.high * high }
      // Further than one step may go: they stay two.
      if (![now.wide, now.high].every(by => by >= LEAST_STRETCH && by <= MOST_STRETCH) || Math.max(Math.abs(now.x), Math.abs(now.y)) > FURTHEST) return false
      draft.turns = { ...draft.turns, [key]: now }
      return true
    }
  }
}
