// A layer's picture taken out to be drawn over in another program, and put back (docs/edit-record.md §4.9).

import type { Change, PieceRow, Playback, Redrawn } from './edits'
import type { StudioHost } from './host'
import { copy } from './copy'
import { AT_REST } from './looking'
import { layerWord, rowName } from './names'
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
  return row.layers.length === 1 ? rowName(row) : `${rowName(row)} ${layerWord(row, row.layers.indexOf(layer))}`
}

/** The other pieces `layer` holds part of on the ground: while there is one it is not drawn over (`holds-pieces`). */
export function heldIn(playback: Playback, layer: string): string[] {
  const found = playback.layers.find(each => each.name === layer)
  return [...new Set(found?.pieceRegions?.map(region => region.piece))]
}

/** A layer to take out: `drawn` when its picture is the ground's, drawn over; `name`: its file's. */
export interface Out {
  layer: string
  drawn: Redrawn | undefined
  name: string
}

/**
 * Writes the picture of each of `outs` into `dir`, and beside each one of the same size of all of her there, to
 * draw by. `onWritten` is told where the two are as soon as they are: a later one may fail.
 */
export async function takeLayers(host: StudioHost, ground: Ground, outs: readonly Out[], dir: string, onWritten: (layer: string, path: string, guide: string) => void): Promise<void> {
  const { width, height } = (ground.manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }).pixelCanvas
  const figure = await drawFigure(ground.manifest, ground.atlasUrl, AT_REST)
  const [across, down] = [figure.width / width, figure.height / height]
  for (const { layer, drawn, name } of outs) {
    const taken = await host.takeLayer(ground.id, layer, drawn ?? null, dir, name)
    const cut = document.createElement('canvas')
    cut.width = taken.width
    cut.height = taken.height
    cut.getContext('2d')!.drawImage(figure, taken.x * across, taken.y * down, taken.w * across, taken.h * down, 0, 0, cut.width, cut.height)
    onWritten(layer, taken.path, await host.exportPicture(dir, copy.redrawGuide(name), pngOf(cut)))
  }
}

/** `change` with `layer` drawn over, or as the package has it. */
export function withLayer(change: Change | undefined, layer: string, drawn: Redrawn | undefined): Change {
  const { [layer]: _, ...others } = change?.redrawn ?? {}
  const redrawn = drawn ? { ...others, [layer]: drawn } : others
  return { ...change, redrawn: Object.keys(redrawn).length > 0 ? redrawn : undefined }
}
