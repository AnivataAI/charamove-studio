// Whose an arm's sleeve is: the garment that changes colour with it. No package says, so it is the one of that side,
// or of both, that is of the sleeve's colour and could have sleeves.

import type { Rgb } from './colour'
import type { PieceRow, Playback } from './edits'
import { PIECES_VERSION } from './edits.ts'

/** Words of a piece's id that say it has no sleeves: a part of a garment, or a garment that ends at the shoulder. */
const SLEEVELESS = new Set(['collar', 'lapel', 'hood', 'cape', 'peplum', 'skirt', 'ruffle', 'frill', 'hem', 'belt', 'sash', 'obi', 'apron', 'vest', 'waistcoat', 'bib', 'corset', 'bustier', 'camisole', 'tank', 'pocket', 'placket', 'button', 'buttons', 'trim'])

/**
 * How far apart (CIELAB, lightness counted by half) a sleeve's colour and its garment's are at most. Those of one
 * garment are within 8 on the figures tried, a cardigan's sleeve and the white collar over it 16 and more apart.
 */
const APART = 12

/** The garments of `rows` that could have sleeves. */
export function sleevedRows(playback: Playback, rows: readonly PieceRow[]): PieceRow[] {
  if ((playback.version ?? 0) < PIECES_VERSION) return []
  const kinds = new Map((playback.pieces?.pieces ?? []).map(piece => [piece.id, piece.kind]))
  return rows.filter(({ target, role, holdsSkin }) => role === 'topwear' && !holdsSkin && (kinds.get(target) ?? 'garment') === 'garment'
    && !target.replace(/^[a-z]+:|@[lr]$/g, '').split('-').some(word => SLEEVELESS.has(word)))
}

type Lab = readonly [number, number, number]

function labOf([r, g, b]: Rgb): Lab {
  const [lr, lg, lb] = [r, g, b].map(value => (value <= 10.31475 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4))
  const bent = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116)
  const x = bent((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047)
  const y = bent(0.2126 * lr + 0.7152 * lg + 0.0722 * lb)
  const z = bent((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function apart(a: Rgb, b: Rgb): number {
  const [from, to] = [labOf(a), labOf(b)]
  return Math.hypot((from[0] - to[0]) / 2, from[1] - to[1], from[2] - to[2])
}

export interface Garment {
  target: string
  /** The side of the picture it is on (`@l`, `@r`); none, it is on both. */
  side?: 'L' | 'R'
  /** Absent when nothing of it is drawn. */
  colour?: Rgb
}

/** The side a piece is of by its id. */
export function sideOf(target: string): 'L' | 'R' | undefined {
  return target.endsWith('@l') ? 'L' : target.endsWith('@r') ? 'R' : undefined
}

/** Which of `garments` a sleeve of `colour` on the arm of `side` is of; undefined when it is none's. */
export function ownerOf(side: 'L' | 'R', colour: Rgb, garments: readonly Garment[]): string | undefined {
  const near = garments.flatMap(garment => {
    const by = garment.colour && (garment.side ?? side) === side ? apart(colour, garment.colour) : Infinity
    return by <= APART ? [{ garment, by }] : []
  })
  // One of that arm's own side before one of both.
  near.sort((a, b) => Number(b.garment.side !== undefined) - Number(a.garment.side !== undefined) || a.by - b.by)
  return near[0]?.garment.target
}

/** The middle colour of the pixels of `data` (RGBA) that are drawn, and in `mask` when there is one; undefined when there are none. */
export function middleColour(data: Uint8ClampedArray, mask?: Uint8Array): Rgb | undefined {
  const counts = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]
  let all = 0
  for (let at = 0; at * 4 < data.length; at += 1) {
    if (data[at * 4 + 3] < 128 || (mask && !mask[at])) continue
    all += 1
    for (let channel = 0; channel < 3; channel += 1) counts[channel][data[at * 4 + channel]] += 1
  }
  if (all === 0) return undefined
  return counts.map(count => {
    let seen = 0
    return count.findIndex(each => (seen += each) * 2 >= all)
  }) as Rgb
}
