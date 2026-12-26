// Pictures of single pieces, cut from a package's atlas and drawn where they sit on the figure: what
// the lists show, where a piece is on the figure, and the colour it is mostly in.

import type { Rgb } from './colour'
import type { Playback } from './edits'
import { mainColour } from './colour'
import { drawnBounds } from './ownership'

/** How wide the square a piece's drawn part is looked for in is. */
const SCAN = 256
/** How many atlases are kept decoded: the figure's, and one more that pieces are taken from. Each can be hundreds of megabytes. */
const ATLASES = 2

interface Cut { x: number, y: number, w: number, h: number }
interface Placed { name: string, x?: number, y?: number, w?: number, h?: number, atlas?: Cut }

/** What is known of a piece from its pixels. */
export interface Look {
  /** Where it is drawn on the figure, canvas pixels. */
  box: { x: number, y: number, w: number, h: number }
  colour: Rgb
}

interface Atlas { url: string, image: Promise<HTMLImageElement>, looks: Map<string, Promise<Look | null>> }

/** The atlases in use, the last used last. */
let atlases: Atlas[] = []

function atlasOf(url: string): Atlas {
  let atlas = atlases.find(each => each.url === url)
  if (!atlas) {
    const loading = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('atlas'))
      image.src = url
    })
    loading.catch(() => { atlases = atlases.filter(each => each.url !== url) })
    atlas = { url, image: loading, looks: new Map() }
  }
  atlases = [...atlases.filter(each => each !== atlas), atlas].slice(-ATLASES)
  return atlas
}

function placed(playback: Playback, layers: readonly string[]): Placed[] {
  return (playback.layers as Placed[]).filter(layer => layers.includes(layer.name) && layer.atlas && layer.w && layer.h)
}

/** Draws `parts` with the figure's point (`x`, `y`) in the middle of a square `size` wide. */
function draw(to: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, image: HTMLImageElement, parts: readonly Placed[], size: number, scale: number, x: number, y: number) {
  to.clearRect(0, 0, size, size)
  for (const part of parts) {
    const cut = part.atlas!
    to.drawImage(
      image,
      cut.x * image.naturalWidth, cut.y * image.naturalHeight, cut.w * image.naturalWidth, cut.h * image.naturalHeight,
      size / 2 + ((part.x ?? 0) - x) * scale, size / 2 + ((part.y ?? 0) - y) * scale,
      part.w! * scale, part.h! * scale,
    )
  }
}

/** Where a piece is on the figure and its colour; null when nothing of it is drawn. */
export function lookOf(playback: Playback, atlasUrl: string, layers: readonly string[]): Promise<Look | null> {
  const atlas = atlasOf(atlasUrl)
  const key = layers.join('\n')
  const known = atlas.looks.get(key)
  if (known) return known
  const looking = atlas.image.then(image => {
    const parts = placed(playback, layers)
    const context = new OffscreenCanvas(SCAN, SCAN).getContext('2d', { willReadFrequently: true })
    if (parts.length === 0 || !context) return null
    const left = Math.min(...parts.map(part => part.x ?? 0))
    const top = Math.min(...parts.map(part => part.y ?? 0))
    const right = Math.max(...parts.map(part => (part.x ?? 0) + part.w!))
    const bottom = Math.max(...parts.map(part => (part.y ?? 0) + part.h!))
    // A piece split off a garment keeps the garment's whole rectangle: find what is drawn in it, small.
    const [x, y] = [(left + right) / 2, (top + bottom) / 2]
    const scale = SCAN / Math.max(right - left, bottom - top)
    draw(context, image, parts, SCAN, scale, x, y)
    const seen = context.getImageData(0, 0, SCAN, SCAN)
    // Too fine to show at that size: the whole rectangle, as it is.
    const drawn = drawnBounds(seen)
    const box = drawn
      ? { x: x + (drawn.left - SCAN / 2) / scale, y: y + (drawn.top - SCAN / 2) / scale, w: (drawn.right - drawn.left) / scale, h: (drawn.bottom - drawn.top) / scale }
      : { x: left, y: top, w: right - left, h: bottom - top }
    return { box, colour: mainColour(seen) }
  })
  atlas.looks.set(key, looking)
  return looking
}

/** Draws a piece, fitted, on `canvas` as a square of `size` CSS pixels. */
export async function paintPiece(canvas: HTMLCanvasElement, playback: Playback, atlasUrl: string, layers: readonly string[], size: number, gone: () => boolean): Promise<ImageData | null> {
  const [image, look] = await Promise.all([atlasOf(atlasUrl).image, lookOf(playback, atlasUrl, layers)])
  if (gone() || !look) return null
  const wide = Math.round(size * (window.devicePixelRatio || 1))
  canvas.width = wide
  canvas.height = wide
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const { x, y, w, h } = look.box
  if (!context) return null
  draw(context, image, placed(playback, layers), wide, wide / Math.max(w, h), x + w / 2, y + h / 2)
  return context.getImageData(0, 0, wide, wide)
}

/** The whole picture `layer` has in the package, as large as `size`: a URL of it; an empty one for a layer that has none. */
export async function layerPicture(playback: Playback, atlasUrl: string, layer: string, size: { width: number, height: number }): Promise<string> {
  const image = await atlasOf(atlasUrl).image
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const [part] = placed(playback, [layer])
  if (!part) return ''
  const { x, y, w, h } = part.atlas!
  canvas.getContext('2d')!.drawImage(image, x * image.naturalWidth, y * image.naturalHeight, w * image.naturalWidth, h * image.naturalHeight, 0, 0, size.width, size.height)
  return canvas.toDataURL('image/png')
}

/** How fine a piece's shape is read for its bones: points along its longer side. */
const FINE = 96

/** Points of the figure a piece is drawn on, evenly over it, canvas pixels. */
export async function pointsOf(playback: Playback, atlasUrl: string, layers: readonly string[]): Promise<[number, number][]> {
  const [image, look] = await Promise.all([atlasOf(atlasUrl).image, lookOf(playback, atlasUrl, layers)])
  const context = new OffscreenCanvas(FINE, FINE).getContext('2d', { willReadFrequently: true })
  if (!look || !context) return []
  const { x, y, w, h } = look.box
  const scale = FINE / Math.max(w, h)
  draw(context, image, placed(playback, layers), FINE, scale, x + w / 2, y + h / 2)
  const { data } = context.getImageData(0, 0, FINE, FINE)
  const points: [number, number][] = []
  for (let at = 0; at < FINE * FINE; at++) {
    if (data[at * 4 + 3] >= 128) points.push([x + w / 2 + (at % FINE + 0.5 - FINE / 2) / scale, y + h / 2 + (Math.floor(at / FINE) + 0.5 - FINE / 2) / scale])
  }
  return points
}
