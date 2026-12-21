// Drafts left unsaved, kept on this computer until they are saved or discarded.

import type { Draft, PieceRow } from './edits'
import type { Figure } from './host'
import { JOINTS, recordFrom } from './edits'
import { forgetPortraits } from './portraits'

/** Where an unsaved draft of a figure is kept on this computer, by the package it is made on. */
function draftKey(figure: Figure, base: string): string {
  return `studio-draft:${figure.key}:${base}`
}

/** Whether something was left unsaved on `figure`, whichever package it was made on. */
export function hasDraft(figure: Figure): boolean {
  try {
    return Object.keys(localStorage).some(key => key.startsWith(draftKey(figure, '')))
  } catch {
    return false
  }
}

/** Keeps `draft` (null: nothing is unsaved any more); false when it cannot be kept, even after the portraits make room. */
export function keepDraft(figure: Figure, base: string, draft: Draft | null): boolean {
  const keep = () => {
    if (draft) localStorage.setItem(draftKey(figure, base), JSON.stringify(draft))
    else localStorage.removeItem(draftKey(figure, base))
  }
  try {
    keep()
    return true
  } catch {
    forgetPortraits()
  }
  try {
    keep()
    return true
  } catch {
    // Storage full or off: the draft lives only while the window is open, and an older one kept is
    // not picked up next time as if it were the latest.
    try {
      localStorage.removeItem(draftKey(figure, base))
    } catch {
      // Nothing kept.
    }
    return false
  }
}

/** Joints a kept draft puts elsewhere, those that are joints at points. */
function keptJoints(joints: unknown): Pick<Draft, 'joints'> {
  if (typeof joints !== 'object' || joints === null) return {}
  const found = Object.entries(joints).filter(([name, point]) =>
    JOINTS.includes(name) && Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && Number.isFinite(value)))
  return found.length > 0 ? { joints: Object.fromEntries(found) as Record<string, [number, number]> } : {}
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

/** The draft left unsaved last time, kept only for pieces still there. */
export function leftDraft(figure: Figure, base: string, rows: readonly PieceRow[]): Draft | null {
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(figure, base)) ?? 'null') as Draft | null
    if (!kept || typeof kept.changes !== 'object' || !Array.isArray(kept.unmatched)) return null
    const targets = new Set(rows.map(row => row.target))
    const draft: Draft = {
      changes: Object.fromEntries(Object.entries(kept.changes).filter(([target]) => targets.has(target))),
      ...(Array.isArray(kept.added) && kept.added.length > 0 ? { added: kept.added } : {}),
      ...keptAssigned(kept.assigned),
      ...keptJoints(kept.joints),
      unmatched: kept.unmatched,
    }
    // Whatever was kept must still make a record; a draft that does not is dropped.
    recordFrom(draft, rows, '')
    return draft
  } catch {
    return null
  }
}
