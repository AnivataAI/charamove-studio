// When each sound of what is said is heard: the text's sounds laid along a voice, without a model.
// How each kind of sound is in this voice is learnt from the voice itself: laid out roughly at
// first, each round learns from the last and lays them out better.

import { analyzeVoiceFrame } from '../../player/src/voice/analysis.ts'
import { powerSpectrum } from '../../player/src/voice/spectrum.ts'

/** Kinds of sound told apart: the vowels, hums (M), stops without voice (T) and with it (D), hisses (S), glides (R), silence. */
export type Sound = 'a' | 'i' | 'u' | 'e' | 'o' | 'M' | 'T' | 'D' | 'S' | 'R' | '_'

export interface Unit {
  sound: Sound
  /** How long it usually is, seconds; a vowel's: how many times as long as a plain one. */
  usual: number
  /** Frames it takes at the least. */
  least: number
  /** What leaving it out costs, when it may be. */
  skip?: number
}

/** Seconds a frame. */
export const HOP = 0.01
const BANDS = 26
/** Loudness (dB) under which no voice is taken to be there. */
const SILENT = -60
const KEPT = 13
const DIMS = KEPT * 2

type Shapes = Record<'open' | 'wide' | 'round' | 'narrow' | 'closed', number>

export interface Heard {
  /** What each frame sounds like, and how that changes. */
  frames: Float64Array[]
  /** How loud, dB under the loud parts of it. */
  loud: Float64Array
  /** How far each frame sounds like each shape of a mouth. */
  shapes: Shapes[]
}

const mel = (hertz: number) => 2595 * Math.log10(1 + hertz / 700)
const hertz = (mels: number) => 700 * (10 ** (mels / 2595) - 1)
const isVowel = (sound: Sound) => sound === 'a' || sound === 'i' || sound === 'u' || sound === 'e' || sound === 'o'

/** Listens to a voice, one channel, frame by frame. */
export function listen(samples: Float32Array, rate: number): Heard {
  const size = 2 ** Math.round(Math.log2(rate * 0.032))
  const count = Math.max(1, Math.floor(samples.length / rate / HOP))
  const edges = Array.from({ length: BANDS + 2 }, (_, index) => hertz(mel(80) + (mel(7600) - mel(80)) * index / (BANDS + 1)) / (rate / size))
  const waves = Array.from({ length: KEPT }, (_, k) => Float64Array.from({ length: BANDS }, (_, band) => Math.cos(Math.PI * k * (band + 0.5) / BANDS)))
  const plain: Float64Array[] = []
  const loud = new Float64Array(count)
  const window = new Float32Array(size)
  for (let t = 0; t < count; t += 1) {
    const middle = Math.round((t + 0.5) * HOP * rate)
    let energy = 0
    for (let index = 0; index < size; index += 1) {
      window[index] = samples[middle - (size >> 1) + index] ?? 0
      energy += window[index] ** 2
    }
    loud[t] = 10 * Math.log10(energy / size + 1e-9)
    const power = powerSpectrum(window, size)
    const frame = new Float64Array(KEPT)
    for (let band = 0; band < BANDS; band += 1) {
      const [low, centre, high] = [edges[band], edges[band + 1], edges[band + 2]]
      let sum = 0
      for (let k = Math.ceil(low); k <= Math.min(high, size / 2 - 1); k += 1) sum += power[k] * (k < centre ? (k - low) / (centre - low) : (high - k) / (high - centre))
      const level = Math.log(sum + 1e-7)
      for (let k = 1; k < KEPT; k += 1) frame[k] += level * waves[k][band]
    }
    frame[0] = loud[t]
    plain.push(frame)
  }
  // Twice over: the second time the speaker is known from the first, for which every third frame does.
  const shapes: Shapes[] = []
  let state: ReturnType<typeof analyzeVoiceFrame>['state'] | undefined
  for (const pass of [0, 1]) {
    const step = pass === 0 ? 3 : 1
    for (let t = 0; t < count; t += step) {
      const end = Math.round((t + 0.5) * HOP * rate) + (size >> 1)
      const heard = analyzeVoiceFrame({ samples: samples.subarray(Math.max(0, end - size), end), sampleRate: rate, seconds: HOP * step }, state)
      state = heard.state
      if (pass === 1) shapes.push(heard.features.scores)
    }
  }
  // Where nothing at all is said, nothing is loud.
  const top = Math.max(SILENT, Float64Array.from(loud).sort()[Math.floor(count * 0.95)])
  const frames = plain.map((frame, t) => {
    const [before, after] = [plain[Math.max(0, t - 2)], plain[Math.min(count - 1, t + 2)]]
    const made = new Float64Array(DIMS)
    for (let k = 0; k < KEPT; k += 1) {
      made[k] = k === 0 ? Math.max(-50, frame[0] - top) : frame[k]
      made[KEPT + k] = k === 0 ? Math.max(-30, Math.min(30, after[0] - before[0])) : after[k] - before[k]
    }
    return made
  })
  return { frames, loud: loud.map(value => value - top), shapes }
}

/** Weights: of the first reading in the first round and after it, and of a length unlike the usual. */
const FIRST = 2
const AFTER = 1
const LENGTH = 30
/** How far (frames) an end is looked for from where the round before had it: less once they have settled. */
const REACHES = [3000, 500, 500, 500]
const LAST_REACH = 150
const LONGEST_VOWEL = 500
const LONGEST_OTHER = 40

/** What a frame says of each kind of sound before anything is learnt of this voice: a cost. */
function told({ loud, shapes }: Heard): Record<Sound, (t: number) => number> {
  const cost = (share: number) => -Math.log(0.08 + Math.max(0, Math.min(1, share)))
  return {
    a: t => cost(shapes[t].open),
    i: t => cost(shapes[t].wide),
    e: t => cost(shapes[t].wide * 0.8 + shapes[t].open * 0.3),
    u: t => cost(shapes[t].round * 0.8 + shapes[t].wide * 0.2 + shapes[t].open * 0.2),
    o: t => cost(shapes[t].round * 0.8 + shapes[t].open * 0.3),
    M: t => cost(shapes[t].closed + (loud[t] < -8 ? 0.25 : 0)),
    S: t => cost(shapes[t].narrow + (loud[t] < -25 ? 0.3 : 0)),
    T: t => cost(loud[t] < -18 ? 0.8 : 0.15),
    D: t => cost(loud[t] < -9 ? 0.6 : 0.2),
    R: t => cost(loud[t] < -5 ? 0.5 : 0.3),
    _: t => cost(loud[t] < -28 ? 1 : 0),
  }
}

/** Between which frames a unit is looked for, and where the line it is of begins and ends as far as is known. */
export interface Within { line: number, from: number, to: number, begins: number, ends: number }

/** Where each unit begins, seconds, and one more: where the last ends. One left out begins where the next does. `within`: of each, where it can be. */
export function align(heard: Heard, asked: readonly Unit[], rounds = 12, within?: readonly Within[]): number[] {
  const { frames, loud } = heard
  const total = frames.length
  const units: Unit[] = []
  let at = [0]
  // Those of one line go together; without lines all do.
  for (let first = 0, past = 0; first < asked.length; first = past) {
    const line = within?.[first]
    while (past < asked.length && within?.[past].line === line?.line) past += 1
    const own = asked.slice(first, past)
    const [begins, ends] = line ? [line.begins, line.ends] : [0, total]
    // How long a vowel is here: what sounds, less the rest, shared among them.
    let [vowels, others, sounding] = [0, 0, 0]
    for (const { sound, usual } of own) if (isVowel(sound)) vowels += usual; else if (sound !== '_') others += usual
    for (let t = begins; t < ends; t += 1) if (loud[t] > -35) sounding += HOP
    const each = Math.max(0.05, Math.min(1.5, (sounding - others) / Math.max(1, vowels)))
    const sized = own.map(unit => (isVowel(unit.sound) ? { ...unit, usual: each * unit.usual } : unit))
    units.push(...sized)
    // To begin with, what sounds is shared out among what is said.
    const all = sized.reduce((sum, { sound, usual }) => sum + (sound === '_' ? 0 : usual), 0) || 1
    let [given, passed, t] = [0, 0, begins]
    if (line) at[first] = begins
    for (const { sound, usual } of sized) {
      given += sound === '_' ? 0 : usual
      while (t < ends && passed < given / all * sounding - 1e-9) passed += loud[t++] > -35 ? HOP : 0
      at.push(t)
    }
  }
  at[units.length] = total

  const mean0 = new Float64Array(DIMS)
  const spread0 = new Float64Array(DIMS)
  for (const frame of frames) for (let d = 0; d < DIMS; d += 1) mean0[d] += frame[d] / total
  for (const frame of frames) for (let d = 0; d < DIMS; d += 1) spread0[d] += (frame[d] - mean0[d]) ** 2 / total + 1e-9 / total
  const reading = told(heard)
  const kinds = [...new Set(units.map(({ sound }) => sound))]

  for (let round = -1; round < rounds; round += 1) {
    const costs = new Map<Sound, Float64Array>()
    const learnt = round < 0 ? null : learn(units, at, heard)
    for (const kind of kinds) {
      const sums = new Float64Array(total + 1)
      const known = learnt && voiceOf(learnt.get(kind), mean0, spread0)
      for (let t = 0; t < total; t += 1) {
        let cost = FIRST * reading[kind](t)
        if (known) {
          cost = known.norm
          const frame = frames[t]
          for (let d = 0; d < DIMS; d += 1) cost += (frame[d] - known.mean[d]) ** 2 * known.inverse[d]
          cost = cost / 2 + AFTER * reading[kind](t)
        }
        // Quiet has no vowel in it, and a silence no voice.
        if (kind === '_') cost += Math.max(0, loud[t] + 28) * 0.8
        else if (isVowel(kind) || kind === 'M' || kind === 'R') cost += Math.max(0, -38 - loud[t]) * 0.6
        if (kind !== '_' && loud[t] < -45) cost += 3
        sums[t + 1] = sums[t] + cost
      }
      costs.set(kind, sums)
    }
    // At first any place in its line will do: where much is heard after its words, they were spread far too wide.
    const next = through(units, costs, at, total, within && round < 0 ? total : REACHES[round + 1] ?? LAST_REACH, within)
    if (!next) break
    const same = round >= 0 && next.every((t, index) => t === at[index])
    at = next
    if (same) break
  }
  return at.map(t => t * HOP)
}

interface Sums { count: number, sum: Float64Array, squares: Float64Array }

function learn(units: readonly Unit[], at: readonly number[], { frames, loud }: Heard): Map<Sound, Sums> {
  const learnt = new Map<Sound, Sums>()
  const add = (kind: Sound, frame: Float64Array) => {
    let had = learnt.get(kind)
    if (!had) learnt.set(kind, had = { count: 0, sum: new Float64Array(DIMS), squares: new Float64Array(DIMS) })
    had.count += 1
    for (let d = 0; d < DIMS; d += 1) {
      had.sum[d] += frame[d]
      had.squares[d] += frame[d] ** 2
    }
  }
  for (const [index, { sound }] of units.entries()) {
    // Not its very edges, where it passes into the next.
    const cut = at[index + 1] - at[index] > 6 ? 1 : 0
    for (let t = at[index] + cut; t < at[index + 1] - cut; t += 1) if (sound !== '_' || loud[t] < -25) add(sound, frames[t])
  }
  for (const [t, frame] of frames.entries()) if (loud[t] < -40) add('_', frame)
  return learnt
}

/** How a kind sounds in this voice, leaning on the whole voice where little of it was heard. */
function voiceOf(sums: Sums | undefined, mean0: Float64Array, spread0: Float64Array): { mean: Float64Array, inverse: Float64Array, norm: number } {
  const count = sums?.count ?? 0
  const mean = new Float64Array(DIMS)
  const inverse = new Float64Array(DIMS)
  let norm = 0
  for (let d = 0; d < DIMS; d += 1) {
    mean[d] = ((sums?.sum[d] ?? 0) + 2 * mean0[d]) / (count + 2)
    const own = count > 1 ? sums!.squares[d] / count - (sums!.sum[d] / count) ** 2 : spread0[d]
    const spread = Math.max(spread0[d] * 0.05, (count * own + 12 * spread0[d] * 0.6) / (count + 12))
    inverse[d] = 1 / spread
    norm += Math.log(spread)
  }
  return { mean, inverse, norm }
}

/** The cheapest way through all units in turn, each of a length that costs by how unusual it is. */
function through(units: readonly Unit[], costs: ReadonlyMap<Sound, Float64Array>, was: readonly number[], total: number, reach: number, within?: readonly Within[]): number[] | null {
  let best = new Float64Array(total + 1).fill(Infinity)
  best[0] = 0
  const back: Int32Array[] = []
  const lows: number[] = []
  let [low, high] = [0, 0]
  for (const [index, unit] of units.entries()) {
    const { sound, usual, least, skip } = unit
    const sums = costs.get(sound)!
    const next = new Float64Array(total + 1).fill(Infinity)
    const last = index === units.length - 1
    // Its end is looked for about where it was.
    const [least0, most0] = within ? [within[index].from, within[index].to] : [0, total]
    const [from, to] = last ? [total, total] : [Math.max(low, was[index + 1] - reach, least0), Math.min(total, was[index + 1] + reach, most0)]
    if (from > to) return null
    const begun = new Int32Array(to - from + 1).fill(-1)
    if (sound === '_') {
      let [cheapest, beginning] = [Infinity, -1]
      let looked = low
      for (let t = from; t <= to; t += 1) {
        for (; looked <= Math.min(high, t - least); looked += 1) if (best[looked] - sums[looked] < cheapest) [cheapest, beginning] = [best[looked] - sums[looked], looked]
        if (beginning >= 0) [next[t], begun[t - from]] = [cheapest + sums[t], beginning]
        if (skip !== undefined && best[t] + skip <= next[t]) [next[t], begun[t - from]] = [best[t] + skip, t]
      }
    } else {
      const vowel = isVowel(sound)
      const most = vowel ? LONGEST_VOWEL : LONGEST_OTHER
      const spread = vowel ? 1 : 0.5
      const unusual = Float64Array.from({ length: most + 1 }, (_, length) => LENGTH * (Math.log(Math.max(1, length) * HOP / usual) / spread) ** 2 / 2)
      // What beginning there costs, and the least it costs anywhere up to there: longer than usual only costs
      // more, so once that cannot be made up for no earlier beginning is looked at.
      const before = new Float64Array(high - low + 1)
      const lowest = new Float64Array(high - low + 1)
      for (let start = low; start <= high; start += 1) {
        before[start - low] = best[start] - sums[start]
        lowest[start - low] = start === low ? before[0] : Math.min(lowest[start - low - 1], before[start - low])
      }
      const plain = usual / HOP
      for (let t = from; t <= to; t += 1) {
        let cheapest = Infinity
        let beginning = -1
        const earliest = Math.max(low, t - most)
        for (let start = Math.min(high, t - least); start >= earliest; start -= 1) {
          const extra = unusual[t - start]
          const cost = before[start - low] + extra
          if (cost < cheapest) {
            cheapest = cost
            beginning = start
          } else if (t - start > plain && lowest[start - low] + extra >= cheapest) {
            break
          }
        }
        if (beginning >= 0) [next[t], begun[t - from]] = [cheapest + sums[t], beginning]
      }
    }
    best = next
    back.push(begun)
    lows.push(from)
    ;[low, high] = [from, to]
  }
  if (best[total] === Infinity) return null
  const at = [total]
  for (let index = units.length - 1; index >= 0; index -= 1) at.unshift(back[index][at[0] - lows[index]])
  return at
}
