// What a face in a video does, made into what she would be set to for it (recording.ts). What is measured is how
// someone's own face is, held as they hold their camera: how it mostly is counts as at rest, and from there on how
// far it goes is how far she goes. As seen in the picture: what goes to its left goes to hers.

import type { Face, Seen } from './face.ts'
import type { Curve, Recording } from './recording.ts'
import { headRollForRadians } from '@myriad-you/figure-player/internals'
import { CURVES, lengthFor, limited, RECORDED_RATE, restOf } from './recording.ts'

/** How far a head turns and nods, as it is measured, for hers to go all the way, degrees. */
const [TURN, NOD] = [23, 18]
/** A face not seen for no longer than this went on meanwhile, seconds; longer, and she goes back to what she does by herself. */
const GAP = 0.4
/** How long she takes from the one to the other, seconds. */
const PASS = 0.25
/** A blink is no longer than this, seconds. */
const BLINK = 0.45
/** Eyes this far open are neither shut for a blink nor still in one. */
const [SHUT, OPEN] = [0.45, 0.8]
/** As few faces as this, of the pictures, are none. */
const FEWEST = 0.1

const mean = (...values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
/** Of `values`, the one that `share` of them are no greater than. */
function lower(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
}

/** What is measured of a face, each a number that goes up with what it is called. */
const MEASURES = {
  // Degrees: to the picture's right, up, and over to its right.
  yaw: ({ matrix: m }) => Math.atan2(-m[2], Math.hypot(m[6], m[10])) * 180 / Math.PI,
  pitch: ({ matrix: m }) => -Math.atan2(m[6], m[10]) * 180 / Math.PI,
  roll: ({ matrix: m }) => -Math.atan2(m[1], m[0]) * 180 / Math.PI,
  // The eye on the picture's left is the one's right.
  shutL: ({ scores }) => scores.eyeBlinkRight,
  shutR: ({ scores }) => scores.eyeBlinkLeft,
  lookX: ({ scores: s }) => mean(s.eyeLookInRight, s.eyeLookOutLeft) - mean(s.eyeLookOutRight, s.eyeLookInLeft),
  lookY: ({ scores: s }) => mean(s.eyeLookDownLeft, s.eyeLookDownRight) - mean(s.eyeLookUpLeft, s.eyeLookUpRight),
  brow: ({ scores: s }) => 0.6 * s.browInnerUp + 0.4 * mean(s.browOuterUpLeft, s.browOuterUpRight) - 0.8 * mean(s.browDownLeft, s.browDownRight),
  smile: ({ scores: s }) => mean(s.mouthSmileLeft, s.mouthSmileRight),
  frown: ({ scores: s }) => mean(s.mouthFrownLeft, s.mouthFrownRight),
  squint: ({ scores: s }) => mean(s.eyeSquintLeft, s.eyeSquintRight),
  wide: ({ scores: s }) => mean(s.eyeWideLeft, s.eyeWideRight),
  jaw: ({ scores: s }) => s.jawOpen,
  round: ({ scores: s }) => Math.max(s.mouthPucker, s.mouthFunnel),
  stretch: ({ scores: s }) => mean(s.mouthStretchLeft, s.mouthStretchRight),
} as const satisfies Record<string, (face: Face) => number>
type Measure = keyof typeof MEASURES
const measures = Object.keys(MEASURES) as Measure[]

/** How much of what is quicker than she could show, or was never there, is taken out, seconds. */
const SMOOTH: Record<Measure, number> = { yaw: 0.05, pitch: 0.05, roll: 0.05, shutL: 0.015, shutR: 0.015, lookX: 0.03, lookY: 0.03, brow: 0.05, smile: 0.05, frown: 0.05, squint: 0.05, wide: 0.05, jaw: 0.022, round: 0.03, stretch: 0.03 }

/** `values` with each made of those about it, as many before it as after: nothing comes later for it. */
function smoothed(values: readonly number[], seconds: number): number[] {
  const width = seconds * RECORDED_RATE
  const reach = Math.ceil(width * 3)
  const weights = Array.from({ length: reach * 2 + 1 }, (_, index) => Math.exp(-((index - reach) ** 2) / (2 * width * width)))
  return values.map((_, at) => {
    let [sum, all] = [0, 0]
    for (let by = -reach; by <= reach; by += 1) {
      const value = values[at + by]
      if (value === undefined) continue
      sum += value * weights[by + reach]
      all += weights[by + reach]
    }
    return sum / all
  })
}

/** Where a value mostly is, as far from `usual` as `most` at the most. */
const restIn = (values: readonly number[], share: number, usual: number, most: number) => Math.max(usual - most, Math.min(usual + most, lower(values, share)))
/** How far `value` has gone from `rest` toward `full`, 0 and up. */
const past = (value: number, rest: number, full: number) => Math.max(0, (value - rest) / (full - rest))

/**
 * What she is set to for what was `seen` in a video of `seconds`, called `name`; throws `no-face` where there is
 * hardly a face in it.
 */
export function recordingOf(seen: readonly Seen[], seconds: number, name: string): Recording {
  const found = seen.flatMap(({ at, face }) => (face ? [{ at, values: Object.fromEntries(measures.map(measure => [measure, MEASURES[measure](face)])) as Record<Measure, number> }] : [])).filter(({ values }) => measures.every(measure => Number.isFinite(values[measure])))
  if (found.length < 2 || found.length < seen.length * FEWEST) throw new Error('no-face')
  const length = lengthFor(seconds)

  // Evenly, whatever the video's own frames were: between two faces found, on the way from one to the other.
  const grid = Object.fromEntries(measures.map(measure => [measure, [] as number[]])) as Record<Measure, number[]>
  const here: number[] = []
  let index = 0
  for (let step = 0; step < length; step += 1) {
    const at = step / RECORDED_RATE
    while (index < found.length - 2 && found[index + 1].at <= at) index += 1
    const [a, b] = [found[index], found[index + 1]]
    const share = Math.max(0, Math.min(1, (at - a.at) / Math.max(1e-6, b.at - a.at)))
    for (const measure of measures) grid[measure].push(a.values[measure] + (b.values[measure] - a.values[measure]) * share)
    // Longer gone, she is on her way from what was seen, or back to it.
    const away = at < a.at ? a.at - at : at > b.at ? at - b.at : b.at - a.at > GAP ? Math.min(at - a.at, b.at - at) : 0
    const only = at < a.at || at > b.at ? away > GAP / 2 : away > 0
    here.push(only ? Math.max(0, 1 - away / PASS) : 1)
  }
  // Gone for good at an end, it goes from the last that was seen as well.
  for (let step = 1; step < length; step += 1) here[step] = Math.max(here[step], here[step - 1] - 1 / (PASS * RECORDED_RATE))
  for (let step = length - 2; step >= 0; step -= 1) here[step] = Math.max(here[step], here[step + 1] - 1 / (PASS * RECORDED_RATE))
  for (const measure of measures) grid[measure] = smoothed(grid[measure], SMOOTH[measure])

  const all = Object.fromEntries(measures.map(measure => [measure, found.map(({ values }) => values[measure])])) as Record<Measure, number[]>
  // Straight ahead is where the camera is, or a little aside of it; a camera may be held low or high.
  const rest = {
    yaw: restIn(all.yaw, 0.5, 0, 8), pitch: restIn(all.pitch, 0.5, 0, 16), roll: restIn(all.roll, 0.5, 0, 8),
    lookX: restIn(all.lookX, 0.5, 0, 0.15), lookY: restIn(all.lookY, 0.5, 0, 0.25), brow: lower(all.brow, 0.5),
    smile: restIn(all.smile, 0.2, 0, 0.2), frown: restIn(all.frown, 0.3, 0, 0.2), squint: restIn(all.squint, 0.3, 0, 0.5), wide: restIn(all.wide, 0.5, 0, 0.3),
    jaw: restIn(all.jaw, 0.1, 0, 0.1), round: restIn(all.round, 0.3, 0, 0.5), stretch: restIn(all.stretch, 0.3, 0, 0.3),
  }
  /** How far open an eye is: narrow ones never seem quite shut, and wide ones not quite open. */
  const lids = (measure: 'shutL' | 'shutR', other: 'shutL' | 'shutR') => {
    const open = Math.max(0.12, Math.min(0.5, lower(all[measure], 0.2) + 0.08))
    const most = lower(all[measure], 0.99)
    const shut = Math.max(open + 0.3, Math.min(0.65, most * 0.8))
    // One that is shut alone is read as less shut than two are: by how far it is from the other it is more.
    return grid[measure].map((value, step) => 1 - Math.max(0, Math.min(1, past(value + Math.max(0, value - grid[other][step] - 0.25), open, shut))))
  }
  const [lidL, lidR] = [lids('shutL', 'shutR'), lids('shutR', 'shutL')]
  const blinks = blinksOut(lidL, lidR, here, seconds)

  const values = (make: (step: number) => number) => Array.from({ length }, (_, step) => make(step))
  const smile = values(step => past(grid.smile[step], rest.smile + 0.05, 0.85))
  const curves: Record<Curve, number[]> = {
    headYaw: values(step => (grid.yaw[step] - rest.yaw) / TURN),
    headPitch: values(step => (grid.pitch[step] - rest.pitch) / NOD),
    headRoll: values(step => headRollForRadians((grid.roll[step] - rest.roll) * Math.PI / 180)),
    gazeX: values(step => (grid.lookX[step] - rest.lookX) * 1.8),
    // Lids that come down look like eyes that do.
    gazeY: values(step => (grid.lookY[step] - rest.lookY) * 1.8 * Math.min(1, mean(lidL[step], lidR[step]) * 1.5)),
    lidL, lidR,
    // From wherever they are at rest, up as far as is left above that.
    browLift: values(step => { const by = grid.brow[step] - rest.brow; return by / (by > 0 ? Math.max(0.35, 0.9 - rest.brow) : 0.55) }),
    eyeSmile: values(step => 0.6 * Math.min(1, smile[step]) * (0.5 + 0.5 * Math.min(1, past(grid.squint[step], rest.squint, rest.squint + 0.3)))),
    eyeWide: values(step => past(grid.wide[step], rest.wide + 0.05, rest.wide + 0.5)),
    lipCurve: values(step => 0.85 * smile[step] - 1.2 * past(grid.frown[step], rest.frown + 0.05, 0.9)),
    jaw: values(step => past(grid.jaw[step], rest.jaw + 0.03, rest.jaw + 0.55)),
    mouthWide: values(step => 0.9 * past(grid.stretch[step], rest.stretch + 0.05, rest.stretch + 0.6) + 0.35 * smile[step]),
    mouthRound: values(step => past(grid.round[step], rest.round + 0.08, 0.95)),
    here,
  }
  return {
    name, seconds, blinks,
    curves: Object.fromEntries(CURVES.flatMap(curve => {
      const made = curves[curve].map(value => Math.round(limited(curve, value) * 1000))
      return made.every(value => value === restOf(curve) * 1000) ? [] : [[curve, made]]
    })),
  }
}

/**
 * Takes the blinks out of the lids' curves, and gives when each has the eyes shut: eased as a pose is, they never
 * would be in so short a time. An eye shut alone is a wink, and one shut longer is shut: they stay.
 */
function blinksOut(lidL: number[], lidR: number[], here: readonly number[], seconds: number): number[] {
  const blinks: number[] = []
  const shut = (step: number) => lidL[step] < SHUT && lidR[step] < SHUT && here[step] > 0.5
  const open = (step: number) => Math.min(lidL[step], lidR[step]) > OPEN
  for (let step = 0; step < lidL.length; step += 1) {
    if (!shut(step)) continue
    let [from, to] = [step, step]
    while (from > 0 && !open(from) && lidL[from - 1] + lidR[from - 1] > lidL[from] + lidR[from] - 0.001) from -= 1
    while (to < lidL.length - 1 && shut(to + 1)) to += 1
    const last = to
    while (to < lidL.length - 1 && !open(to) && lidL[to + 1] + lidR[to + 1] > lidL[to] + lidR[to] - 0.001) to += 1
    // As long as it is more than half shut.
    if ((last - step + 1) / RECORDED_RATE <= BLINK / 2 && (to - from) / RECORDED_RATE <= BLINK * 1.6) {
      let lowest = step
      for (let at = step; at <= last; at += 1) if (lidL[at] + lidR[at] < lidL[lowest] + lidR[lowest]) lowest = at
      const at = Math.min(seconds, Math.round(lowest / RECORDED_RATE * 1000) / 1000)
      if (at - (blinks.at(-1) ?? -1) > 0.15) blinks.push(at)
      for (const lid of [lidL, lidR]) {
        const [a, b] = [from > 0 ? lid[from] : lid[to], to < lid.length - 1 ? lid[to] : lid[from]]
        for (let at = from; at <= to; at += 1) lid[at] = a + (b - a) * (to > from ? (at - from) / (to - from) : 0)
      }
    }
    step = Math.max(last, to)
  }
  return blinks
}
