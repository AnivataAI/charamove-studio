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

async function playbackOf(host: StudioHost, key: string, id: string, fetch: boolean): Promise<Playback> {
  if (fetch) await host.fetchVersion(key, id)
  return (await host.manifest(id)).anime25dPlayback as Playback
}

/** Reads version `id` of figure `key`. `fetch`: one that is only on the site is fetched. */
export async function readVersion(host: StudioHost, key: string, id: string, fetch: boolean): Promise<VersionRead> {
  const known = read.get(id)
  if (known) return known
  const made = readOf(id, await playbackOf(host, key, id, fetch))
  read.set(id, made)
  return made
}

/** The pieces of package `base`, which versions were made on; null when it is not to be had. */
export async function piecesOf(host: StudioHost, key: string, base: string): Promise<PieceRow[] | null> {
  const known = pieces.get(base)
  if (known) return known
  try {
    // It is here with any version that was shown to be edited; else it may still be one of the figure's own.
    const rows = changeable(await playbackOf(host, key, base, false).catch(() => playbackOf(host, key, base, true)))
    pieces.set(base, rows)
    return rows
  } catch {
    return null
  }
}
