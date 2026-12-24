// How each part of her head goes as she turns and nods (docs/format.md §5.8 `turnKeyforms`), put right by hand: at
// each of the four full turns a part is drawn moved and stretched as one from where the import fitted it.

import type { Playback } from './edits.ts'
import { turnKeyformFamily } from '../player/src/head/turnKeyforms.ts'

export const WAYS = ['minus', 'plus', 'up', 'down'] as const
export type Way = (typeof WAYS)[number]
/** Moved by (`x`, `y`) canvas pixels, and so many times as wide and high about its middle. */
export interface Turned { x: number, y: number, wide: number, high: number }
export const AS_FITTED: Turned = { x: 0, y: 0, wide: 1, high: 1 }
/** By family and way, as `face plus`. */
export type Turns = Readonly<Record<string, Turned>>

interface Lattice { box: [number, number, number, number], grid: number, back: number[] }
type Keys = Record<string, Partial<Record<Way, Lattice>>>

export const turnKey = (family: string, way: Way) => `${family} ${way}`
const keysOf = (playback: Playback): Keys => (playback as { turnKeyforms?: Keys }).turnKeyforms ?? {}

type Layer = Playback['layers'][number]

/** The family whose key `layer` turns by, as the player takes it (docs/format.md §5.8); null for none. */
export function familyOf(playback: Playback, layer: Layer): string | null {
  const keys = keysOf(playback)
  const family = turnKeyformFamily(layer as never)
  if (!family || layer.armVariant) return null
  const lock = family === 'front-hair' ? /^front-hair-(\d+)$/.exec(layer.name) : null
  const own = lock ? `front-hair:${lock[1]}` : family.startsWith('eye:') && /iris|irides|lovestruck-heart/.test(layer.role ?? '') ? `iris:${layer.side}` : null
  if (own && keys[own]) return own
  return keys[family] ? family : /^(?:mouth|nose|brow:[LR])$/.test(family) && keys.face ? 'face' : null
}

/** The parts of her head that turn by a key, top to bottom as they are drawn, with the ways each has. */
export function turnsOf(playback: Playback): { family: string, ways: Way[] }[] {
  const keys = keysOf(playback)
  const families = new Set(playback.layers.flatMap(layer => familyOf(playback, layer) ?? []))
  return FAMILIES.flatMap(first => [...families].filter(family => family.split(':')[0] === first).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })))
    .map(family => ({ family, ways: WAYS.filter(way => keys[family][way]) }))
}
const FAMILIES = ['front-hair', 'back-hair', 'headwear', 'ears', 'earwear', 'face', 'brow', 'eye', 'iris', 'nose', 'mouth', 'neck', 'neckwear']

/** How finely a lattice is looked through for where its part is drawn. */
const FINE = 48

/** The box a part is drawn in at the full turn `way`; null where it has no key of it. */
export function turnedBox(playback: Playback, family: string, way: Way, by: Turned = AS_FITTED): { x: number, y: number, w: number, h: number } | null {
  const fitted = keysOf(playback)[family]?.[way]
  if (!fitted) return null
  const own = playback.layers.filter(layer => layer.w && layer.h && familyOf(playback, layer) === family)
  const { box: [x0, y0, x1, y1], grid, back } = turnedBy(fitted, by)
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let v = 0; v <= FINE; v += 1) {
    for (let u = 0; u <= FINE; u += 1) {
      const [gx, gy] = [u / FINE * (grid - 1), v / FINE * (grid - 1)]
      const [i, j] = [Math.min(grid - 2, Math.floor(gx)), Math.min(grid - 2, Math.floor(gy))]
      const mix = (axis: 0 | 1) => {
        const at = (di: number, dj: number) => back[((j + dj) * grid + i + di) * 2 + axis]
        const [s, t] = [gx - i, gy - j]
        return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t
      }
      const [x, y] = [x0 + (x1 - x0) * u / FINE, y0 + (y1 - y0) * v / FINE]
      const [rx, ry] = [x + mix(0), y + mix(1)]
      if (!own.some(layer => rx >= layer.x! && rx <= layer.x! + layer.w! && ry >= layer.y! && ry <= layer.y! + layer.h!)) continue
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  return right > left && bottom > top ? { x: left, y: top, w: right - left, h: bottom - top } : null
}

/** The lattice drawn moved and stretched: each of its points still leads back to where it was at rest. */
export function turnedBy({ box: [x0, y0, x1, y1], grid, back, ...rest }: Lattice, { x, y, wide, high }: Turned): Lattice {
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const across = (at: number) => cx + (at - cx) * wide + x
  const along = (at: number) => cy + (at - cy) * high + y
  return { ...rest, grid, box: [across(x0), along(y0), across(x1), along(y1)], back: back.map((by, index) => {
    const point = index >> 1
    if (index % 2 === 0) { const at = x0 + (x1 - x0) * (point % grid) / (grid - 1); return at + by - across(at) }
    const at = y0 + (y1 - y0) * Math.floor(point / grid) / (grid - 1)
    return at + by - along(at)
  }) }
}

/** `by` with the part drawn in `box` so many times as wide and high about the middle of that box, not of its lattice. */
export function stretched(playback: Playback, family: string, way: Way, by: Turned, box: { x: number, y: number, w: number, h: number }, { wide, high }: Pick<Turned, 'wide' | 'high'>): Partial<Turned> {
  const fitted = keysOf(playback)[family]?.[way]
  if (!fitted) return { wide, high }
  const { box: [x0, y0, x1, y1] } = fitted
  const stay = (middle: number, lattice: number, by: number, times: number) => Math.round((by + (1 - times) * (middle - lattice - by)) * 10) / 10
  return { wide, high, x: stay(box.x + box.w / 2, (x0 + x1) / 2, by.x, wide / by.wide), y: stay(box.y + box.h / 2, (y0 + y1) / 2, by.y, high / by.high) }
}

export function withTurns(playback: Playback, put: Turns): Playback {
  const keys = Object.fromEntries(Object.entries(keysOf(playback)).map(([family, key]) => [family, Object.fromEntries(Object.entries(key).map(([way, lattice]) => {
    const by = put[turnKey(family, way as Way)]
    return [way, by && lattice ? turnedBy(lattice, by) : lattice]
  }))]))
  return { ...playback, turnKeyforms: keys } as Playback
}
