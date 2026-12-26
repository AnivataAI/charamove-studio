// A piece to be added, from a picture or out of another figure, as the draft has it: whoever adds it,
// the user (./AddPanel.tsx) or an AI (animate/figureSteps.ts).

import type { Chain } from './chains'
import type { Added, AddedClass, Draft, Playback } from './edits'
import type { KeptImage, Taken } from './host'
import { isStill } from './boundSteps.ts'
import { kept } from './chains.ts'
import { ADDED_CLASSES, addedRow, defaultMount, motionFor, mountsFor, mountTarget, newPieceId, pieceRows, sitsOnHead } from './edits.ts'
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

/**
 * The layers of `target` whose bones the player is to be asked for: a piece split out of a garment swings by some only
 * it knows (docs/format.md §5.10.1), and of one in several layers what is taken out has those of the first alone.
 */
export function layersToAsk(playback: Playback, target: string): string[] {
  const row = pieceRows(playback).find(row => row.target === target)
  const swinging = row?.layers.filter(layer => row.swinging?.includes(layer)) ?? []
  if (row?.boned) return swinging.length > 1 ? swinging : []
  return row?.target.includes(':') && ['topwear', 'bottomwear'].includes(row.role) ? swinging : []
}

/** A piece to be added, and the bones it swings by, if it has some of its own. */
export interface Arrived { piece: Added, chains?: Chain[] }

/** `draft` with the piece in it. */
export function withPiece(draft: Draft, { piece, chains }: Arrived): Draft {
  return { ...draft, added: [...draft.added ?? [], piece], ...(chains ? { chains: { ...draft.chains, [piece.target]: chains } } : {}) }
}

/** A piece taken out of another figure, moved to sit on this one as it did there (docs/edit-record.md §4.8), what it hangs from and its bones too. */
export function pieceFromFigure(playback: Playback, added: readonly Added[], from: Playback, taken: Taken, name: string): Arrived | null {
  const kind = (ADDED_CLASSES as readonly string[]).includes(taken.role) ? taken.role as AddedClass : 'objects'
  const [dx, dy] = shiftBetween(from, playback, sitsOnHead(taken.role, taken.mount))
  const motion = taken.motion && { ...taken.motion, anchor: [taken.motion.anchor[0] + dx, taken.motion.anchor[1] + dy] as [number, number] }
  const piece = newPiece(playback, added, taken.image, taken.x + dx, taken.y + dy, kind, taken.label?.trim() || name, taken.mount, motion)
  if (!piece || !taken.chains?.length) return piece && { piece }
  const chains = kept(taken.chains.map(joints => joints.map(([x, y]): [number, number] => [x + dx, y + dy])))
  // It swings by its bones whatever its part is said to do (docs/format.md §5.10.2), and is shown as what it does.
  if (isStill(piece)) piece.motion = motion ? { ...motion, motion: 'sway' } : { ...motionFor(addedRow(piece), 'flutter'), anchor: chains[0][0] as [number, number] }
  return { piece, chains }
}

/** `piece` as one of `kind`, worn on `mount` where that kind may be, else where it is worn; null when the figure has nowhere to. */
export function pieceOfKind(piece: Added, kind: AddedClass, mount: string, playback: Playback, others: readonly Added[]): Added | null {
  const worn = mountsFor(kind, playback).includes(mount) ? mount : defaultMount(kind, playback)
  return worn ? { ...piece, mount: worn, target: newPieceId(kind, worn, playback, others) } : null
}
