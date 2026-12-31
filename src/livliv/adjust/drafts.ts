// What is changed of a character and not saved, kept on this computer until it is saved or taken back, as a figure's draft
// is (../../drafts.ts). A picture put in for a layer's own is kept only while the studio is open.

import type { ModelDef } from '@livliv-dev/player/runtime'
import type { Changes, Edited } from './changes'
import { countOf, readChanges, UNCHANGED, UNTOUCHED } from './changes'

const keyOf = (hash: string) => `livliv-adjust:${hash}`

/** As it was left; what is there can be taken back in one step. */
export function draftOf(hash: string, model: ModelDef): Edited {
  try {
    const now = readChanges(JSON.parse(localStorage.getItem(keyOf(hash)) ?? 'null'), model)
    return countOf(now) > 0 ? { ...UNTOUCHED, now, past: [UNCHANGED] } : UNTOUCHED
  } catch {
    return UNTOUCHED
  }
}

export function keepDraft(hash: string, { pictures: _, ...changes }: Changes): void {
  try {
    if (countOf({ ...changes, pictures: {} }) > 0) localStorage.setItem(keyOf(hash), JSON.stringify(changes))
    else localStorage.removeItem(keyOf(hash))
  } catch {
    // Storage full or off: it is there while the studio is open.
  }
}

export function hasDraftOf(hash: string): boolean {
  try {
    return localStorage.getItem(keyOf(hash)) !== null
  } catch {
    return false
  }
}
