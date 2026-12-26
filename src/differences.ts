// What is otherwise in one version of a figure than in another: each is the package it was opened from with
// a record of changes (./edits.ts), so two made on one package are told apart by their records, step by step.

import type { Draft, PieceRow, Playback, Step } from './edits.ts'
import type { Held } from './looking.ts'
import { recordFrom, rowOfLayer } from './edits.ts'

/** What is otherwise: a step's kind, or a side of a piece that is added in both. */
export type Aspect = Step['op'] | 'position' | 'mount' | 'picture'

export interface Difference {
  aspect: Aspect
  /** What a step of it names: a piece, a layer, a joint, a gesture. */
  target: string
  /** What each version says of it; none: it is as the package has it. */
  a: Step[]
  b: Step[]
}

type Of<Op extends Step['op']> = Extract<Step, { op: Op }>

/** One at most of each kind for a target, but for what is of a hand, a joint of an arm or a way the head turns. */
function keyOf(step: Step): string {
  const { op, target, side = '', joint = '', way = '' } = step as Step & { side?: string, joint?: string, way?: string }
  return [op, target, side, joint, way].join(' ')
}

/** JSON with every object's keys sorted: a record read back from a package has them sorted. */
const canonical = (value: unknown) => JSON.stringify(value, (_, inner) => (inner && typeof inner === 'object' && !Array.isArray(inner)
  ? Object.fromEntries(Object.entries(inner).sort(([x], [y]) => (x < y ? -1 : 1)))
  : inner))

function stepsOf(draft: Draft, rows: readonly PieceRow[]): Map<string, Step[]> {
  const steps = new Map<string, Step[]>()
  // Sleeves are marked anew at each save: what is otherwise there is said by the colour.
  for (const step of recordFrom(draft, rows, '').steps) if (step.op !== 'region') steps.set(keyOf(step), [...(steps.get(keyOf(step)) ?? []), step])
  return steps
}

/** What of a piece added in both is otherwise, each as the aspect it is of. */
function between(a: Of<'add'>, b: Of<'add'>): Difference[] {
  const sides: [Aspect, (step: Of<'add'>) => unknown][] = [
    ['rename', step => step.label],
    ['picture', step => step.image],
    ['position', step => [step.x, step.y]],
    ['mount', step => step.mount],
    ['order', step => [step.above, step.below]],
    ['motion', step => step.motion ?? null],
  ]
  return sides.filter(([, of]) => canonical(of(a)) !== canonical(of(b))).map(([aspect]) => ({ aspect, target: a.target, a: [a], b: [b] }))
}

/** The piece a difference is of, by its target: a layer's own piece, or what is named itself. */
export function pieceOf({ aspect, target }: Pick<Difference, 'aspect' | 'target'>, rows: readonly PieceRow[]): string {
  return aspect === 'replace' || aspect === 'chain' || aspect === 'strands' ? rowOfLayer(rows, target)?.target ?? target : target
}

/** What is otherwise in `b` than in `a`, both made on the package `rows` are of, in the order the pieces are listed. */
export function differencesBetween(a: Draft, b: Draft, rows: readonly PieceRow[]): Difference[] {
  const [was, now] = [stepsOf(a, rows), stepsOf(b, rows)]
  const all = [...new Set([...was.keys(), ...now.keys()])].flatMap((key): Difference[] => {
    const [before, after] = [was.get(key) ?? [], now.get(key) ?? []]
    if (canonical(before) === canonical(after)) return []
    const { op, target } = (before[0] ?? after[0])
    if (op === 'add' && before.length === 1 && after.length === 1) return between(before[0] as Of<'add'>, after[0] as Of<'add'>)
    if (op === 'assign' && before.length > 0 && after.length > 0) {
      const [was, now] = [before, after].map(steps => (steps as Of<'assign'>[]).map(({ label, ...area }) => ({ label, area })))
      const sides: [Aspect, boolean][] = [['assign', canonical(was.map(({ area }) => area)) !== canonical(now.map(({ area }) => area))], ['rename', was[0].label !== now[0].label]]
      return sides.filter(([, otherwise]) => otherwise).map(([aspect]) => ({ aspect, target, a: before, b: after }))
    }
    return [{ aspect: op, target, a: before, b: after }]
  })
  // Of a piece only one of them has, that is all there is to say.
  const whole = new Set(all.filter(({ aspect }) => aspect === 'remove' || aspect === 'add').map(({ target }) => target))
  const places = new Map([...rows.map(({ target }) => target), ...[a, b].flatMap(({ added = [] }) => added.map(({ target }) => target))].map((target, index) => [target, index]))
  const place = (difference: Difference) => places.get(pieceOf(difference, rows)) ?? places.size
  return all
    .filter(difference => difference.aspect === 'remove' || difference.aspect === 'add' || !whole.has(pieceOf(difference, rows)))
    .map((difference, index) => ({ difference, index, place: place(difference) }))
    .sort((x, y) => x.place - y.place || x.index - y.index)
    .map(({ difference }) => difference)
}

export interface Box { x: number, y: number, w: number, h: number }

/** The box around all of `boxes`; null when there are none. */
export function around(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null
  const [x, y] = [Math.min(...boxes.map(box => box.x)), Math.min(...boxes.map(box => box.y))]
  return { x, y, w: Math.max(...boxes.map(box => box.x + box.w)) - x, h: Math.max(...boxes.map(box => box.y + box.h)) - y }
}

/** The points of the figure a difference is of, canvas pixels: where a joint was and is. */
export function pointsAt({ aspect, a, b }: Difference): Box[] {
  if (aspect !== 'joint' && aspect !== 'anchor') return []
  return [...a, ...b].flatMap(step => ('x' in step && 'y' in step && step.x !== undefined ? [{ x: step.x, y: step.y!, w: 0, h: 0 }] : []))
}

/** The layers of `playback` a difference is seen in, with her hands held as `gesture` and `hand` have them; none when it is of no one place, or of a hand that is not up. */
export function layersAt(difference: Difference, playback: Playback, rows: readonly PieceRow[], { gesture, hand }: Pick<Held, 'gesture' | 'hand'>): string[] {
  const { aspect, target, a, b } = difference
  if (aspect === 'joint' || aspect === 'anchor' || aspect === 'turn') return []
  const { side } = [...a, ...b][0] as { side?: string }
  const ofHand = aspect === 'hold' || aspect === 'arm'
  const named = aspect === 'replace' || aspect === 'chain' || aspect === 'strands' ? [target] : rows.find(row => row.target === target)?.layers ?? []
  return playback.layers.filter(layer => {
    // An arm drawn for a gesture is there only while that is made, and the hanging one while none is.
    const up = gesture !== 'rest' && (hand === 'both' || layer.side === hand)
    if (layer.armVariant ? !up || layer.armVariant.gesture !== gesture : layer.role === 'handwear' && up) return false
    if (ofHand) return layer.armVariant?.gesture === target && layer.side === side
    return named.includes(layer.name) || layer.piece === target || layer.name === target
  }).map(({ name }) => name)
}

/** How large (pixels) the squares are that two pictures are held against each other in. */
const CELL = 8
/** How far one of red, green, blue or alpha is off for a pixel to be another. */
const OFF = 24

/** Where two pictures of one size (RGBA) are not alike, as few boxes, in their pixels. */
export function changedBoxes(a: Uint8ClampedArray, b: Uint8ClampedArray, width: number, height: number): Box[] {
  const [across, down] = [Math.ceil(width / CELL), Math.ceil(height / CELL)]
  const cells = new Uint8Array(across * down)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4
      // As they are seen: what is clear has no colour.
      const seen = (of: Uint8ClampedArray, channel: number) => (channel === 3 ? of[at + 3] : of[at + channel] * of[at + 3] / 255)
      if ([0, 1, 2, 3].some(channel => Math.abs(seen(a, channel) - seen(b, channel)) > OFF)) cells[Math.floor(y / CELL) * across + Math.floor(x / CELL)] = 1
    }
  }
  const boxes: Box[] = []
  for (let first = 0; first < cells.length; first += 1) {
    if (cells[first] !== 1) continue
    let [left, top, right, bottom] = [across, down, 0, 0]
    const open = [first]
    cells[first] = 2
    while (open.length > 0) {
      const cell = open.pop()!
      const [x, y] = [cell % across, Math.floor(cell / across)]
      ;[left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)]
      // A cell between two does not keep them apart.
      for (let v = Math.max(0, y - 2); v <= Math.min(down - 1, y + 2); v += 1) {
        for (let u = Math.max(0, x - 2); u <= Math.min(across - 1, x + 2); u += 1) {
          if (cells[v * across + u] !== 1) continue
          cells[v * across + u] = 2
          open.push(v * across + u)
        }
      }
    }
    boxes.push({ x: left * CELL, y: top * CELL, w: Math.min(width, right * CELL) - left * CELL, h: Math.min(height, bottom * CELL) - top * CELL })
  }
  return boxes
}
