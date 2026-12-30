// What each version of a figure was changed by, read from its package: the record of its changes, and
// the package that was made on. A package never changes, so each is read once.

import type { EditRecord, PieceRow, Playback } from './edits.ts'
import type { StudioHost } from './host.ts'
import { armRows, hairRows, pieceRows } from './edits.ts'

export interface VersionRead {
  record: EditRecord | undefined
  /** The package its changes were made on: itself, when it has none. */
  base: string
  /** Its layers and where they are, for what is otherwise to be found on her. */
  playback: Playback
}

/** What may be changed: her pieces, and the pictures of her hair and arms. */
export function changeable(playback: Playback): PieceRow[] {
  return [...hairRows(playback), ...pieceRows(playback), ...armRows(playback)]
}

/** Of version `id`, only what is asked of it here: a figure can have many. */
export function readOf(id: string, { layers, editRecord, editBase }: Playback): VersionRead {
  return {
    record: editRecord,
    base: editBase ?? id,
    playback: { layers: layers.map(({ name, role, piece, side, armVariant, x, y, w, h, atlas }) => ({ name, role, piece, side, armVariant: armVariant && { gesture: armVariant.gesture }, x, y, w, h, atlas })) },
  }
}

const read = new Map<string, VersionRead>()
const pieces = new Map<string, PieceRow[]>()

async function playbackOf(host: StudioHost, id: string): Promise<Playback> {
  return (await host.manifest(id)).anime25dPlayback as Playback
}

/** Reads version `id` of a figure. */
export async function readVersion(host: StudioHost, id: string): Promise<VersionRead> {
  const known = read.get(id)
  if (known) return known
  const made = readOf(id, await playbackOf(host, id))
  read.set(id, made)
  return made
}

/** The pieces of package `base`, which versions were made on; null when it is not to be had. */
export async function piecesOf(host: StudioHost, base: string): Promise<PieceRow[] | null> {
  const known = pieces.get(base)
  if (known) return known
  try {
    const rows = changeable(await playbackOf(host, base))
    pieces.set(base, rows)
    return rows
  } catch {
    return null
  }
}
