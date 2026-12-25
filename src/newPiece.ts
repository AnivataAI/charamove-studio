// A piece to be added, from a picture or out of another figure, as the draft has it: whoever adds it,
// the user (./AddPanel.tsx) or an AI (animate/figureSteps.ts).

import type { Added, AddedClass, Playback } from './edits'
import type { KeptImage, Taken } from './host'
import { ADDED_CLASSES, defaultMount, mountsFor, mountTarget, newPieceId, sitsOnHead } from './edits.ts'
import { shiftBetween } from './skeleton.ts'

/** A new piece from a kept picture, worn where its class is worn unless `wanted` fits; null when the figure has nowhere to wear it. */
function newPiece(playback: Playback, added: readonly Added[], image: KeptImage, x: number, y: number, kind: AddedClass, label: string, wanted: string | null, motion: Added['motion']): Added | null {
  const mount = wanted && mountsFor(kind, playback).includes(wanted) ? wanted : defaultMount(kind, playback)
  if (!mount) return null
  return {
    target: newPieceId(kind, mount, playback, added),
    label,
    image: image.hash,
    width: image.width,
    height: image.height,
    x: Math.round(x),
    y: Math.round(y),
    mount,
    place: { above: mountTarget(mount, playback) ?? mount },
    motion,
  }
}

export function canvasOf(playback: Playback): { width: number, height: number } {
  return (playback as { pixelCanvas?: { width: number, height: number } }).pixelCanvas ?? { width: 1000, height: 1000 }
}

/** A piece from a picture just taken in: in the middle, a third of the way down, about where the head is. */
export function pieceFromPicture(playback: Playback, added: readonly Added[], image: KeptImage, name: string, kind: AddedClass = 'objects'): Added | null {
  const { width, height } = canvasOf(playback)
  return newPiece(playback, added, image, width / 2 - image.width / 2, height / 3 - image.height / 2, kind, name, null, null)
}

/** A piece taken out of another figure, moved to sit on this one as it did there (docs/edit-record.md §4.8), its motion's anchor too. */
export function pieceFromFigure(playback: Playback, added: readonly Added[], from: Playback, taken: Taken, name: string): Added | null {
  const kind = (ADDED_CLASSES as readonly string[]).includes(taken.role) ? taken.role as AddedClass : 'objects'
  const [dx, dy] = shiftBetween(from, playback, sitsOnHead(taken.role, taken.mount))
  const motion = taken.motion && { ...taken.motion, anchor: [taken.motion.anchor[0] + dx, taken.motion.anchor[1] + dy] as [number, number] }
  return newPiece(playback, added, taken.image, taken.x + dx, taken.y + dy, kind, taken.label?.trim() || name, taken.mount, motion)
}

/** `piece` as one of `kind`, worn on `mount` where that kind may be, else where it is worn; null when the figure has nowhere to. */
export function pieceOfKind(piece: Added, kind: AddedClass, mount: string, playback: Playback, others: readonly Added[]): Added | null {
  const worn = mountsFor(kind, playback).includes(mount) ? mount : defaultMount(kind, playback)
  return worn ? { ...piece, mount: worn, target: newPieceId(kind, worn, playback, others) } : null
}
