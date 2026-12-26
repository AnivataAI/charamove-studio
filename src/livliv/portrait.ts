// A small picture of a character, to tell it from others by: its own head, as it is drawn.

import type { Run } from '../animate/figureRun.ts'
import { newFilm } from '../animate/document.ts'
import { breathe } from '../breathe.ts'

/** Twice what it is shown at (as ../portraits.ts). */
const SIZE = { width: 96, height: 128 }

export async function portraitIn(make: (height: number) => Promise<Run>): Promise<string> {
  const run = await make(64)
  try {
    run.setFilm(newFilm('portrait', ''))
    const face = run.face ?? { x: 0.3 * run.size.width, y: 0.1 * run.size.height, width: 0.4 * run.size.width, height: 0.4 * run.size.height }
    const height = 2.4 * Math.max(face.width, face.height)
    const width = height * SIZE.width / SIZE.height
    // Twice as large at most: made much smaller at once, its lines would be ragged.
    run.fit(2 * SIZE.height * run.size.height / height)
    while (!run.go(0, 24)) await breathe()
    const canvas = Object.assign(document.createElement('canvas'), SIZE)
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    const scale = run.canvas.height / run.size.height
    context.drawImage(run.canvas, (face.x + face.width / 2 - width / 2) * scale, (face.y + face.height / 2 - 0.55 * height) * scale, width * scale, height * scale, 0, 0, SIZE.width, SIZE.height)
    return canvas.toDataURL('image/png')
  } finally {
    run.dispose()
  }
}
