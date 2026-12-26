// The ownership brush's arithmetic (docs/edit-record.md §4.6): which layer the painted pixels are
// taken from, and the mask they make.

import type { Playback } from './edits.ts'
import { PIECES_VERSION } from './edits.ts'

/** Roles `assign` takes pixels from: what is worn or held, and the hair. */
export const SOURCE_ROLES = new Set(['headwear', 'earwear', 'neckwear', 'topwear', 'bottomwear', 'legwear', 'footwear', 'objects', 'front-hair', 'back-hair'])

/** A layer the painted pixels may be taken from. */
export interface Source {
  layer: string
  role: string
  /** How many of the painted points it draws. */
  count: number
  /** At how many of them it is what one sees: solid, with none of the others solid over it. */
  seen: number
}

/** How opaque (of 255) a layer is where it hides what is behind it. */
const SOLID = 128

/** Reads the atlas: the alpha (0–255) at a whole atlas pixel. */
export type AtlasAlpha = (x: number, y: number) => number

/**
 * The layers that draw something under the painted points (canvas pixels), the one seen at most of
 * them first (one paints what one sees: the back hair behind a whole blouse is not what was meant),
 * then by how many they draw, then the topmost: the brush takes from the first unless told otherwise. A point counts
 * for a layer when the atlas pixel the layer draws there is not clear (§4.6's mapping of a cut to
 * its rectangle). None of `hidden` is seen: what is taken off.
 */
export function rankSources(playback: Playback, points: readonly { x: number, y: number }[], alpha: AtlasAlpha, atlasSize: { width: number, height: number }, hidden: readonly string[] = []): Source[] {
  const pieces = (playback.version ?? 0) >= PIECES_VERSION
  const body = new Set(pieces ? (playback.pieces?.pieces ?? []).filter(piece => piece.kind === 'body').map(piece => piece.id) : [])
  const ranked: (Source & { z: number })[] = []
  /** At each point, the topmost layer solid there. */
  const top: (Source & { z: number })[] = []
  playback.layers.forEach((layer, index) => {
    const { x, y, w, h, atlas } = layer
    if (!SOURCE_ROLES.has(layer.role ?? '') || (pieces && layer.piece && body.has(layer.piece)) || hidden.includes(layer.name)) return
    if (x === undefined || y === undefined || !w || !h || !atlas) return
    const x0 = Math.round(atlas.x * atlasSize.width)
    const y0 = Math.round(atlas.y * atlasSize.height)
    // As the edit program cuts it: the start rounded, then the size.
    const x1 = x0 + Math.round(atlas.w * atlasSize.width)
    const y1 = y0 + Math.round(atlas.h * atlasSize.height)
    const source = { layer: layer.name, role: layer.role!, count: 0, seen: 0, z: layer.z ?? index }
    points.forEach((point, at) => {
      if (point.x < x || point.y < y || point.x >= x + w || point.y >= y + h) return
      const u = x0 + Math.floor((point.x - x) / w * (x1 - x0))
      const v = y0 + Math.floor((point.y - y) / h * (y1 - y0))
      const opacity = alpha(u, v)
      if (opacity > 0) source.count += 1
      if (opacity >= SOLID && source.z >= (top[at]?.z ?? -Infinity)) top[at] = source
    })
    if (source.count > 0) ranked.push(source)
  })
  top.forEach(source => { source.seen += 1 })
  return ranked.sort((a, b) => b.seen - a.seen || b.count - a.count || b.z - a.z).map(({ layer, role, count, seen }) => ({ layer, role, count, seen }))
}

/** The painted points of a mask (alpha ≥ 128, as §4.6 reads one), every `step`th pixel each way. */
export function paintedPoints(mask: { width: number, height: number, data: Uint8ClampedArray }, step = 2): { x: number, y: number }[] {
  const points: { x: number, y: number }[] = []
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      if (mask.data[(y * mask.width + x) * 4 + 3] >= 128) points.push({ x: x + 0.5, y: y + 0.5 })
    }
  }
  return points
}

/** The rectangle that holds every pixel of `image` drawn at all (alpha > 0); null when it is clear all over. */
export function drawnBounds(image: { width: number, height: number, data: Uint8ClampedArray }): { left: number, top: number, right: number, bottom: number } | null {
  let [left, top, right, bottom] = [image.width, image.height, 0, 0]
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (image.data[(y * image.width + x) * 4 + 3] === 0) continue
      left = Math.min(left, x)
      right = Math.max(right, x + 1)
      top = Math.min(top, y)
      bottom = y + 1
    }
  }
  return right > left ? { left, top, right, bottom } : null
}
