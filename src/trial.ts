// What of a draft shows only in a trial: the preview draws the rest itself.

import type { Draft } from './edits'

export type NeedsTrial = 'motion' | 'order' | 'split' | 'added' | 'joint' | 'redraw'

/** `cut`: what was split off is cut out on the figure already, as far as the pieces it has go. */
export function needingTrial({ changes, assigned, added, joints }: Draft, cut = false): NeedsTrial[] {
  const some = Object.values(changes).filter(change => !change.removed)
  const kinds: Record<NeedsTrial, boolean> = {
    motion: some.some(change => change.motion !== undefined),
    order: some.some(change => change.order !== undefined),
    split: assigned?.some(({ target, label }) => !cut || (label === undefined && added?.some(piece => piece.target === target))) ?? false,
    added: added?.some(piece => piece.motion !== null) ?? false,
    joint: joints !== undefined && Object.keys(joints).length > 0,
    redraw: some.some(change => Object.keys(change.redrawn ?? {}).length > 0),
  }
  return (Object.keys(kinds) as NeedsTrial[]).filter(kind => kinds[kind])
}
