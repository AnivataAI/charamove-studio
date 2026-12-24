// Colours for the hue slider: what a piece's own colour becomes at each hue, as the preview turns it.

import type { Recolor, Tint } from './edits'

export type Rgb = [number, number, number]

/** `colour` with its hue turned by `degrees`, its brightness kept (the matrix of CSS `hue-rotate`). */
export function turned([r, g, b]: Rgb, degrees: number): Rgb {
  const angle = degrees * Math.PI / 180
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const row = (x: number, y: number, z: number) => Math.round(Math.min(255, Math.max(0, x * r + y * g + z * b)))
  return [
    row(0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928),
    row(0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283),
    row(0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072),
  ]
}

export function css(colour: Rgb): string {
  return `rgb(${colour.join(', ')})`
}

/** The track of a hue slider for a piece of `colour`: what it becomes from −180 to 180. */
export function hueRamp(colour: Rgb): string {
  return `linear-gradient(90deg, ${Array.from({ length: 25 }, (_, index) => css(turned(colour, index * 15 - 180))).join(', ')})`
}

/** A piece too grey to show a hue gets this one's track, so the slider still says what it does. */
const FALLBACK: Rgb = [150, 110, 200]

/** Whether a piece's colour (mainColour) is no colour of its own. */
export const isGrey = (colour: Rgb) => colour === FALLBACK

/**
 * The colour a picture is mostly in: the mean of its drawn pixels, the more colourful counting for
 * more (a white blouse with a red trim turns in its trim).
 */
export function mainColour(image: { data: Uint8ClampedArray }): Rgb {
  let [r, g, b, weight] = [0, 0, 0, 0]
  const { data } = image
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) continue
    const spread = Math.max(data[index], data[index + 1], data[index + 2]) - Math.min(data[index], data[index + 1], data[index + 2])
    const counts = spread * spread
    r += data[index] * counts
    g += data[index + 1] * counts
    b += data[index + 2] * counts
    weight += counts
  }
  if (weight === 0) return FALLBACK
  const mean: Rgb = [Math.round(r / weight), Math.round(g / weight), Math.round(b / weight)]
  return Math.max(...mean) - Math.min(...mean) < 24 ? FALLBACK : mean
}

/** What a tint multiplies red, green and blue by, 0…1 (docs/edit-record.md §4.2). */
export function tintFactors({ color, strength }: Tint): Rgb {
  const factor = (at: number) => 1 - strength / 100 * (1 - Number.parseInt(color.slice(at, at + 2), 16) / 255)
  return [factor(1), factor(3), factor(5)]
}

/** `value` (0…1) moved `percent` of the way toward 1, or toward 0 when negative. */
function toward(value: number, percent: number): number {
  return percent >= 0 ? value + (1 - value) * percent / 100 : value * (1 + percent / 100)
}

/** A pixel's straight colour as a `recolor` step leaves it: the edit program's own sum (docs/edit-record.md §4.2). */
export function recoloured(colour: Rgb, { hue, saturation, lightness, tint }: Recolor): Rgb {
  const [r, g, b] = colour.map(value => value / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const [middle, spread] = [(max + min) / 2, max - min]
  const l = toward(middle, lightness)
  const s = spread === 0 ? 0 : toward(spread / (middle > 0.5 ? 2 - max - min : max + min), saturation)
  let shifted: Rgb = [l, l, l]
  if (s > 0) {
    const turn = (max === r ? (g - b) / spread : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4) / 6 + hue / 360
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    const channel = (at: number) => {
      const t = at - Math.floor(at)
      return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
    }
    shifted = [channel(turn + 1 / 3), channel(turn), channel(turn - 1 / 3)]
  }
  const factors = tint ? tintFactors(tint) : [1, 1, 1]
  return shifted.map((value, at) => Math.min(255, Math.max(0, Math.round(value * factors[at] * 255)))) as Rgb
}
