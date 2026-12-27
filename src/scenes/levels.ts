// How loud a sound is along its length, in all and by its pitch, measured once: what a scene moves to.

import { breathe } from '../breathe.ts'
import { BANDS } from './sense.js'

/** So many values a second. */
export const RATE = 60
/** Of so many samples each; a power of two. */
const SIZE = 2048
/** Where the lowest band begins and the highest ends, Hz. */
const [LOWEST, HIGHEST] = [40, 12000]
/** What is louder than this share of a sound is as loud as it gets. */
const FULL = 0.98

export interface Levels {
  /** 0 to 255, RATE of them a second. */
  loud: Uint8Array
  /** BANDS of them each time. */
  bands: Uint8Array
}
type Heard = Pick<AudioBuffer, 'sampleRate' | 'length' | 'numberOfChannels' | 'getChannelData'>

const kept = new WeakMap<object, Promise<Levels>>()
export function levelsOf(sound: Heard): Promise<Levels> {
  let had = kept.get(sound)
  if (!had) kept.set(sound, had = measured(sound))
  return had
}

/**
 * `re` and `im`, SIZE each, turned into their spectrum where they are. Gone through hundreds of millions of times for a
 * song: its innermost loop makes no array for a few values at once, which WebKit takes many times as long for.
 */
function transform(re: Float32Array, im: Float32Array, turns: readonly Float32Array[]): void {
  for (let index = 1, other = 0; index < SIZE; index += 1) {
    let bit = SIZE >> 1
    for (; other & bit; bit >>= 1) other ^= bit
    other ^= bit
    if (index >= other) continue
    const x = re[index]
    const y = im[index]
    re[index] = re[other]
    im[index] = im[other]
    re[other] = x
    im[other] = y
  }
  const [cos, sin] = turns
  for (let long = 2; long <= SIZE; long <<= 1) {
    const [half, step] = [long >> 1, SIZE / long]
    for (let from = 0; from < SIZE; from += long) {
      for (let at = 0; at < half; at += 1) {
        const a = from + at
        const b = a + half
        const c = cos[at * step]
        const s = sin[at * step]
        const x = re[b] * c - im[b] * s
        const y = re[b] * s + im[b] * c
        re[b] = re[a] - x
        im[b] = im[a] - y
        re[a] += x
        im[a] += y
      }
    }
  }
}

async function measured(sound: Heard): Promise<Levels> {
  const { sampleRate, length } = sound
  const count = Math.max(1, Math.ceil(length / sampleRate * RATE))
  const [loud, bands] = [new Float32Array(count), new Float32Array(count * BANDS)]
  const channels = Array.from({ length: sound.numberOfChannels }, (_, index) => sound.getChannelData(index))
  const window = Float32Array.from({ length: SIZE }, (_, index) => 0.5 - 0.5 * Math.cos(2 * Math.PI * index / SIZE))
  const turns = [Math.cos, Math.sin].map(turn => Float32Array.from({ length: SIZE / 2 }, (_, index) => turn(-2 * Math.PI * index / SIZE)))
  const edges = Array.from({ length: BANDS + 1 }, (_, index) => Math.round(LOWEST * (HIGHEST / LOWEST) ** (index / BANDS) * SIZE / sampleRate))
  const [re, im] = [new Float32Array(SIZE), new Float32Array(SIZE)]
  let breathed = performance.now()
  for (let index = 0; index < count; index += 1) {
    const from = Math.round(index / RATE * sampleRate) - SIZE / 2
    im.fill(0)
    let sum = 0
    for (let at = 0; at < SIZE; at += 1) {
      let value = 0
      for (let channel = 0; channel < channels.length; channel += 1) value += channels[channel][from + at] ?? 0
      value = value / channels.length * window[at]
      re[at] = value
      sum += value * value
    }
    loud[index] = Math.sqrt(sum / SIZE)
    if (sum > 0) {
      transform(re, im, turns)
      for (let band = 0; band < BANDS; band += 1) {
        const [low, high] = [Math.min(SIZE / 2 - 1, edges[band]), Math.min(SIZE / 2, Math.max(edges[band] + 1, edges[band + 1]))]
        let power = 0
        for (let at = low; at < high; at += 1) power += re[at] * re[at] + im[at] * im[at]
        bands[index * BANDS + band] = Math.sqrt(power / (high - low))
      }
    }
    if (performance.now() - breathed > 12) {
      await breathe()
      breathed = performance.now()
    }
  }
  const fullOf = (row: Float32Array) => row.toSorted()[Math.min(row.length - 1, Math.floor(row.length * FULL))]
  const inBand = Array.from({ length: BANDS }, (_, band) => fullOf(Float32Array.from({ length: count }, (_, index) => bands[index * BANDS + band])))
  // A band in which next to nothing is stays quiet: it is not made as loud as the others.
  const least = Math.max(...inBand) * 0.02
  const [all, each] = [fullOf(loud) || 1, inBand.map(full => Math.max(full, least) || 1)]
  const shown = (value: number, full: number) => Math.round(255 * Math.min(1, value / full) ** 0.7)
  return { loud: Uint8Array.from(loud, value => shown(value, all)), bands: Uint8Array.from(bands, (value, at) => shown(value, each[at % BANDS])) }
}
