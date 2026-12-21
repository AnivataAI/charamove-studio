// Drafts left unsaved, kept on this computer until they are saved or discarded.

import type { Draft, PieceRow } from './edits'
import type { Figure } from './host'
import type { Left } from './left'
import { readDraft } from './left'
import { forgetPortraits } from './portraits'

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

/** Keeps `draft` (null: nothing is unsaved any more; for a figure of the site's, with what it was made on); false when it cannot be kept, even after the portraits make room. */
export function keepDraft(figure: Figure, base: string, draft: Draft | Left | null): boolean {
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
