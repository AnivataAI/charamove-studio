// The mark a LivLiv character's file asks for, put on a picture as LivLiv puts it on a video: the logo in the corner,
// its eye blinking by the picture's own time.

import type { Context } from '../animate/backdrops.ts'
import type { About } from './about.ts'
import { pngOf } from '../png.ts'
import { madeOf } from './made.ts'

export type Brand = typeof import('@livliv-dev/player/runtime')['brand']

export const brand = async (): Promise<Brand> => (await import('@livliv-dev/player/runtime')).brand

/** Shared mark identity for native LivLiv and converted figures so multi-cast never double-paints the same full-frame mark. */
export const signKeyOf = ({ kind, text, center }: About['watermark']): string =>
  kind === 'livliv' ? (center ? 'livliv:center' : 'livliv:corner') : kind === 'text' ? `text:${text}` : kind

/** Over the whole of `context`'s canvas; `scale`: its pixels to one of the picture's own. A `part` cut out of the frame has the middle's in it already, and would have it over her mouth. */
export function signOn(brand: Brand, context: Context, { kind, text, center }: About['watermark'], time: number, scale: number, part = false): void {
  if (kind === 'none' || kind === 'other') return
  const { width, height } = context.canvas
  const into = context as CanvasRenderingContext2D
  const top = height > width
  into.save()
  into.setTransform(1, 0, 0, 1, 0, 0)
  into.globalAlpha = 1
  if (kind === 'text') brand.drawMarkText(into, width, height, text!, scale, top)
  else if (center && !part) brand.drawWatermark(into, width, height, time * 1000, scale, top)
  else brand.drawCornerLogo(into, width, height, time * 1000, scale, top)
  into.restore()
}

/** The side of a picture at which the mark is as large as LivLiv draws it, pixels: that of a video. */
const FULL = 1920

/** `png` with the mark on it that the figure of `playback` was asked for; as it is when none was. */
export async function signed(playback: object, png: Uint8Array): Promise<Uint8Array> {
  const watermark = madeOf(playback)?.about.watermark ?? { kind: 'none' as const, center: false }
  if (watermark.kind === 'none') return png
  const [mark, picture] = await Promise.all([brand(), createImageBitmap(new Blob([png.slice()], { type: 'image/png' }))])
  const { width, height } = picture
  const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
  context.drawImage(picture, 0, 0)
  picture.close()
  signOn(mark, context, watermark, 0, Math.max(width, height) / FULL)
  return pngOf(context.canvas)
}
