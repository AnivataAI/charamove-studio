// Reading a draft that was left unsaved, and taking it over to a figure the site has changed since.

import type { Added, Change, Draft, PieceRow } from './edits.ts'
import type { Strand } from './hair.ts'
import { FACE_POINTS, SPINE } from './anchors.ts'
import { ARM_POINTS } from './armBind.ts'
import { FURTHEST } from './armModel.ts'
import { LEAST_STRETCH, MOST_STRETCH } from './boundSteps.ts'
import { MOST_CHAINS, MOST_JOINTS } from './chains.ts'
import { isMotion, JOINTS, recordFrom, sameDraft, withSplit } from './edits.ts'
import { MOST_STRANDS } from './hair.ts'
import { isReach, isReachKey } from './reach.ts'
import { SCALE } from './shape.ts'

/** A draft on a figure of the site's: the package it was made looking at, and the picture that was made from. */
export interface Left {
  shown: string
  master: unknown
  draft: Draft
}

/** Joints a kept draft puts elsewhere, those that are joints at points. */
function keptJoints(joints: unknown): Pick<Draft, 'joints'> {
  if (typeof joints !== 'object' || joints === null) return {}
  const found = Object.entries(joints).filter(([name, point]) =>
    JOINTS.includes(name) && Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && Number.isFinite(value)))
  return found.length > 0 ? { joints: Object.fromEntries(found) as Record<string, [number, number]> } : {}
}

/** Hands a kept draft moves, those of gestures that can be, no farther than they may go. */
function keptReaches(reaches: unknown): Pick<Draft, 'reaches'> {
  if (typeof reaches !== 'object' || reaches === null) return {}
  const found = Object.entries(reaches).filter(([key, reach]) => isReachKey(key) && isReach(reach))
  return found.length > 0 ? { reaches: Object.fromEntries(found) } : {}
}

/** Pixels a kept draft moves, those that read as an `assign` step's fields. */
function keptAssigned(assigned: unknown): Pick<Draft, 'assigned'> {
  if (!Array.isArray(assigned)) return {}
  const text = (value: unknown) => typeof value === 'string' && value.length > 0
  const found = assigned.filter(each => typeof each === 'object' && each !== null && text(each.target) && text(each.from) && text(each.mask) &&
    Number.isFinite(each.x) && Number.isFinite(each.y) && (each.label === undefined || typeof each.label === 'string') &&
    (each.mount === undefined || typeof each.mount === 'string'))
  return found.length > 0 ? { assigned: found } : {}
}

/** A number the record has a place for (docs/edit-record.md §4). */
const isNumber = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) <= FURTHEST
const isStretch = (value: unknown) => isNumber(value) && value >= LEAST_STRETCH && value <= MOST_STRETCH
const isPoint = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every(isNumber)
const isList = (value: unknown, least: number, most: number, each: (value: unknown) => boolean) => Array.isArray(value) && value.length >= least && value.length <= most && value.every(each)
const has = (value: unknown, names: readonly string[], each: (value: unknown) => boolean) => typeof value === 'object' && value !== null && names.every(name => each((value as Record<string, unknown>)[name]))

const isText = (value: unknown): value is string => typeof value === 'string'
/** None yet for a piece read from a record: how large its picture is is known once that is read. */
const isSize = (value: unknown) => isNumber(value) && value >= 0
/** `reads`, or not there at all. */
const maybe = (value: unknown, reads: (value: unknown) => boolean) => value === undefined || reads(value)

const isPlace = (value: unknown) => has(value, ['above'], isText) || has(value, ['below'], isText)
const isMoving = (value: unknown) => value === null || (isMotion(value) && isPoint(value.anchor) && isNumber(value.stiffness) && isNumber(value.weight))
const isTint = (value: unknown) => has(value, ['color'], isText) && has(value, ['strength'], isNumber)
const isRecolor = (value: unknown) => has(value, ['hue', 'saturation', 'lightness'], isNumber) && maybe((value as { tint?: unknown }).tint, isTint)
const isScale = (value: unknown) => isNumber(value) && value >= SCALE.min && value <= SCALE.max
const isShape = (value: unknown) => has(value, ['image'], isText) && has(value, ['width', 'height'], isSize) && has(value, ['scale'], isScale) && has(value, ['turn'], isNumber) &&
  has(value, ['flip'], flip => typeof flip === 'boolean') && has(value, ['middle'], isPoint)

/** Whether a piece added in a kept draft reads as one: a draft may come in a file, from anyone. */
function isAdded(value: unknown): value is Added {
  if (!has(value, ['target', 'label', 'image', 'mount'], isText) || !has(value, ['width', 'height'], isSize) || !has(value, ['x', 'y'], isNumber)) return false
  const { place, motion, recolor, shape, asks } = value as Partial<Record<keyof Added, unknown>>
  return isPlace(place) && isMoving(motion) && maybe(recolor, isRecolor) && maybe(shape, isShape) &&
    maybe(asks, asks => has(asks, ['shape'], isShape) && maybe((asks as { bone?: unknown }).bone, isNumber))
}

/** Whether what a kept draft changes of a piece reads as such. */
function isChange(value: unknown): value is Change {
  if (typeof value !== 'object' || value === null) return false
  const { name, redrawn, recolor, order, motion } = value as Partial<Record<keyof Change, unknown>>
  return maybe(name, isText) && maybe(recolor, isRecolor) && maybe(order, isPlace) && maybe(motion, isMoving) &&
    maybe(redrawn, all => typeof all === 'object' && all !== null && Object.values(all).every(one => has(one, ['of', 'image'], isText)))
}

/** Whether bones put elsewhere read as such, by what they are of: what could not be written down was kept as null. */
const READS: Record<'chains' | 'hair' | 'anchors' | 'arms' | 'turns', (value: unknown, name: string) => boolean> = {
  chains: value => isList(value, 1, MOST_CHAINS, chain => isList(chain, 2, MOST_JOINTS, isPoint)),
  hair: value => isList(value, 1, MOST_STRANDS, strand => has(strand, ['x', 'rootY', 'tipY'], isNumber) && (strand as Strand).rootY < (strand as Strand).tipY) && (value as Strand[]).every(({ x }, index, all) => index === 0 || all[index - 1].x < x),
  anchors: (value, name) => ([...SPINE, ...FACE_POINTS] as string[]).includes(name) && isPoint(value),
  arms: value => has(value, ARM_POINTS, isPoint),
  turns: (value, name) => /^\S+ (?:minus|plus|up|down)$/.test(name) && has(value, ['x', 'y'], isNumber) && has(value, ['wide', 'high'], isStretch),
}

/** Bones a kept draft puts elsewhere, those that read as such. */
function keptBones(draft: Draft): Partial<Draft> {
  return Object.fromEntries(Object.entries(READS).flatMap(([kind, reads]) => {
    const value: unknown = draft[kind as keyof typeof READS]
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
    const found = Object.entries(value).filter(([name, each]) => reads(each, name))
    return found.length > 0 ? [[kind, Object.fromEntries(found)]] : []
  }))
}

/** The draft `kept` is, only for pieces still there; `lost`: how many pieces were changed that are not. */
export function readDraft(kept: unknown, rows: readonly PieceRow[]): { draft: Draft, lost: number } | null {
  const found = kept as Draft | null
  if (typeof found?.changes !== 'object' || found.changes === null || !Array.isArray(found.unmatched)) return null
  const { assigned } = keptAssigned(found.assigned)
  const targets = new Set(withSplit(rows, assigned).map(row => row.target))
  const changes = Object.entries(found.changes)
  const there = changes.filter(([target, change]) => targets.has(target) && isChange(change))
  const added = Array.isArray(found.added) ? found.added.filter(isAdded) : []
  const draft: Draft = {
    changes: Object.fromEntries(there),
    ...(added.length > 0 ? { added } : {}),
    ...(assigned ? { assigned } : {}),
    ...keptJoints(found.joints),
    ...keptReaches(found.reaches),
    ...keptBones(found),
    unmatched: found.unmatched.filter(step => has(step, ['op', 'target'], isText)),
  }
  try {
    // Whatever was kept must still make a record; a draft that does not is dropped.
    recordFrom(draft, rows, '')
  } catch {
    return null
  }
  return { draft, lost: changes.length - there.length + (Array.isArray(found.added) ? found.added.length - added.length : 0) }
}

/** What becomes of a draft left on a figure of the site's, now that the site has `now`. */
export type Taken =
  /** It is what the site has. */
  | { state: 'saved' }
  /** She was drawn anew, or it cannot be read: it fits nothing there. */
  | { state: 'unfit' }
  /** Still to be saved; `changed`: over something it was not made looking at. `lost`: changes to pieces gone. */
  | { state: 'left', draft: Draft, changed: boolean, lost: number }

export function takeOver(left: Left, now: { shown: string, master: unknown, saved: Draft }, rows: readonly PieceRow[]): Taken {
  const read = left.master === now.master ? readDraft(left.draft, rows) : null
  if (!read) return { state: 'unfit' }
  if (read.lost === 0 && sameDraft(read.draft, now.saved, rows)) return { state: 'saved' }
  return { state: 'left', draft: read.draft, changed: left.shown !== now.shown, lost: read.lost }
}
