// A layer's picture taken out to be drawn over in another program, and put back (docs/edit-record.md §4.9).

import type { Change, PieceRow, Redrawn } from './edits'
import type { StudioHost } from './host'
import { copy } from './copy'
import { AT_REST } from './looking'
import { rowName } from './names'
import { pngOf } from './png'
import { drawFigure } from './still'

/** A layer as it is told on the screen: its piece's name, and which it is when there are several. */
export function layerName(row: PieceRow, layer: string): string {
  return row.layers.length === 1 ? rowName(row) : `${rowName(row)} ${copy.layerOf(row.layers.indexOf(layer) + 1)}`
}

/**
 * Writes the layer's picture into `dir`, and beside it one of the same size of all of her there as she is
 * drawn now (`shown`), to draw by. Gives where the first was written.
 */
export async function takeLayer(host: StudioHost, base: string, layer: string, shown: { manifest: Record<string, unknown>, atlasUrl: string }, dir: string, name: string): Promise<string> {
  const taken = await host.takeLayer(base, layer, dir, name)
  const { width, height } = (shown.manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }).pixelCanvas
  const figure = await drawFigure(shown.manifest, shown.atlasUrl, AT_REST)
  const [across, down] = [figure.width / width, figure.height / height]
  const cut = document.createElement('canvas')
  cut.width = taken.width
  cut.height = taken.height
  cut.getContext('2d')!.drawImage(figure, taken.x * across, taken.y * down, taken.w * across, taken.h * down, 0, 0, cut.width, cut.height)
  await host.exportPicture(dir, copy.redrawGuide(name), pngOf(cut))
  return taken.path
}

/** `change` with `layer` drawn over, or as the package has it. */
export function withLayer(change: Change | undefined, layer: string, drawn: Redrawn | undefined): Change {
  const { [layer]: _, ...others } = change?.redrawn ?? {}
  const redrawn = drawn ? { ...others, [layer]: drawn } : others
  return { ...change, redrawn: Object.keys(redrawn).length > 0 ? redrawn : undefined }
}
