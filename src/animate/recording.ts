// What was read off a face in a video, as a film keeps it: what she would be set to for it, moment by moment, as
// numbers. The video itself is not kept. It is read once (faceReader.ts, performance.ts); from then on a film has
// only this, so that it moves the same wherever it is played or exported.

/** How often a second it is known. */
export const RECORDED_RATE = 30
/** The longest there is, seconds. */
export const LONGEST_RECORDING = 10 * 60
/** What is known of it, each as the player's own control of that name; and how surely a face was there, 0 to 1. */
export const CURVES = ['headYaw', 'headPitch', 'headRoll', 'gazeX', 'gazeY', 'lidL', 'lidR', 'browLift', 'eyeSmile', 'eyeWide', 'lipCurve', 'jaw', 'mouthWide', 'mouthRound', 'here'] as const
export type Curve = (typeof CURVES)[number]

/** As far as each goes; what a value is at rest is 0, but the lids' and that a face is there. */
const LIMITS: Record<Curve, readonly [number, number]> = { headYaw: [-1, 1], headPitch: [-1, 1], headRoll: [-1, 1], gazeX: [-1, 1], gazeY: [-1, 1], lidL: [0, 1], lidR: [0, 1], browLift: [-1, 1], eyeSmile: [0, 1], eyeWide: [0, 1], lipCurve: [-1, 1], jaw: [0, 1], mouthWide: [0, 1], mouthRound: [0, 1], here: [0, 1] }
export const restOf = (curve: Curve): number => (curve === 'lidL' || curve === 'lidR' || curve === 'here' ? 1 : 0)
export const limited = (curve: Curve, value: number): number => Math.max(LIMITS[curve][0], Math.min(LIMITS[curve][1], value))

export interface Recording {
  /** What its file was called. */
  name: string
  seconds: number
  /** Each `RECORDED_RATE` a second, in thousandths; what is at rest all along is left out. */
  curves: Partial<Record<Curve, readonly number[]>>
  /** When both eyes are shut in a blink, seconds: too short for the lids' curves, which go on over them. */
  blinks: readonly number[]
}

/** How many values each curve of `seconds` has. */
export const lengthFor = (seconds: number): number => Math.floor(seconds * RECORDED_RATE + 1e-6) + 1

/** What is wrong with `recording`, or null. */
export function wrongRecording(recording: unknown): string | null {
  const { name, seconds, curves, blinks } = (typeof recording === 'object' && recording !== null ? recording : {}) as Partial<Recording>
  if (typeof name !== 'string' || typeof seconds !== 'number' || !(seconds > 0 && seconds <= LONGEST_RECORDING)) return `a recording has a name, and is at most ${LONGEST_RECORDING} seconds long`
  if (typeof curves !== 'object' || curves === null || Array.isArray(curves)) return 'a recording has curves'
  const length = lengthFor(seconds)
  for (const [curve, values] of Object.entries(curves)) if (!CURVES.includes(curve as Curve) || !Array.isArray(values) || values.length !== length || !values.every(value => Number.isInteger(value) && Math.abs(value) <= 1000)) return `${curve} is no curve of it`
  return Array.isArray(blinks) && blinks.every((at, index) => typeof at === 'number' && at >= 0 && at <= seconds && at > (blinks[index - 1] ?? -1)) ? null : 'its blinks must be times in it, one after another'
}

/** `curve` of `recording` at `time`, seconds into it; before its beginning and after its end as it is there. */
export function recordedAt({ curves }: Pick<Recording, 'curves'>, curve: Curve, time: number): number {
  const values = curves[curve]
  if (!values?.length) return restOf(curve)
  const at = Math.max(0, Math.min(values.length - 1, time * RECORDED_RATE))
  const [index, share] = [Math.floor(at), at % 1]
  const from = values[index]
  return (from + ((values[index + 1] ?? from) - from) * share) / 1000
}
