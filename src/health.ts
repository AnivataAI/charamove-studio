// What a package holds against what the format lets it (docs/format.md §5.3, §5.10, §5.14), and what in it
// will be in the way of someone editing it.

import type { PieceRow, Playback } from './edits.ts'
import { pieceRows, PIECES_VERSION } from './edits.ts'
import { hasAnchors } from './skeleton.ts'

export const LIMITS = { layers: 128, parts: 64, pieces: 128, atlas: 8192 } as const

/** How near its limit a count is said to be close. */
const CLOSE = 0.9

export type Note =
  /** Not split piece by piece: changed by whole kinds. */
  | { kind: 'whole' }
  | { kind: 'holdsSkin' | 'hidden', rows: PieceRow[] }
  | { kind: 'noTurn' | 'noAnchors' }

export interface Health {
  counts: { of: keyof typeof LIMITS, value: number, limit: number, close: boolean }[]
  notes: Note[]
  /** Of the pieces one can change, those taking the most of the atlas, the most first; `share` of the whole picture. */
  largest: { row: PieceRow, share: number }[]
}

interface Drawn { name: string, atlas?: { x: number, y: number, w: number, h: number } }
interface Told { id: string, over?: string[], hiddenComplete?: boolean }

const LARGEST = 5

export function healthOf(playback: Playback, atlas: { width: number, height: number }): Health {
  const rows = pieceRows(playback)
  const split = (playback.version ?? 0) >= PIECES_VERSION && (playback.pieces?.pieces?.length ?? 0) > 0
  const table = (split ? playback.pieces!.pieces! : []) as Told[]
  const values = {
    layers: playback.layers.length,
    parts: playback.partProfile?.parts?.length ?? 0,
    pieces: table.length,
    atlas: Math.max(atlas.width, atlas.height),
  }
  const notes: Note[] = []
  if (!split) notes.push({ kind: 'whole' })
  const holdsSkin = rows.filter(row => row.holdsSkin)
  if (holdsSkin.length > 0) notes.push({ kind: 'holdsSkin', rows: holdsSkin })
  // Only where a piece lies over it: under nothing, there is nothing left undrawn to come upon.
  const covered = new Set(table.flatMap(piece => piece.over ?? []))
  const hidden = rows.filter(row => table.some(piece => piece.id === row.target && covered.has(piece.id) && piece.hiddenComplete !== true))
  if (hidden.length > 0) notes.push({ kind: 'hidden', rows: hidden })
  if (!('turnKeyforms' in playback)) notes.push({ kind: 'noTurn' })
  if (!hasAnchors(playback)) notes.push({ kind: 'noAnchors' })
  const largest = rows.filter(row => !row.holdsSkin).map(row => {
    // Layers that share a place in the atlas take it once.
    const places = new Map((playback.layers as Drawn[]).filter(layer => layer.atlas && row.layers.includes(layer.name)).map(({ atlas }) => [`${atlas!.x} ${atlas!.y} ${atlas!.w} ${atlas!.h}`, atlas!.w * atlas!.h]))
    return { row, share: [...places.values()].reduce((sum, area) => sum + area, 0) }
  }).sort((a, b) => b.share - a.share).slice(0, LARGEST)
  return {
    counts: (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).map(of => ({ of, value: values[of], limit: LIMITS[of], close: values[of] >= LIMITS[of] * CLOSE })),
    notes,
    largest,
  }
}
