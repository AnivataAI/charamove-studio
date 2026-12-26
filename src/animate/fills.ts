import type { Box } from './camera.ts'

/** What of `canvas` is drawn on, in shares of it; null for nothing. */
export function filled(canvas: HTMLCanvasElement): Box | null {
  const { width, height } = canvas
  const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!
  context.drawImage(canvas, 0, 0)
  const { data } = context.getImageData(0, 0, width, height)
  let [left, top, right, bottom] = [width, height, 0, 0]
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 16) continue
      left = Math.min(left, x)
      right = Math.max(right, x + 1)
      top = Math.min(top, y)
      bottom = y + 1
    }
  }
  return right > left ? { x: left / width, y: top / height, width: (right - left) / width, height: (bottom - top) / height } : null
}
