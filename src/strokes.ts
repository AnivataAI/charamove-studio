// What the ownership brush painted, as strokes: they can be undone one by one and drawn again, and the
// mask (as large as the figure's canvas) is made from them only when it is read.

export interface Stroke {
  radius: number
  erase: boolean
  /** The points it went through, package canvas pixels. */
  points: readonly (readonly [number, number])[]
  /** What the points go round is painted, and no line along them. */
  filled?: boolean
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** How painting shows on the figure: the studio's blue, as the brush ring. What is kept is only where it is painted. */
const PAINT = 'rgb(37, 99, 235)'

/** Draws a stroke from its point `from` on. */
export function drawStroke(context: Context, stroke: Stroke, from = 0) {
  context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
  context.fillStyle = context.strokeStyle = PAINT
  context.lineWidth = stroke.radius * 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const start = Math.max(0, from - 1)
  const [x, y] = stroke.points[start]
  context.beginPath()
  if (stroke.filled) {
    for (const [px, py] of stroke.points) context.lineTo(px, py)
    context.fill()
    return
  }
  if (stroke.points.length - start === 1) {
    context.arc(x, y, stroke.radius, 0, Math.PI * 2)
    context.fill()
    return
  }
  context.moveTo(x, y)
  for (const [px, py] of stroke.points.slice(start + 1)) context.lineTo(px, py)
  context.stroke()
}

export function drawStrokes(context: Context, strokes: readonly Stroke[]) {
  context.globalCompositeOperation = 'source-over'
  context.clearRect(0, 0, context.canvas.width, context.canvas.height)
  for (const stroke of strokes) drawStroke(context, stroke)
}

/** The mask the strokes make, `width` × `height` pixels. */
export function drawnMask(strokes: readonly Stroke[], size: { width: number, height: number }): ImageData {
  const context = new OffscreenCanvas(size.width, size.height).getContext('2d', { willReadFrequently: true })!
  drawStrokes(context, strokes)
  return context.getImageData(0, 0, size.width, size.height)
}

/** The painted pixels' bounding box and a PNG of it, in (opaque) or out (clear); null when nothing is painted (alpha ≥ 128). */
export async function cutMask({ width, height, data }: ImageData): Promise<{ x: number, y: number, png: Uint8Array } | null> {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 128) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) return null
  const cut = new ImageData(right - left + 1, bottom - top + 1)
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (data[(y * width + x) * 4 + 3] >= 128) cut.data.set([255, 64, 112, 255], ((y - top) * cut.width + x - left) * 4)
    }
  }
  const canvas = new OffscreenCanvas(cut.width, cut.height)
  canvas.getContext('2d')!.putImageData(cut, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return { x: left, y: top, png: new Uint8Array(await blob.arrayBuffer()) }
}
