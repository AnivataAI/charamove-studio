// What a scene can know of its moment: the beat, how loud it is, what is sung. Pure, by the scene's own time, so that
// a moment is the same however it is come to. It is part of the program that runs inside the room (runtime.js), and
// imports nothing but its neighbours there.

/** A number 0 to 1 by `keys`: the same for the same ones. */
export function hashed(...keys) {
  let state = 0x9e3779b9
  for (const key of keys) {
    // Whole numbers and those between are told apart by their bits.
    const value = Number(key)
    FLOAT[0] = Number.isFinite(value) ? value : 0
    for (const bits of [BITS[0], BITS[1]]) {
      state = Math.imul(state ^ bits, 0x85ebca6b)
      state ^= state >>> 13
      state = Math.imul(state, 0xc2b2ae35)
      state ^= state >>> 16
    }
  }
  return (state >>> 0) / 2 ** 32
}
const FLOAT = new Float64Array(1)
const BITS = new Uint32Array(FLOAT.buffer)

/** Numbers 0 to 1 one after another, the same for the same `seed`. */
export function numbersFrom(seed) {
  let state = Math.floor(seed * 2 ** 32) >>> 0
  return () => {
    state = state + 0x6d2b79f5 >>> 0
    let mixed = Math.imul(state ^ state >>> 15, state | 1)
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61)
    return ((mixed ^ mixed >>> 14) >>> 0) / 2 ** 32
  }
}

/** Smooth noise, 0 to 1, in up to three directions. */
export function noised(x, y = 0, z = 0) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const soft = share => share * share * (3 - 2 * share)
  const [u, v, w] = [soft(x - i), soft(y - j), soft(z - k)]
  const mix = (a, b, share) => a + (b - a) * share
  const row = (b, c) => mix(hashed(i, j + b, k + c), hashed(i + 1, j + b, k + c), u)
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w)
}

/** The last of `times`, which are in order, that is not after `time`; −1 before the first. */
function lastAt(times, time) {
  let [low, high] = [0, times.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (times[middle] <= time) low = middle + 1
    else high = middle
  }
  return low - 1
}

/** Rounded times are a little off: a beat is there from the frame that shows it. */
const NEARLY = 0.0005

/** Where in the music `time` is. */
export function beatAt({ beats, bars, inBar, each }, time) {
  const at = lastAt(beats, time + NEARLY)
  if (beats.length < 2 || at < 0) return { known: beats.length > 1, index: -1, since: 0, phase: 0, pulse: 0, bar: -1, inBar: 0, barPhase: 0, perBar: inBar, seconds: each, loud: 1 }
  const since = Math.max(0, time - beats[at])
  const long = at + 1 < beats.length ? beats[at + 1] - beats[at] : each
  const phase = Math.min(1, since / long)
  const bar = lastAt(bars.map(({ start }) => start), time + NEARLY)
  const own = bars[bar]
  const within = own && time < own.end + NEARLY
  return {
    known: true, index: at, since, phase,
    // Full on the beat, and gone well before the next.
    pulse: since < long * 1.5 ? (1 - phase) ** 3 : 0,
    bar, inBar: within ? Math.max(0, at - lastAt(beats, own.start + NEARLY)) : 0,
    barPhase: within ? Math.min(1, Math.max(0, (time - own.start) / (own.end - own.start))) : 0,
    perBar: inBar, seconds: each, loud: own?.loud ?? 1,
  }
}

/** One value of a row kept so many times a second as bytes, 0 to 1, between two of them as much as it is nearer. */
function levelIn(row, rate, time, wide = 1, of = 0) {
  const last = row.length / wide - 1
  if (last < 0) return 0
  const at = Math.min(last, Math.max(0, time * rate))
  const [a, share] = [Math.floor(at), at - Math.floor(at)]
  const value = index => row[Math.min(last, index) * wide + of] / 255
  return value(a) + (value(a + 1) - value(a)) * share
}

export const BANDS = 16
/** How loud the music is, in all and by its pitch, the lowest first. */
export function musicAt({ rate, loud, bands }, time) {
  const all = Array.from({ length: BANDS }, (_, of) => levelIn(bands, rate, time, BANDS, of))
  const among = (from, to) => all.slice(from, to).reduce((sum, value) => sum + value, 0) / (to - from)
  return { loud: levelIn(loud, rate, time), low: among(0, 4), mid: among(4, 10), high: among(10, 16), bands: all }
}
export const voiceAt = ({ rate, voice }, time) => ({ loud: levelIn(voice, rate, time) })

/** The line that is said or sung at `time`, and how much of it is; null between lines. */
export function lineAt({ lines }, time) {
  const line = lines.findLast(({ start, end }) => time >= start - NEARLY && time < end)
  if (!line) return null
  const share = ({ start, end }) => Math.min(1, Math.max(0, (time - start) / Math.max(0.001, end - start)))
  return { ...line, time: time - line.start, progress: share(line), letters: line.letters.map(letter => ({ ...letter, progress: share(letter) })) }
}
