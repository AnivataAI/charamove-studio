// What of a draft shows only in a trial: the preview draws the rest itself.

import type { Draft } from './edits'

export type NeedsTrial = 'motion' | 'order' | 'split' | 'added' | 'joint' | 'redraw'

export function needingTrial({ changes, assigned, added, joints }: Draft): NeedsTrial[] {
  const some = Object.values(changes).filter(change => !change.removed)
  const kinds: Record<NeedsTrial, boolean> = {
    motion: some.some(change => change.motion !== undefined),
    order: some.some(change => change.order !== undefined),
    split: (assigned?.length ?? 0) > 0,
    added: added?.some(piece => piece.motion !== null) ?? false,
    joint: joints !== undefined && Object.keys(joints).length > 0,
    redraw: some.some(change => Object.keys(change.redrawn ?? {}).length > 0),
  }
  return (Object.keys(kinds) as NeedsTrial[]).filter(kind => kinds[kind])
}
