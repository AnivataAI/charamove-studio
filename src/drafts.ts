// Drafts left unsaved, kept on this computer until they are saved or discarded.

import type { Draft, PieceRow } from './edits'
import type { Figure } from './host'
import type { Left } from './left'
import { forgetCode } from './animate/paintCode.ts'
import { readDraft } from './left.ts'
import { forgetPaintings, PAINTED } from './paintings.ts'
import { forgetPortraits } from './portraits.ts'
import { forgetRemarks, ofFigure } from './remarks.ts'

/**
 * Where an unsaved draft of a figure is kept on this computer, by the package it is made on. One of the site's
 * has one draft: what its edits are made on changes there without anything being asked here.
 */
function draftKey(figure: Figure, base: string): string {
  return `studio-draft:${figure.key}:${figure.site ? '' : base}`
}

/** Whether something was left unsaved on `figure`, whichever package it was made on. */
export function hasDraft(figure: Figure): boolean {
  try {
    return Object.keys(localStorage).some(key => key.startsWith(draftKey(figure, '')))
  } catch {
    return false
  }
}

/** The names packages and pictures are kept by, wherever they are written in `value`. */
export function namedIn(value: unknown): string[] {
  return [...new Set((typeof value === 'string' ? value : JSON.stringify(value) ?? '').match(/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/g))]
}

/** What the drafts kept of `figure` and the pictures drawn for it name, and what those of every other figure do. */
export function namedInDrafts(figure: Figure): { own: string[], others: string[] } {
  const [own, others]: [string[], string[]] = [[], []]
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('studio-draft:') && !key.startsWith(PAINTED)) continue
    if (key.startsWith(draftKey(figure, '')) || key === PAINTED + figure.key) own.push(localStorage.getItem(key)!)
    else others.push(key, localStorage.getItem(key)!)
  }
  return { own: namedIn(own), others: namedIn(others) }
}

/** Forgets what was left unsaved on `figure`, whichever package it was made on, what was drawn for it, and what was marked on it. */
export function forgetDrafts(figure: Figure): void {
  for (const key of Object.keys(localStorage)) if (key.startsWith(draftKey(figure, ''))) localStorage.removeItem(key)
  forgetPaintings(figure.key)
  forgetRemarks(ofFigure(figure.key))
}

/** Keeps `draft` (null: nothing is unsaved any more; for a figure of the site's, with what it was made on); false when it cannot be kept, even after other things make room. */
export function keepDraft(figure: Figure, base: string, draft: Draft | Left | null): boolean {
  const keep = () => {
    if (draft) localStorage.setItem(draftKey(figure, base), JSON.stringify(draft))
    else localStorage.removeItem(draftKey(figure, base))
  }
  // What can go for it goes one after another: the code of pictures that are drawn already, then the portraits.
  for (const makeRoom of [forgetCode, forgetPortraits]) {
    try {
      keep()
      return true
    } catch {
      makeRoom()
    }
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

/** Keeps a draft that came with a figure of this computer's, as a file has it: `readDraft` reads it as any other. Gives why it did not come: something else is unsaved on that same package, which stays, or there is no room. */
export function bringDraft(figure: Figure, base: string, draft: unknown): 'mine' | 'room' | null {
  if (typeof draft !== 'object' || draft === null) return null
  const mine = keptOf(figure, base)
  if (mine !== null) return JSON.stringify(mine) === JSON.stringify(draft) ? null : 'mine'
  return keepDraft(figure, base, draft as Draft) ? null : 'room'
}

/** What is kept of `figure`, made on package `base`. */
function keptOf(figure: Figure, base: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(draftKey(figure, base)) ?? 'null')
  } catch {
    return null
  }
}

/** The draft left unsaved last time, kept only for pieces still there. */
export function leftDraft(figure: Figure, base: string, rows: readonly PieceRow[]): Draft | null {
  return readDraft(keptOf(figure, base), rows)?.draft ?? null
}

/** The draft left unsaved on a figure of the site's, with what it was made on. */
export function leftOnSite(figure: Figure): Left | null {
  const kept = keptOf(figure, '') as Left | null
  return typeof kept?.shown === 'string' ? kept : null
}
