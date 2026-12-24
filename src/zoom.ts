// How near the figure is looked at: how many times as large as when all of her is in sight, and how far she is
// moved then. She grows about where she stands (the middle of her place, or its foot), so nothing here needs her size but `within`.

import { createContext } from 'react'
import { resolveAnime25DRenderSurface } from '../player/src/player/runtimePolicy.ts'

/** `x`, `y`: how far she is moved, CSS pixels. */
export interface View { zoom: number, x: number, y: number }
export const WHOLE: View = { zoom: 1, x: 0, y: 0 }
export const MOST_ZOOM = 8
/** One press nearer or farther. */
export const ZOOM_STEP = 1.5

interface Size { width: number, height: number }

/** Where she may be moved: never so far that room is left on one side while she goes on past the other. */
export function within({ zoom, x, y }: View, whole: Size, place: Size, stands: boolean): View {
  const over = (own: number, room: number) => Math.max(0, own * zoom - room)
  const [wide, high] = [over(whole.width, place.width), over(whole.height, place.height)]
  const most = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value)) || 0
  return { zoom, x: most(x, -wide / 2, wide / 2), y: stands ? most(y, -high / 2, high / 2) : most(y, 0, high) }
}

/** `view` at `zoom`, what is at `at` staying there: (0, 0) is where she grows about. */
export function zoomedAt(view: View, zoom: number, at: { x: number, y: number }): View {
  const next = Math.min(MOST_ZOOM, Math.max(1, zoom))
  const times = next / view.zoom
  return { zoom: next, x: at.x - (at.x - view.x) * times, y: at.y - (at.y - view.y) * times }
}

/** The most pixels she is drawn on when looked at nearer: more are slow, and past what a graphics card gives she would not fill them. */
export const MOST_PIXELS = 9e6

/** How large (times all of her in sight) and how finely she is to be drawn to be seen `zoom` times as large: the rest is stretched. */
export function drawnFor(source: Size, place: Size, zoom: number, ratio: number): { zoom: number, ratio: number } {
  if (zoom <= 1) return { zoom, ratio }
  const pixels = (zoom: number, ratio: number) => {
    const { bufferWidth, bufferHeight } = resolveAnime25DRenderSurface({ sourceWidth: source.width, sourceHeight: source.height, cssWidth: place.width * zoom, cssHeight: place.height * zoom, devicePixelRatio: ratio })
    return bufferWidth * bufferHeight
  }
  const fine = Math.min(2, Math.max(1, ratio))
  const most = Math.max(MOST_PIXELS, pixels(1, fine))
  const least = Math.max(1, Math.min(fine, fine * Math.sqrt(most / pixels(zoom, fine))))
  let drawn = zoom
  while (drawn > 1 && pixels(drawn, least) > most * 1.001) drawn = Math.max(1, drawn * 0.97)
  return { zoom: drawn, ratio: least }
}

/** How near she is, for what is drawn over her to stay the size it is on the screen. */
export const Zoom = createContext(1)
