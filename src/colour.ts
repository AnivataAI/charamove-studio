// Colours for the hue slider: what a piece's own colour becomes at each hue, as the preview turns it.

import type { Tint } from './edits'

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

/** Lightness (−100…100, toward white or black), then a tint, as an SVG colour matrix: near what the player draws. */
export function lightAndTint(lightness: number, tint?: Tint): string {
  const toward = Math.abs(lightness) / 100
  const lift = lightness > 0 ? toward : 0
  const rows = (tint ? tintFactors(tint) : [1, 1, 1]).map((factor, at) => {
    const row = [0, 0, 0, 0, factor * lift]
    row[at] = factor * (1 - toward)
    return row.map(value => value.toFixed(4)).join(' ')
  })
  return `${rows.join('  ')}  0 0 0 1 0`
}
