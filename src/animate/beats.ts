// Where the beats of a piece of music are, which of them begin a bar, and how loud each bar is:
// found by listening, without a model. Most music is made to a clock, so the beats are looked for
// one after another first, and laid on an even row of them where they are found to keep to one.

import { powerSpectrum } from '../../player/src/voice/spectrum.ts'

export interface Beats {
  /** When each is, seconds into the sound. */
  at: number[]
  /** How many there are in a bar, and which of them begins the first whole bar. */
  bar: number
  first: number
  /** How loud each of those bars is among them: 0 quiet, 1 as usual, 2 as loud as it gets. */
  loud: number[]
}

/** Seconds a frame. */
const HOP = 0.01
const SIZE = 1024
/** What begins is told so late, seconds: measured by music of which the beats are known. */
const LATE = 0.01
const BANDS = 36
/** Bands under this (hertz) are the drum's and the bass's. */
const LOW = 180
/** The time between two beats, seconds: from 185 to 55 a minute. */
const [QUICKEST, SLOWEST] = [0.324, 1.09]
/** The most usual one: of a tempo and its double the nearer to this is taken. */
const USUAL = 0.52

const mel = (hertz: number) => 2595 * Math.log10(1 + hertz / 700)
const hertz = (mels: number) => 700 * (10 ** (mels / 2595) - 1)

interface Struck {
  /** How much begins in each frame, by what is usual around it; and in the low bands alone. */
  all: Float64Array
  low: Float64Array
  /** How loud each frame is, dB. */
  loud: Float64Array
}

function struck(samples: Float32Array, rate: number): Struck {
  const count = Math.max(1, Math.floor(samples.length / rate / HOP))
  const edges = Array.from({ length: BANDS + 2 }, (_, index) => hertz(mel(30) + (mel(Math.min(11000, rate / 2 - 100)) - mel(30)) * index / (BANDS + 1)) / (rate / SIZE))
  const lows = edges.slice(1, -1).filter(edge => edge * rate / SIZE < LOW).length
  const [all, low, loud] = [new Float64Array(count), new Float64Array(count), new Float64Array(count)]
  const window = new Float32Array(SIZE)
  const scratch = { real: new Float64Array(SIZE), imag: new Float64Array(SIZE) }
  const levels: Float64Array[] = []
  for (let t = 0; t < count; t += 1) {
    const middle = Math.round((t + 0.5) * HOP * rate)
    let energy = 0
    for (let index = 0; index < SIZE; index += 1) {
      window[index] = samples[middle - (SIZE >> 1) + index] ?? 0
      energy += window[index] ** 2
    }
    loud[t] = 10 * Math.log10(energy / SIZE + 1e-9)
    const power = powerSpectrum(window, SIZE, scratch)
    const now = new Float64Array(BANDS)
    for (let band = 0; band < BANDS; band += 1) {
      const [from, centre, to] = [edges[band], edges[band + 1], edges[band + 2]]
      let sum = 0
      let any = false
      for (let k = Math.ceil(from); k <= Math.min(to, SIZE / 2 - 1); k += 1) {
        sum += power[k] * (k < centre ? (k - from) / (centre - from) : (to - k) / (to - centre))
        any = true
      }
      // A band narrower than what the spectrum tells apart has the nearest there is.
      if (!any) sum = power[Math.round(centre)]
      now[band] = Math.log1p(200 * sum / SIZE)
    }
    levels.push(now)
    const before = levels[t - 3]
    if (!before) continue
    for (let band = 0; band < BANDS; band += 1) {
      // Against the loudest of its neighbours: a voice gliding up is nothing that begins.
      const more = now[band] - Math.max(before[band], before[Math.max(0, band - 1)], before[Math.min(BANDS - 1, band + 1)])
      if (more <= 0) continue
      all[t] += more
      if (band < lows) low[t] += more
    }
    if (t >= 3) levels[t - 3] = undefined!
  }
  return { all: evened(all), low: evened(low), loud }
}

/** The mean of `values` around each, `reach` to both sides. */
function around(values: Float64Array, reach: number): Float64Array {
  const sums = new Float64Array(values.length + 1)
  for (let t = 0; t < values.length; t += 1) sums[t + 1] = sums[t] + values[t]
  return values.map((_, t) => {
    const [from, to] = [Math.max(0, t - reach), Math.min(values.length, t + reach + 1)]
    return (sums[to] - sums[from]) / (to - from)
  })
}

/** What stands out of `values`, as much in a quiet part as in a loud one. */
function evened(values: Float64Array): Float64Array {
  const usual = around(values, 40)
  const over = values.map((value, t) => Math.max(0, value - usual[t]))
  const squares = around(over.map(value => value * value), 400)
  const whole = squares.reduce((sum, value) => sum + value, 0) / squares.length
  return over.map((value, t) => value / Math.sqrt(squares[t] + 0.05 * whole + 1e-9))
}

/** `values` at `at`, between its frames too. */
function between(values: ArrayLike<number>, at: number): number {
  const index = Math.floor(at)
  if (index < 0 || index + 1 >= values.length) return 0
  return values[index] + (values[index + 1] - values[index]) * (at - index)
}

/** How alike `values` from `from` to `to` are to themselves so many frames later; 0 is by chance. */
function alike(values: Float64Array, from: number, to: number, most: number): Float64Array {
  const part = values.slice(from, to)
  const mean = part.reduce((sum, value) => sum + value, 0) / part.length
  for (let t = 0; t < part.length; t += 1) part[t] -= mean
  const made = new Float64Array(most + 1)
  for (let lag = 0; lag <= most; lag += 1) {
    let sum = 0
    for (let t = 0; t + lag < part.length; t += 1) sum += part[t] * part[t + lag]
    made[lag] = sum / Math.max(1, part.length - lag)
  }
  const none = made[0] || 1
  return made.map(value => value / none)
}

/** The times between beats that are weighed, frames. */
const PERIODS = Array.from({ length: 180 }, (_, index) => QUICKEST / HOP * (SLOWEST / QUICKEST) ** (index / 179))
/** What is looked for of a beat: its multiples as music puts them together, by twos or by threes, and its parts. */
const TWOS = [1, 2, 4, 8] as const
const THREES = [1, 3, 6] as const
const TIMES = 8

/** How well each of PERIODS goes with `self`. */
function fits(self: Float64Array): number[] {
  return PERIODS.map(period => {
    const at = (times: number) => {
      const reach = Math.max(1, Math.round(period * times * 0.004))
      let best = -Infinity
      for (let by = -reach; by <= reach; by += 1) best = Math.max(best, between(self, period * times + by))
      return best
    }
    const mean = (times: readonly number[]) => times.reduce((sum, each) => sum + at(each), 0) / times.length
    const parts = Math.max(at(0.5), (at(1 / 3) + at(2 / 3)) / 2)
    return (Math.max(mean(TWOS), mean(THREES) - 0.03) + 0.35 * parts) * USUALLY(period)
  })
}
const USUALLY = (period: number) => Math.exp(-0.5 * (Math.log2(period * HOP / USUAL) / 0.75) ** 2)

/** The time between beats all along, a value for every second: changing slowly, if at all. */
function periodsOf(values: Float64Array): number[] {
  const seconds = Math.max(1, Math.ceil(values.length * HOP))
  const most = Math.ceil(PERIODS.at(-1)! * TIMES * 1.005) + 2
  const whole = fits(alike(values, 0, values.length, most))
  const [span, step] = [1200, 200]
  const parts: number[][] = []
  for (let from = 0; from === 0 || from + span / 2 < values.length; from += step) {
    const part = fits(alike(values, from, Math.min(values.length, from + span), Math.min(most, span - 1)))
    parts.push(part.map((value, index) => value + 1.5 * whole[index]))
  }
  let best = parts[0]
  const ways: number[][] = []
  for (const part of parts.slice(1)) {
    const way: number[] = []
    best = part.map((value, index) => {
      let [most, from] = [-Infinity, index]
      for (let other = 0; other < PERIODS.length; other += 1) {
        const score = best[other] - 0.05 * Math.abs(other - index)
        if (score > most) [most, from] = [score, other]
      }
      way.push(from)
      return value + most
    })
    ways.push(way)
  }
  let at = best.indexOf(Math.max(...best))
  const chosen = [at]
  for (const way of ways.toReversed()) chosen.unshift(at = way[at])
  return Array.from({ length: seconds }, (_, second) => PERIODS[chosen[Math.min(chosen.length - 1, Math.max(0, Math.round((second - 6) / 2)))]])
}

/** The beats, frames: one after another about as far apart as `periods` say, where most begins. */
function oneByOne(values: Float64Array, periods: readonly number[]): number[] {
  const count = values.length
  const [score, from] = [new Float64Array(count), new Int32Array(count).fill(-1)]
  for (let t = 0; t < count; t += 1) {
    const period = periods[Math.min(periods.length - 1, Math.floor(t * HOP))]
    let best = 0
    for (let gap = Math.round(period * 0.7); gap <= period * 1.4; gap += 1) {
      const before = t - gap
      if (before < 0) break
      const off = Math.log(gap / period)
      const sum = score[before] - 60 * off * off
      if (sum > best) [best, from[t]] = [sum, before]
    }
    score[t] = values[t] + best
  }
  let last = Math.max(0, count - Math.round(periods.at(-1)!))
  for (let t = last; t < count; t += 1) if (score[t] > score[last]) last = t
  const beats: number[] = []
  for (let t = last; t >= 0; t = from[t]) beats.unshift(t)
  return beats
}

/**
 * The even row of beats nearest `beats`: the time between two and that of one, frames; how far the whole keeps to it
 * (`together`, to 1); and how strongly there is anything that comes again and again, part by part (`strong`).
 */
function evenRow(values: Float64Array, beats: readonly number[]): { period: number, at: number, together: number, strong: number } {
  const gaps = beats.slice(1).map((beat, index) => beat - beats[index]).sort((a, b) => a - b)
  const usual = gaps[gaps.length >> 1]
  // Over the whole length a little too fast a row goes wrong by whole beats: so finely it must be told.
  const step = 1 / (4 * values.length)
  const strength = (rate: number) => [1, 2].reduce((sum, times) => sum + Math.hypot(...turned(values, 0, values.length, rate * times)), 0)
  let [rate, most] = [1 / usual, 0]
  for (let each = 1 / usual * 0.965; each <= 1 / usual * 1.035; each += step) {
    const now = strength(each)
    if (now > most) [rate, most] = [each, now]
  }
  let period = 1 / rate
  // Where in it most begins, all along; then the straight line through what begins about there.
  const fullest = (from: number, to: number) => {
    let [best, place] = [-1, 0]
    for (let share = 0; share < 1; share += 0.025) {
      let sum = 0
      for (let t = (Math.ceil(from / period) + share) * period; t < to; t += period) sum += topAt(values, t)
      if (sum > best) [best, place] = [sum, share]
    }
    return place
  }
  let at = fullest(0, values.length) * period
  for (let round = 0; round < 3; round += 1) {
    let [weight, x, y, xx, xy] = [0, 0, 0, 0, 0]
    for (let index = 0; at + index * period < values.length; index += 1) {
      const near = Math.round(at + index * period)
      let top = near
      for (let t = near - 4; t <= near + 4; t += 1) if ((values[t] ?? 0) > (values[top] ?? 0)) top = t
      const strong = Math.min(4, values[top] ?? 0)
      ;[weight, x, y, xx, xy] = [weight + strong, x + strong * index, y + strong * top, xx + strong * index * index, xy + strong * index * top]
    }
    const down = weight * xx - x * x
    if (down <= 0) break
    period = (weight * xy - x * y) / down
    at = (y - period * x) / weight
  }
  at = ((at % period) + period) % period
  // All of it together is as strong as its parts each by itself only where they keep to one clock.
  const count = Math.max(3, Math.round(values.length / 1200))
  let [whole, parts, strong] = [0, 0, 0]
  for (const times of [1, 2, 4]) {
    whole += Math.hypot(...turned(values, 0, values.length, times / period))
    let sum = 0
    for (let part = 0; part < count; part += 1) {
      const [from, to] = [Math.floor(part * values.length / count), Math.floor((part + 1) * values.length / count)]
      let best = 0
      for (let by = -6; by <= 6; by += 1) best = Math.max(best, Math.hypot(...turned(values, from, to, times / period * (1 + by * 0.01))))
      sum += best
    }
    parts += sum
    strong = Math.max(strong, sum)
  }
  const squares = values.reduce((sum, value) => sum + value * value, 0)
  return { period, at, together: whole / (parts || 1), strong: strong / Math.sqrt(squares * values.length * HOP + 1e-9) }
}

/** How much of `values` from `from` to `to` comes `rate` times a frame, and when: a sum of arrows. */
function turned(values: Float64Array, from: number, to: number, rate: number): [number, number] {
  let [x, y] = [0, 0]
  const turn = 2 * Math.PI * rate
  for (let t = from; t < to; t += 1) {
    if (values[t] === 0) continue
    x += values[t] * Math.cos(turn * t)
    y += values[t] * Math.sin(turn * t)
  }
  return [x, y]
}

/** The most of `values` about `at`. */
function topAt(values: ArrayLike<number>, at: number): number {
  let top = 0
  const near = Math.round(at)
  for (let t = near - 2; t <= near + 2; t += 1) top = Math.max(top, values[t] ?? 0)
  return top
}

/** Music made to a clock keeps so far to it. What does not is taken beat by beat, and must have more to go by: talk has some. Measured. */
const TOGETHER = 0.75
const [STRONG, STRONG_LOOSE] = [1.2, 1.8]
/** Of beats taken one by one so many (share) may be this much unlike the last (12 %), and no more. */
const UNEVEN = 0.15

/** The beats of `samples`, one channel; null where there are none to be sure of. */
export function findBeats(samples: Float32Array, rate: number): Beats | null {
  const { all, low, loud } = struck(samples, rate)
  if (all.length * HOP < 6) return null
  const both = all.map((value, t) => value + 0.6 * low[t])
  const beats = oneByOne(both, periodsOf(both))
  if (beats.length < 12) return null
  const row = evenRow(both, beats)
  const steady = row.together >= TOGETHER
  if (row.strong < (steady ? STRONG : STRONG_LOOSE)) return null
  const top = Float64Array.from(loud).sort()[Math.floor(loud.length * 0.95)]
  const [begins, ends] = [loud.findIndex(value => value > top - 40), loud.findLastIndex(value => value > top - 40)]
  const at = (steady ? Array.from({ length: Math.ceil(all.length / row.period) }, (_, index) => row.at + index * row.period) : beats).filter(beat => beat >= begins - 3 && beat <= ends + 3)
  const gaps = at.slice(1).map((beat, index) => beat - at[index])
  if (gaps.length < 8 || gaps.slice(1).filter((gap, index) => Math.abs(gap / gaps[index] - 1) > 0.12).length > UNEVEN * gaps.length) return null
  const bars = barsOf(samples, rate, at, low, both)
  return { at: at.map(beat => Math.max(0, Math.round((beat * HOP - LATE) * 1000) / 1000)), ...bars, loud: loudIn(loud, at, bars) }
}

/** How loud each bar is among the others: 0 quiet, 1 as usual, 2 as loud as it gets. The first is from the first whole bar on. */
function loudIn(loud: Float64Array, beats: readonly number[], { bar, first }: Pick<Beats, 'bar' | 'first'>): number[] {
  const bars: number[] = []
  for (let index = first; index < beats.length; index += bar) {
    const [from, to] = [Math.max(0, Math.floor(beats[index])), Math.floor(beats[index + bar] ?? loud.length)]
    let sum = 0
    for (let t = from; t < to; t += 1) sum += 10 ** (loud[t] / 10)
    bars.push(10 * Math.log10(sum / Math.max(1, to - from) + 1e-9))
  }
  // A bar by itself says little: by two to each side.
  const smooth = bars.map((_, index) => { const near = bars.slice(Math.max(0, index - 2), index + 3).sort((a, b) => a - b); return near[near.length >> 1] })
  const sorted = smooth.toSorted((a, b) => a - b)
  const [quietest, loudest] = [sorted[Math.floor(sorted.length * 0.05)], sorted[Math.floor(sorted.length * 0.95)]]
  if (!(loudest - quietest > 3)) return bars.map(() => 1)
  return inParts(smooth.map(value => (value > loudest - Math.min(2.5, (loudest - quietest) / 3) ? 2 : value < loudest - Math.max(6, (loudest - quietest) * 0.6) ? 0 : 1)))
}

/** A part of a piece has so many bars at least. */
const PART = 4

/** `levels` with what is shorter than a part gone into the one beside it that is most like it, the longer of two. */
function inParts(levels: readonly number[]): number[] {
  const runs: { level: number, count: number }[] = []
  for (const level of levels) {
    const last = runs.at(-1)
    if (last?.level === level) last.count += 1
    else runs.push({ level, count: 1 })
  }
  while (runs.length > 1) {
    const least = Math.min(...runs.map(({ count }) => count))
    if (least >= PART) break
    const index = runs.findIndex(({ count }) => count === least)
    const own = runs[index]
    const into = [runs[index - 1], runs[index + 1]].filter(Boolean).sort((a, b) => Math.abs(a.level - own.level) - Math.abs(b.level - own.level) || b.count - a.count)[0]
    into.count += own.count
    runs.splice(index, 1)
    // Two alike may now be beside each other.
    if (index > 0 && runs[index]?.level === runs[index - 1].level) runs[index - 1].count += runs.splice(index, 1)[0].count
  }
  return runs.flatMap(({ level, count }) => Array.from({ length: count }, () => level))
}

/** How many beats a bar has, and which begins one: where the harmony changes and the low drum is. */
function barsOf(samples: Float32Array, rate: number, beats: readonly number[], low: Float64Array, both: Float64Array): { bar: number, first: number } {
  const size = 4096
  const scratch = { real: new Float64Array(size), imag: new Float64Array(size) }
  const window = new Float32Array(size)
  const keys = beats.map((beat, index) => {
    const made = new Float64Array(12)
    const end = beats[index + 1] ?? beat + (beat - beats[index - 1])
    for (const part of [0.35, 0.75]) {
      const middle = Math.round((beat + (end - beat) * part) * HOP * rate)
      for (let k = 0; k < size; k += 1) window[k] = samples[middle - (size >> 1) + k] ?? 0
      const power = powerSpectrum(window, size, scratch)
      for (let k = Math.ceil(65 * size / rate); k < 2000 * size / rate; k += 1) made[((Math.round(12 * Math.log2(k * rate / size / 440)) % 12) + 12) % 12] += Math.sqrt(power[k])
    }
    const length = Math.hypot(...made) || 1
    return made.map(value => value / length)
  })
  const features = [
    beats.map((_, index) => (index === 0 ? 0 : 1 - keys[index].reduce((sum, value, key) => sum + value * keys[index - 1][key], 0))),
    beats.map(beat => topAt(low, beat)),
    beats.map(beat => topAt(both, beat)),
  ].map(values => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    const spread = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length) || 1
    return values.map(value => Math.min(3, (value - mean) / spread))
  })
  const weights = [1, 0.5, 0.3]
  const marks = beats.map((_, index) => features.reduce((sum, values, which) => sum + weights[which] * values[index], 0))
  let best = { bar: 4, first: 0, score: -Infinity }
  for (const bar of [4, 3]) {
    for (let first = 0; first < bar; first += 1) {
      const own = marks.filter((_, index) => index % bar === first)
      const score = own.reduce((sum, value) => sum + value, 0) / own.length * Math.sqrt(own.length) - (bar === 3 ? 2 : 0)
      if (score > best.score) best = { bar, first, score }
    }
  }
  return { bar: best.bar, first: best.first }
}
