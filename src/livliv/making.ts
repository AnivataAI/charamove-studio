// The long part of making a figure of a LivLiv character, which ./making.worker.ts does off the page's own thread: its
// pictures unpacked and laid as they lie on the canvas, ./convert.ts, and the atlas packed.

import type { Lost } from './made.ts'
import type { LivlivLayer, LivlivModel } from './model.ts'
import type { Picture } from './picture.ts'
import type { Measure, Moved } from './turns.ts'
import { convert } from './convert.ts'

/** The most its pictures may come to as they lie on the canvas, pixels: a quarter of a gigabyte. */
const MOST_PIXELS = 64 * 1024 * 1024
/** The most a drawn eye or mouth may be, pixels: each is worked over many times. They are some 150 a side. */
const MOST_PATCH = 1024 * 1024

export interface Asked {
  model: LivlivModel
  /** The pictures its layers are drawn from, by path. */
  files: ReadonlyMap<string, Blob>
  /** Where its meshes go in each of POSES (./turns.ts), by poseKey. */
  poses: ReadonlyMap<string, Moved[]>
}

export interface Done {
  playback: Record<string, unknown>
  /** A PNG. */
  atlas: Uint8Array
  size: { width: number, height: number }
  lost: Lost
}

export const poseKey = (angleX: number, angleY: number) => `${angleX} ${angleY}`

/** Every picture `layer` is drawn from. */
export const pathsOf = (layer: LivlivLayer) => [layer.texture, ...layer.frames, ...[layer.mask, layer.talk].filter(path => path !== undefined)]

/** Throws when it is more than a figure is made of. */
export function refuseLarge({ layers }: LivlivModel): void {
  const all = layers.reduce((sum, layer) => sum + layer.w * layer.h * pathsOf(layer).length, 0)
  if (all > MOST_PIXELS || layers.some(({ role, w, h }) => /^(?:eye|lid)_|^mouth$/.test(role) && w * h > MOST_PATCH)) throw new Error('livliv-figure-large')
}

export async function make({ model, files, poses }: Asked): Promise<Done> {
  refuseLarge(model)
  const pictures = new Map<string, Picture>()
  const key = (layer: LivlivLayer, path: string) => `${layer.id}\n${path}`
  for (const layer of model.layers) for (const path of pathsOf(layer)) if (!pictures.has(key(layer, path))) pictures.set(key(layer, path), await laid(files, layer, path))
  const measure: Measure = (angleX, angleY) => poses.get(poseKey(angleX, angleY))!
  const { playback, atlas, lost } = convert(model, (layer, path) => pictures.get(key(layer, path))!, measure)
  return { playback, atlas: await packed(atlas), size: { width: atlas.width, height: atlas.height }, lost }
}

/** `layer`'s picture at `path`, as it lies on the canvas. */
export async function laid(files: Asked['files'], { whole, x, y, w, h }: Pick<LivlivLayer, 'whole' | 'x' | 'y' | 'w' | 'h'>, path: string): Promise<Picture> {
  const picture = await createImageBitmap(files.get(path) ?? new Blob()).catch(cause => { throw new Error('livliv-broken', { cause }) })
  const context = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, whole.x - x, whole.y - y, whole.w, whole.h)
  picture.close()
  return { width: w, height: h, data: context.getImageData(0, 0, w, h).data as Uint8ClampedArray }
}

/** `picture` as a PNG's bytes. */
async function packed({ width, height, data }: Picture): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
}
