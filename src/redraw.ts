// A layer's picture taken out to be drawn over in another program, and put back (docs/edit-record.md §4.9).

import type { Change, PieceRow, Playback, Redrawn } from './edits'
import type { StudioHost } from './host'
import { copy } from './copy'
import { AT_REST } from './looking'
import { rowName } from './names'
import { pngOf } from './png'
import { drawFigure } from './still'

/** The package a layer is drawn over on: the base with the steps before that one done (`groundOf`). */
export interface Ground {
  id: string
  manifest: Record<string, unknown>
  playback: Playback
  atlasUrl: string
}

/** A layer as it is told on the screen: its piece's name, and which it is when there are several. */
export function layerName(row: PieceRow, layer: string): string {
  return row.layers.length === 1 ? rowName(row) : `${rowName(row)} ${copy.layerOf(row.layers.indexOf(layer) + 1)}`
}

/** The other pieces `layer` holds part of on the ground: while there is one it is not drawn over (`holds-pieces`). */
export function heldIn(playback: Playback, layer: string): string[] {
  const found = playback.layers.find(each => each.name === layer)
  return [...new Set(found?.pieceRegions?.map(region => region.piece))]
}

/**
 * Writes the layer's picture (`drawn` when that is the ground's, drawn over) into `dir`, and beside it one of
 * the same size of all of her there, to draw by. Gives where the first was written.
 */
export async function takeLayer(host: StudioHost, ground: Ground, layer: string, drawn: Redrawn | undefined, dir: string, name: string): Promise<{ path: string, of: string }> {
  const taken = await host.takeLayer(ground.id, layer, drawn ?? null, dir, name)
  const { width, height } = (ground.manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }).pixelCanvas
  const figure = await drawFigure(ground.manifest, ground.atlasUrl, AT_REST)
  const [across, down] = [figure.width / width, figure.height / height]
  const cut = document.createElement('canvas')
  cut.width = taken.width
  cut.height = taken.height
  cut.getContext('2d')!.drawImage(figure, taken.x * across, taken.y * down, taken.w * across, taken.h * down, 0, 0, cut.width, cut.height)
  await host.exportPicture(dir, copy.redrawGuide(name), pngOf(cut))
  return taken
}

/** `change` with `layer` drawn over, or as the package has it. */
export function withLayer(change: Change | undefined, layer: string, drawn: Redrawn | undefined): Change {
  const { [layer]: _, ...others } = change?.redrawn ?? {}
  const redrawn = drawn ? { ...others, [layer]: drawn } : others
  return { ...change, redrawn: Object.keys(redrawn).length > 0 ? redrawn : undefined }
}

const TAKEN = 'studio-taken'
const TAKEN_KEPT = 100

/** Remembers what the layer held when its picture was last taken out: drawing on it can outlast the program. */
export function keepTaken(base: string, layer: string, of: string) {
  try {
    const key = `${base} ${layer}`
    localStorage.setItem(TAKEN, JSON.stringify([...allTaken().filter(([each]) => each !== key), [key, of]].slice(-TAKEN_KEPT)))
  } catch {
    // Not remembered: what is put back is then not checked.
  }
}

/** What the layer held then; undefined when it is not known. */
export function takenOf(base: string, layer: string): string | undefined {
  return allTaken().find(([key]) => key === `${base} ${layer}`)?.[1]
}

function allTaken(): [string, string][] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(TAKEN) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => Array.isArray(each) && typeof each[0] === 'string' && typeof each[1] === 'string') : []
  } catch {
    return []
  }
}
