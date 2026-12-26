// Where what is marked on the figure is seen now: she sways as she stands, and what is known of a piece
// is where the package has it at rest.

import type { Anime25DStage } from '@myriad-you/figure-player'
import type { Point } from './skeleton'
import { carryRestPoint } from '../player/src/mesh/carryRestPoint.ts'

/** What of the stage tells where she is drawn. */
export type Seeing = Pick<Anime25DStage<never>, 'inspect'>

export interface Box { x: number, y: number, w: number, h: number }

/** The layers of `names` as they are drawn now; none while none of them is. */
export interface Drawn {
  layers: readonly { rest: Float32Array, placed: Float32Array, indices: Uint16Array }[]
  /** Where what is placed at a point is drawn: she leans. */
  draw: (point: { x: number, y: number }) => { x: number, y: number }
}

export function drawnNow(stage: Seeing, names: readonly string[]): Drawn | null {
  const { layers, draw } = stage.inspect()
  // The player draws a pair that is one layer as two, each called after it (accessoryComponents.ts).
  const pairs = names.filter(name => !layers.some(layer => layer.name === name)).flatMap(name => [`${name}-L`, `${name}-R`])
  const own = layers.filter(({ name, indices }) => (names.includes(name) || pairs.includes(name)) && indices.length > 0)
  return own.length > 0 ? { layers: own, draw } : null
}

/** Where `point`, given as she rests, is drawn: with the layer it is on, or the nearest. */
export function pointNow({ layers, draw }: Drawn, [x, y]: Point): Point {
  // Off the layer's own bounds it is as far off as it was: a mesh says little of what is far from it.
  const by = layers.map(layer => {
    const [left, top, right, bottom] = boundsOf(layer.rest)
    const near = [Math.min(right, Math.max(left, x)), Math.min(bottom, Math.max(top, y))]
    return { layer, near, off: Math.hypot(x - near[0], y - near[1]) }
  })
  const { layer, near } = by.reduce((best, each) => (each.off < best.off ? each : best))
  const at = draw(carryRestPoint(layer.rest, layer.indices, layer.placed, near[0], near[1]))
  return [at.x + x - near[0], at.y + y - near[1]]
}

/** Where `box`, given as she rests, is: moved, and made wider or narrower, as what is in it is. */
export function boxNow({ layers, draw }: Drawn, box: Box): Box {
  let was = [Infinity, Infinity, -Infinity, -Infinity]
  let now = was
  const grown = ([left, top, right, bottom]: number[], x: number, y: number) => [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)]
  for (const { rest, placed } of layers) {
    for (let index = 0; index < rest.length; index += 2) {
      const at = draw({ x: placed[index], y: placed[index + 1] })
      was = grown(was, rest[index], rest[index + 1])
      now = grown(now, at.x, at.y)
    }
  }
  const [wide, high] = [(now[2] - now[0]) / (was[2] - was[0] || 1), (now[3] - now[1]) / (was[3] - was[1] || 1)]
  return { x: now[0] + (box.x - was[0]) * wide, y: now[1] + (box.y - was[1]) * high, w: box.w * wide, h: box.h * high }
}

function boundsOf(points: Float32Array): number[] {
  let bounds = [Infinity, Infinity, -Infinity, -Infinity]
  for (let index = 0; index < points.length; index += 2) {
    const [x, y] = [points[index], points[index + 1]]
    bounds = [Math.min(bounds[0], x), Math.min(bounds[1], y), Math.max(bounds[2], x), Math.max(bounds[3], y)]
  }
  return bounds
}
