// The turned head of a figure of ours as LivLiv keeps it: ours says for each point of the turned drawing where it was at
// rest, LivLiv's for each point at rest how far it goes. ./turns.ts does it the other way.

import type { KeyformFile } from '@livliv-dev/player/runtime'
import type { Anime25DTurnKey, Anime25DTurnKeyforms, Anime25DTurnLattice } from '@charamove/player/internals'
import { FULL_TURN } from './turns.ts'

/** What one step of a LivLiv lattice is worth, canvas pixels. */
const UNIT = 0.1
const FARTHEST = 32_000

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

/** How far back from (x, y) of the turned drawing the same point was at rest. */
function backAt({ box: [x0, y0, x1, y1], grid, back }: Anime25DTurnLattice, x: number, y: number): [number, number] {
  const u = clamp((x - x0) / Math.max(1e-6, x1 - x0), 0, 1) * (grid - 1)
  const v = clamp((y - y0) / Math.max(1e-6, y1 - y0), 0, 1) * (grid - 1)
  const [i, j] = [Math.min(grid - 2, Math.floor(u)), Math.min(grid - 2, Math.floor(v))]
  const [fx, fy] = [u - i, v - j]
  const along = (axis: 0 | 1) => {
    const at = (column: number, row: number) => back[(row * grid + column) * 2 + axis]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  return [along(0), along(1)]
}

/** `lattice` the other way round, on LivLiv's own grid over the whole canvas. */
function forward(lattice: Anime25DTurnLattice, cols: number, rows: number, cell: number): string {
  const [x0, y0, x1, y1] = lattice.box
  const [roomX, roomY] = [(x1 - x0) * 0.25, (y1 - y0) * 0.25]
  const moved = new Int16Array(cols * rows * 2)
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < cols; column += 1) {
      const [restX, restY] = [column * cell, row * cell]
      // Where it is once turned: the point whose way back ends here, nearer with each step.
      let [x, y] = [clamp(restX, x0 - roomX, x1 + roomX), clamp(restY, y0 - roomY, y1 + roomY)]
      for (let step = 0; step < 6; step += 1) {
        const [backX, backY] = backAt(lattice, x, y)
        x = x * 0.25 + (restX - backX) * 0.75
        y = y * 0.25 + (restY - backY) * 0.75
      }
      const at = (row * cols + column) * 2
      moved[at] = clamp(Math.round((x - restX) / UNIT), -FARTHEST, FARTHEST)
      moved[at + 1] = clamp(Math.round((y - restY) / UNIT), -FARTHEST, FARTHEST)
    }
  }
  const bytes = new Uint8Array(moved.buffer)
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

/** Null when the figure has no turned head of its own. `behind`: the layers of her back hair, which turns its own way. */
export function keyformsOf(turns: Anime25DTurnKeyforms | undefined, width: number, height: number, behind: readonly string[]): KeyformFile | null {
  const [front, back] = [turns?.['front-hair'], turns?.['back-hair']]
  const parts = { head: turns?.face, hair: front ?? back, ...(front && back && Object.fromEntries(behind.map(id => [id, back]))) }
  const cell = Math.max(16, Math.ceil(Math.max(width, height) / 64))
  const [cols, rows] = [Math.ceil(width / cell) + 1, Math.ceil(height / cell) + 1]
  const keys = ([['angleX', FULL_TURN, 'plus'], ['angleX', -FULL_TURN, 'minus'], ['angleY', FULL_TURN, 'up'], ['angleY', -FULL_TURN, 'down']] as const).flatMap(([param, value, way]) => {
    // A nod is kept with both its ends, or it would snap at the middle.
    const has = (part?: Anime25DTurnKey) => (param === 'angleX' || (part?.up && part.down) ? part?.[way] : undefined)
    const fields = Object.fromEntries(Object.entries(parts).flatMap(([name, part]) => {
      const lattice = has(part)
      return lattice ? [[name, forward(lattice, cols, rows, cell)]] : []
    }))
    return Object.keys(fields).length > 0 ? [{ param, value, fields }] : []
  })
  return keys.length > 0 ? { version: 1, cell, cols, rows, units: UNIT, turn: 1, nod: 1, keys } : null
}
