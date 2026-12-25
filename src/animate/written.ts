// How a film is written, where that is not as it is itself: larger or smaller, at other frames a second, in how many
// bits, with its sound or without.

import type { Film } from './document.ts'

export const QUALITIES = ['small', 'standard', 'high'] as const
export type Quality = (typeof QUALITIES)[number]

export interface Written {
  /** The shorter side of the picture. */
  side: number
  fps: number
  quality: Quality
  sound: boolean
}

type Size = { width: number, height: number }

/** The longest side there is an encoder for everywhere. */
const LONGEST = 3840
const SIDES = [720, 1080, 1440, 2160]
/** Frames a second a film is offered at. */
const RATES = [24, 30, 60]

export const AUDIO_BITRATE = 192e3

export const sideOf = ({ width, height }: Size) => Math.min(width, height)

/** `frame` with `side` for its shorter side: its own is left as it is, another comes out even, as H.264 has it. */
export function sizedTo(frame: Size, side: number): Size {
  const scale = side / sideOf(frame)
  const even = (length: number) => 2 * Math.round(length * scale / 2)
  return scale === 1 ? { width: frame.width, height: frame.height } : { width: even(frame.width), height: even(frame.height) }
}

const inTurn = (all: readonly number[]) => [...new Set(all)].sort((a, b) => a - b)
export const sidesFor = (frame: Size) => inTurn([sideOf(frame), ...SIDES.filter(side => { const { width, height } = sizedTo(frame, side); return Math.max(width, height) <= LONGEST })])
export const ratesFor = ({ fps }: Film['frame']) => inTurn([fps, ...RATES])

/** As the film is itself. */
export const asItIs = ({ frame }: Pick<Film, 'frame'>): Written => ({ side: sideOf(frame), fps: frame.fps, quality: 'standard', sound: true })

/** As it is asked for, where that can be: its picture may have been changed since. */
export function asWanted(film: Pick<Film, 'frame'>, wanted: Partial<Written>): Written {
  const as = { ...asItIs(film), ...wanted }
  return sidesFor(film.frame).includes(as.side) ? as : { ...as, side: sideOf(film.frame) }
}

const BITS = { small: 0.4, standard: 1, high: 2.5 }
/** Bits a second for a picture so large: 1080p at 30 frames gets 12 Mbit/s. */
export const bitrateOf = ({ width, height, fps }: Size & { fps: number }, quality: Quality) => Math.round(Math.min(80e6, Math.max(1e6, Math.min(60e6, width * height * fps * 0.19) * BITS[quality])))

/** The most megabytes it comes to: a still picture takes far fewer bits than it may. */
export function megabytesOf({ frame, seconds }: Pick<Film, 'frame' | 'seconds'>, { side, fps, quality, sound }: Written): number {
  return (bitrateOf({ ...sizedTo(frame, side), fps }, quality) + (sound ? AUDIO_BITRATE : 0)) * seconds / 8e6
}
