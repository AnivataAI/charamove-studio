// One frame of a film on a canvas: what stands behind her, then her, then the words. The same for the preview at
// its size and for the export at the film's. An action is she alone, on nothing.

import type { Film } from './document.ts'
import { drawCaption } from './captions.ts'
import { endOf } from './document.ts'

export type Pictures = ReadonlyMap<string, ImageBitmap>

/** What is drawn into (a canvas's 2D context). */
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** How long a picture takes to come over the one before, seconds, when they meet and it does not say. */
const MEETING = 0

/** Where she stands in the frame, in its pixels. */
export function placeOf(film: Pick<Film, 'frame' | 'stand'>, her: { width: number, height: number }): { x: number, y: number, width: number, height: number } {
  const height = film.stand.size * film.frame.height
  const width = height * her.width / her.height
  return { x: film.stand.x * film.frame.width - width / 2, y: film.stand.y * film.frame.height - height, width, height }
}

export function compose(context: Context, film: Film, time: number, her: HTMLCanvasElement | null, pictures: Pictures): void {
  const { width, height } = context.canvas
  const { frame } = film
  context.setTransform(width / frame.width, 0, 0, height / frame.height, 0, 0)
  context.globalAlpha = 1
  context.imageSmoothingQuality = 'high'
  if (film.action) {
    context.clearRect(0, 0, frame.width, frame.height)
    if (!her) return
    const place = placeOf(film, her)
    // Drawn as large as she is seen, she is laid on whole pixels: between them she would be blurred.
    const scale = height / frame.height
    if (Math.abs(place.height * scale - her.height) >= 1) return context.drawImage(her, place.x, place.y, place.width, place.height)
    context.setTransform(1, 0, 0, 1, 0, 0)
    return context.drawImage(her, Math.round(place.x * scale), Math.round(place.y * scale))
  }
  context.fillStyle = frame.background
  context.fillRect(0, 0, frame.width, frame.height)
  const behind = film.segments.filter(segment => segment.row === 'backdrop' && time >= segment.start && time < endOf(segment)).sort((a, b) => a.start - b.start)
  for (const segment of behind) {
    const picture = pictures.get(segment.media!)
    if (!picture) continue
    const into = segment.fadeIn ?? MEETING
    const out = segment.fadeOut ?? 0
    context.globalAlpha = Math.max(0, Math.min(1, into > 0 ? (time - segment.start) / into : 1, out > 0 ? (endOf(segment) - time) / out : 1))
    // Filled, what is over cut off evenly.
    const scale = Math.max(frame.width / picture.width, frame.height / picture.height)
    const [w, h] = [picture.width * scale, picture.height * scale]
    context.drawImage(picture, (frame.width - w) / 2, (frame.height - h) / 2, w, h)
  }
  context.globalAlpha = 1
  if (her) {
    const place = placeOf(film, her)
    context.drawImage(her, place.x, place.y, place.width, place.height)
  }
  drawCaption(context, film, time)
}
