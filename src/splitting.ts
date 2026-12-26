// What was painted, or marked, on the figure cut out of the layer it is drawn in (docs/edit-record.md §4.6): by the
// brush (./Brush.tsx) or an AI (animate/agentFigure.ts).

import type { Playback } from './edits.ts'
import type { StudioHost } from './host.ts'
import type { Source } from './ownership.ts'
import type { Stroke } from './strokes.ts'
import { paintedPoints, rankSources } from './ownership.ts'
import { cutMask, drawnMask } from './strokes.ts'

/** Shapes one after another: a brush's stroke where there is a `radius`, else what `points` go round. */
export type Area = readonly { points: readonly [number, number][], radius?: number, erase?: boolean }[]

/** What is cut out: the pixels of layer `from` under the kept image `mask` at (`x`, `y`). */
export interface Cut { from: string, mask: string, x: number, y: number }

/** The package canvas's size (`exact`), and in whole pixels (the mask's). */
export function maskSize(playback: Playback): { width: number, height: number, exact: { width: number, height: number } } {
  const canvas = (playback as { pixelCanvas?: { width: number, height: number } }).pixelCanvas
  const exact = { width: canvas?.width ?? 1, height: canvas?.height ?? 1 }
  return { width: Math.ceil(exact.width), height: Math.ceil(exact.height), exact }
}

/** The mask `area` makes on `playback`'s canvas. */
export const maskOfArea = (area: Area, playback: Playback): ImageData => drawnMask(area.map(({ points, radius, erase = false }): Stroke => ({ points, erase, radius: radius ?? 0, filled: radius === undefined })), maskSize(playback))

export async function atlasPixels(atlasUrl: string): Promise<ImageData> {
  const bitmap = await createImageBitmap(await (await fetch(atlasUrl)).blob(), { premultiplyAlpha: 'none' })
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  return context.getImageData(0, 0, context.canvas.width, context.canvas.height)
}

/** The layers `mask` may be cut out of, the one that is seen there first; none of `hidden`, what is taken off. */
export const sourcesUnder = (playback: Playback, mask: ImageData, atlas: ImageData, hidden: readonly string[] = []): Source[] =>
  rankSources(playback, paintedPoints(mask), (x, y) => atlas.data[(y * atlas.width + x) * 4 + 3] ?? 0, atlas, hidden)

/** Keeps `mask` as the picture a step names; null when nothing is painted. */
export async function keepMask(host: StudioHost, mask: ImageData): Promise<Omit<Cut, 'from'> | null> {
  const cut = await cutMask(mask)
  if (!cut) return null
  const { image, left, top } = await host.keepPicture(cut.png)
  return { mask: image.hash, x: cut.x + left, y: cut.y + top }
}
