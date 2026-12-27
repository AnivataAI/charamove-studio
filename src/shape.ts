// An added piece made larger, smaller, turned or mirrored. An `add` step places its picture 1:1
// (docs/edit-record.md §4.5), so the picture itself is drawn again from the one it came as, and
// the draft remembers that one: shaping it again starts from there and never wears it out.

import type { Added } from './edits'
import type { KeptImage, StudioHost } from './host'
import { pngOf } from './png.ts'

/** How a piece is drawn from the picture it came as. */
export interface Shape {
  /** The picture it came as, and its size. */
  image: string
  width: number
  height: number
  /** Percent of that picture's size. */
  scale: number
  /** Degrees, + clockwise. */
  turn: number
  /** Mirrored left to right, before it is turned. */
  flip: boolean
  /** The picture's middle, from the piece's corner: what is drawn is cut to what shows, so it is not always the middle of that. */
  middle: [number, number]
}

export const SCALE = { min: 10, max: 300 } as const

/** The piece's shape now: as its picture is, when it was never shaped. */
export function shapeOf(piece: Added): Shape {
  return piece.shape ?? { image: piece.image, width: piece.width, height: piece.height, scale: 100, turn: 0, flip: false, middle: [piece.width / 2, piece.height / 2] }
}

export function isPlain(shape: Shape): boolean {
  return shape.scale === 100 && shape.turn === 0 && !shape.flip
}

type Matrix = readonly [number, number, number, number]

/** The shape's turning, mirroring and sizing about the picture's middle: x' = a·x + c·y, y' = b·x + d·y. */
export function matrixOf({ scale, turn, flip }: Pick<Shape, 'scale' | 'turn' | 'flip'>): Matrix {
  const size = scale / 100
  const angle = turn * Math.PI / 180
  const [cos, sin] = [Math.cos(angle) * size, Math.sin(angle) * size]
  const side = flip ? -1 : 1
  return [cos * side, sin * side, -sin, cos]
}

/** How large the canvas must be to hold the picture so shaped. */
export function boundsOf(shape: Shape): { width: number, height: number } {
  const [a, b, c, d] = matrixOf(shape)
  const whole = (value: number) => Math.max(1, Math.ceil(value - 1e-6))
  return { width: whole(Math.abs(a) * shape.width + Math.abs(c) * shape.height), height: whole(Math.abs(b) * shape.width + Math.abs(d) * shape.height) }
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/** A picture drawn for a shape: the shape with its picture's true size, and where the picture's middle is in what was kept. */
export interface Drawn {
  shape: Shape
  image: KeptImage
  middle: [number, number]
}

/** The picture drawn as `asked` says, kept. */
export async function drawShape(host: StudioHost, asked: Shape): Promise<Drawn> {
  // Read, not taken from the draft: one read back from a package does not know it until it is shown.
  const { width, height, pixels } = await host.imagePixels(asked.image)
  const shape = { ...asked, width, height }
  if (isPlain(shape)) return { shape, image: { hash: shape.image, width, height }, middle: [width / 2, height / 2] }
  const { drawn, bounds } = turnedOut({ width, height, pixels }, shape)
  const { image, left, top } = await host.keepPicture(pngOf(drawn))
  return { shape, image, middle: [bounds.width / 2 - left, bounds.height / 2 - top] }
}

interface Pixels { width: number, height: number, pixels: Uint8ClampedArray }

/** `source` drawn in `shape`, about the middle of a canvas that holds it. */
function turnedOut({ width, height, pixels }: Pixels, shape: Shape): { drawn: HTMLCanvasElement, bounds: { width: number, height: number } } {
  const source = canvasOf(width, height)
  source.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  const bounds = boundsOf(shape)
  const drawn = canvasOf(bounds.width, bounds.height)
  const context = drawn.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  context.setTransform(...matrixOf(shape), bounds.width / 2, bounds.height / 2)
  context.drawImage(source, -width / 2, -height / 2)
  return { drawn, bounds }
}

/** The pixels of `source` drawn in `shape` at once, to look at until it is kept: its middle is the picture's. */
export function pixelsIn(source: Pixels, shape: Shape): Pixels {
  if (isPlain(shape)) return source
  const { drawn, bounds } = turnedOut(source, { ...shape, width: source.width, height: source.height })
  return { ...bounds, pixels: drawn.getContext('2d')!.getImageData(0, 0, bounds.width, bounds.height).data }
}

type Point = readonly [number, number]

/** Where a point goes that is on a picture drawn `from` about one middle, once it is drawn `to` about another. */
function onPicture(from: Pick<Shape, 'scale' | 'turn' | 'flip'>, middle: Point, to: Pick<Shape, 'scale' | 'turn' | 'flip'>, next: Point): (at: Point) => [number, number] {
  const [a, b, c, d] = matrixOf(from)
  const [A, B, C, D] = matrixOf(to)
  const whole = a * d - b * c
  // Hundredths: whole pixels would creep over many small turns.
  const fine = (value: number) => Math.round(value * 100) / 100
  return ([x, y]) => {
    const [px, py] = [x - middle[0], y - middle[1]]
    const [sx, sy] = [(d * px - c * py) / whole, (a * py - b * px) / whole]
    return [fine(next[0] + A * sx + C * sy), fine(next[1] + B * sx + D * sy)]
  }
}

/** Where a point on `piece` goes as it becomes `next`: with its picture, moved, sized, turned or mirrored. */
export function goesWith(piece: Added, next: Added): (at: Point) => [number, number] {
  const [from, to] = [shapeOf(piece), shapeOf(next)]
  // Another picture altogether: only as far as it was put elsewhere.
  if (from.image !== to.image) return ([x, y]) => [x + next.x - piece.x, y + next.y - piece.y]
  return onPicture(from, [piece.x + from.middle[0], piece.y + from.middle[1]], to, [next.x + to.middle[0], next.y + to.middle[1]])
}

/** `piece` with the picture drawn: its middle stays where it is, and what it hangs from goes with it. A piece made from another picture is left as it is. */
export function shaped(piece: Added, { shape, image, middle }: Drawn): Added {
  const old = piece.shape ?? { ...shape, scale: 100, turn: 0, flip: false, middle: [shape.width / 2, shape.height / 2] as const }
  if ((piece.shape?.image ?? piece.image) !== shape.image) return piece
  const centre = [piece.x + old.middle[0], piece.y + old.middle[1]] as const
  const [x, y] = [Math.round(centre[0] - middle[0]), Math.round(centre[1] - middle[1])]
  let motion = piece.motion
  if (motion) {
    motion = { ...motion, anchor: onPicture(old, centre, shape, centre)(motion.anchor) }
  }
  return { ...piece, image: image.hash, width: image.width, height: image.height, x, y, motion, shape: isPlain(shape) ? undefined : { ...shape, middle: [centre[0] - x, centre[1] - y] } }
}

/** What a piece is given for the picture it came as: the new one in the shape it has, and how far the picture's middle went from where it was, in the picture's own pixels. */
export interface Repainted extends Drawn {
  moved: Point
}

/**
 * `piece` with another picture in the place of the one it came as, and `goes`: where a point on it was brought by a
 * shape it had asked for and is drawn in now. What it hangs from stays.
 */
export function repainted({ asks, ...piece }: Added, { shape, image, middle, moved }: Repainted): { piece: Added, goes: (at: Point) => [number, number] } {
  const asked = asks?.shape
  const settled = asked ? shaped(piece, { shape: asked, image: { hash: asked.image, width: asked.width, height: asked.height }, middle: [asked.width / 2, asked.height / 2] }) : piece
  const [a, b, c, d] = matrixOf(shape)
  const was = shapeOf(settled).middle
  const centre = [settled.x + was[0] + a * moved[0] + c * moved[1], settled.y + was[1] + b * moved[0] + d * moved[1]] as const
  const [x, y] = [Math.round(centre[0] - middle[0]), Math.round(centre[1] - middle[1])]
  return {
    piece: { ...settled, image: image.hash, width: image.width, height: image.height, x, y, shape: isPlain(shape) ? undefined : { ...shape, middle: [centre[0] - x, centre[1] - y] } },
    goes: goesWith(piece, settled),
  }
}
