// The head's turn as LivLiv's own player draws it, kept as turn keys (docs/format.md §5.8): where each part of the
// character is at the full turn and the full nod is read off that player's meshes, and written the other way round, from
// the turned drawing back to the one at rest.

/** A layer's mesh in one pose: its points at rest and as drawn, canvas pixels, and its triangles. */
export interface Moved { id: string, rest: Float32Array, out: Float32Array, tri: Uint32Array }
/** Every layer's mesh with the head turned and nodded, degrees, and nothing else moving. */
export type Measure = (angleX: number, angleY: number) => Moved[]

export interface Lattice { box: [number, number, number, number], grid: number, back: number[] }
export interface TurnKey { plus: Lattice, minus: Lattice, up: Lattice, down: Lattice }
export const FULL_TURN = 30
/** The turns that are measured: to each side, and up and down. */
export const POSES = [[FULL_TURN, 0], [-FULL_TURN, 0], [0, FULL_TURN], [0, -FULL_TURN]] as const

const hundredth = (value: number) => Math.round(value * 100) / 100

/** How stiff a lattice is against bending and against stretching, beside what one mesh point pulls. */
const BENDS = 0.05
const STRETCHES = 0.002

/**
 * The lattice nearest to where the points of `meshes` went (those `inside`, each weighing what `weigh` says), even
 * between them and going on evenly past them. LivLiv's turn folds the far side of a part over itself; read triangle by
 * triangle that would leave steps in the lattice, and tears in the drawing.
 */
function latticeOf(meshes: readonly Moved[], grid: number, inside?: (x: number, y: number) => boolean, weigh?: Weigh): Lattice | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  const points: number[] = []
  for (const { id, rest, out } of meshes) {
    for (let at = 0; at < out.length; at += 2) {
      if (inside && !inside(rest[at], rest[at + 1])) continue
      const weight = weigh ? weigh(id, rest[at], rest[at + 1]) : 1
      if (!(weight > 0)) continue
      points.push(out[at], out[at + 1], rest[at] - out[at], rest[at + 1] - out[at + 1], weight)
      x0 = Math.min(x0, out[at])
      x1 = Math.max(x1, out[at])
      y0 = Math.min(y0, out[at + 1])
      y1 = Math.max(y1, out[at + 1])
    }
  }
  if (!(x1 > x0 && y1 > y0)) return null
  const count = points.length / 5
  const nodes = grid * grid
  // Where each point lies in the lattice: its cell's first corner, and its share of the four.
  const cell = new Int32Array(count)
  const share = new Float64Array(count * 4)
  const pull = new Float64Array(count)
  for (let one = 0; one < count; one += 1) {
    const u = Math.min(grid - 1, Math.max(0, (points[one * 5] - x0) / (x1 - x0) * (grid - 1)))
    const v = Math.min(grid - 1, Math.max(0, (points[one * 5 + 1] - y0) / (y1 - y0) * (grid - 1)))
    const [i, j] = [Math.min(grid - 2, Math.floor(u)), Math.min(grid - 2, Math.floor(v))]
    cell[one] = j * grid + i
    share.set([(1 - u + i) * (1 - v + j), (u - i) * (1 - v + j), (1 - u + i) * (v - j), (u - i) * (v - j)], one * 4)
    pull[one] = points[one * 5 + 4]
  }
  const corners = [0, 1, grid, grid + 1]
  // The normal equations, applied: what the points pull, and what bending and stretching push back.
  const apply = (from: Float64Array, to: Float64Array) => {
    to.fill(0)
    for (let one = 0; one < count; one += 1) {
      let value = 0
      for (let corner = 0; corner < 4; corner += 1) value += share[one * 4 + corner] * from[cell[one] + corners[corner]]
      for (let corner = 0; corner < 4; corner += 1) to[cell[one] + corners[corner]] += pull[one] * share[one * 4 + corner] * value
    }
    for (const [step, across] of [[1, true], [grid, false]] as const) {
      for (let node = 0; node < nodes; node += 1) {
        const along = across ? node % grid : Math.floor(node / grid)
        if (along + 1 < grid) {
          const slope = STRETCHES * (from[node + step] - from[node])
          to[node + step] += slope
          to[node] -= slope
        }
        if (along > 0 && along + 1 < grid) {
          const bend = BENDS * (from[node - step] - 2 * from[node] + from[node + step])
          to[node - step] += bend
          to[node] -= 2 * bend
          to[node + step] += bend
        }
      }
    }
  }
  const back = new Array<number>(nodes * 2)
  for (const axis of [0, 1]) {
    const wanted = new Float64Array(nodes)
    for (let one = 0; one < count; one += 1) {
      for (let corner = 0; corner < 4; corner += 1) wanted[cell[one] + corners[corner]] += pull[one] * share[one * 4 + corner] * points[one * 5 + 2 + axis]
    }
    const solved = conjugate(apply, wanted)
    for (let node = 0; node < nodes; node += 1) back[node * 2 + axis] = hundredth(solved[node])
  }
  return { box: [x0, y0, x1, y1].map(hundredth) as Lattice['box'], grid, back }
}

/** Solves apply(x) = wanted, `apply` symmetric and positive, by conjugate gradients. */
function conjugate(apply: (from: Float64Array, to: Float64Array) => void, wanted: Float64Array): Float64Array {
  const dot = (a: Float64Array, b: Float64Array) => a.reduce((sum, value, at) => sum + value * b[at], 0)
  const x = new Float64Array(wanted.length)
  const left = wanted.slice()
  const way = wanted.slice()
  const applied = new Float64Array(wanted.length)
  let now = dot(left, left)
  const enough = now * 1e-12
  for (let step = 0; step < 800 && now > enough; step += 1) {
    apply(way, applied)
    const length = now / dot(way, applied)
    for (let at = 0; at < x.length; at += 1) {
      x[at] += length * way[at]
      left[at] -= length * applied[at]
    }
    const next = dot(left, left)
    for (let at = 0; at < x.length; at += 1) way[at] = left[at] + next / now * way[at]
    now = next
  }
  return x
}

/** How much a layer's mesh point counts, at rest at (x, y). */
export type Weigh = (id: string, x: number, y: number) => number
export interface Family { name: string, layers: string[], grid: number, inside?: (x: number, y: number) => boolean }

/** The turn keys of `families`, each of the LivLiv layers named. */
export function turnKeysOf(measure: Measure, families: readonly Family[], weigh?: Weigh): Record<string, TurnKey> {
  const [turned, back, raised, lowered] = POSES.map(([x, y]) => measure(x, y))
  const poses = { plus: turned, minus: back, up: raised, down: lowered }
  const keys: Record<string, TurnKey> = {}
  for (const { name, layers, grid, inside } of families) {
    const of = (pose: Moved[]) => latticeOf(layers.flatMap(id => pose.filter(one => one.id === id)), grid, inside, weigh)
    const [plus, minus, up, down] = [of(poses.plus), of(poses.minus), of(poses.up), of(poses.down)]
    if (plus && minus && up && down) keys[name] = { plus, minus, up, down }
  }
  return keys
}
