// A gesture's arm with one joint put elsewhere, as the edit program's `arm` step makes it (docs/edit-record.md §4.15
// in the player, edit/src/arm.rs): what is seen before a save is what the save makes. Step for step the same sums.

import type { Point } from './skeleton.ts'

type P3 = [number, number, number]
interface Joints { s: P3, e: P3, w: P3 }
type Named = Record<'shoulder' | 'elbow' | 'wrist', readonly number[]>

/** The parts of a gesture's model (docs/format.md §5.3.6) that go by its bones. */
export interface ArmModel {
  upper: number
  fore: number
  rest: Named
  raised: Named
  cuff?: number
  bare?: unknown
  bareShift?: number
  radius?: readonly number[]
  /** How far off its bone the raised forearm's sleeve is drawn, one for each ring of it. */
  foreShift?: readonly number[]
  restFore?: number
  restCuff?: number
  cuffFrom?: number
  /** Null where the picture has nothing of the arm. */
  restReach?: readonly (readonly number[] | null)[]
}

const LEAST_BONE = 1
const MOST_ALONG = 4
const LEAST_CUFF = 0.1
/** The furthest a coordinate may be (docs/format.md §2.4). */
export const FURTHEST = 16384

const KEYS = { shoulder: 's', elbow: 'e', wrist: 'w' } as const

const read = ({ shoulder, elbow, wrist }: Named): Joints => ({ s: [...shoulder] as unknown as P3, e: [...elbow] as unknown as P3, w: [...wrist] as unknown as P3 })
const written = ({ s, e, w }: Joints): Record<keyof typeof KEYS, P3> => ({ shoulder: s, elbow: e, wrist: w })
const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)
/** How long a bone is in the picture. */
const across = (a: P3, b: P3) => long(b[0] - a[0], b[1] - a[1], 0)
const lengthOf = (a: P3, b: P3) => long(b[0] - a[0], b[1] - a[1], b[2] - a[2])
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))
const same = (a: Joints, b: Joints, joints: readonly (keyof Joints)[]) => joints.every(joint => a[joint].every((at, axis) => at === b[joint][axis]))

/** The elbow as deep as an upper arm `upper` long needs, on the side of the shoulder it was, the forearm with it. */
function deepen(joints: Joints, upper: number) {
  const seen = across(joints.s, joints.e)
  const deep = Math.sqrt(Math.max(0, upper * upper - seen * seen))
  const z = joints.s[2] + (joints.e[2] < joints.s[2] ? -deep : deep)
  joints.w[2] += z - joints.e[2]
  joints.e[2] = z
}

/** A bone as the picture has it; null for one seen end on. */
function seenBone(a: P3, b: P3) {
  if (across(a, b) < LEAST_BONE) return null
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const size = long(dx, dy, 0)
  const at = (share: number): Point => [a[0] + dx * share, a[1] + dy * share]
  return {
    at,
    /** Off it (the positive side along (−dy, dx)), and how far along (0 its start, 1 its end) `p` lies. */
    place: (p: Point): [number, number] => {
      const [x, y] = [p[0] - a[0], p[1] - a[1]]
      return [(y * dx - x * dy) / size, (x * dx + y * dy) / (size * size)]
    },
    off: (share: number, off: number): Point => {
      const [x, y] = at(share)
      return [x - dy / size * off, y + dx / size * off]
    },
  }
}

/** How far off `share` of the way is on the line through `points` (how far along, how far off), past its ends as at them. */
function offAt(points: readonly (readonly [number, number])[], share: number): number {
  for (let index = 1; index < points.length; index += 1) {
    const [[a, from], [b, to]] = [points[index - 1], points[index]]
    if (share < b) return share <= a ? from : from + (to - from) * ((share - a) / (b - a))
  }
  return points.at(-1)?.[1] ?? 0
}

/** What was measured off the raised forearm's bone stays where it is drawn: its sleeve's end, its bare skin, its sleeve. */
function measuredRaised(model: ArmModel, was: Joints, is: Joints) {
  const [from, to] = [seenBone(was.e, was.w), seenBone(is.e, is.w)]
  const { cuff } = model
  if (!from || !to || cuff === undefined || same(was, is, ['e', 'w'])) return
  // Off the bone a sleeve is worn less as the forearm turns toward the viewer: how much of its length the picture has.
  const flat = ({ e, w }: Joints) => across(e, w) / lengthOf(e, w)
  const ends = clamp(to.place(from.off(cuff, (model.foreShift?.at(-1) ?? 0) * flat(was)))[1], 0, MOST_ALONG)
  model.cuff = ends
  if (model.bare !== undefined && model.bareShift !== undefined) model.bareShift = to.place(from.off((cuff + 1) / 2, model.bareShift))[0]
  if (!model.radius || !model.foreShift) return
  const widths = model.radius.length
  const along = (index: number) => 2 * ((Math.floor(widths / 2) + index) / Math.max(1, widths - 1)) - 1
  const drawn = [[0, 0], ...model.foreShift.map((shift, index) => [along(index) * cuff, shift * flat(was)])].map(([share, off]) => {
    const [aside, down] = to.place(from.off(share, off))
    return [down, aside] as const
  })
  // (The elbow's own, the first, is none.)
  model.foreShift = model.foreShift.map((shift, index) => index ? offAt(drawn, along(index) * ends) / flat(is) : shift)
}

/** The same of the hanging arm: a standing figure's cuff, and how far the drawn arm reaches either side of its bones. */
function measuredHanging(model: ArmModel, was: Joints, is: Joints) {
  if (same(was, is, ['s', 'e', 'w'])) return
  const cuff = model.restCuff ?? (model.restFore !== undefined ? undefined : model.cuff) ?? 1
  const bones = [[seenBone(was.s, was.e), seenBone(is.s, is.e)], [seenBone(was.e, was.w), seenBone(is.e, is.w)]] as const
  const [from, to] = bones[1]
  if (from && to) {
    if (model.restCuff !== undefined) model.restCuff = clamp(to.place(from.at(model.restCuff))[1], LEAST_CUFF, MOST_ALONG)
    if (model.cuffFrom !== undefined) model.cuffFrom = clamp(to.place(from.at(model.cuffFrom))[1], 0, MOST_ALONG)
  }
  if (!model.restReach) return
  const last = Math.max(1, model.restReach.length - 1)
  model.restReach = model.restReach.map((sides, index) => {
    const down = 2 * index / last
    const [[from, to], share] = down <= 1 ? [bones[0], down] : [bones[1], (down - 1) * cuff]
    if (!from || !to || sides?.length !== 2) return sides
    const [off] = to.place(from.at(share))
    return [Math.max(0, sides[0] + off), Math.max(0, sides[1] - off)]
  })
}

/**
 * `model` with `joint` of the arm as it hangs (`rest`) or as the gesture draws it (`raised`) at `at`, its layer's own
 * pixels; null where the step would be skipped: a bone would have no length, or a joint no place in the format.
 */
export function withJoint<M extends ArmModel>(was: M, pose: 'rest' | 'raised', joint: keyof typeof KEYS, at: Point): M | null {
  const [rest, raised] = [read(was.rest), read(was.raised)]
  const [hangs, lifts] = [read(was.rest), read(was.raised)]
  const model = { ...was }
  const put = pose === 'rest' ? hangs : lifts
  put[KEYS[joint]] = [at[0], at[1], put[KEYS[joint]][2]]
  if (joint !== 'wrist') {
    const drawn = (rest: Joints, raised: Joints) => Math.max(across(rest.s, rest.e), across(raised.s, raised.e))
    const longest = drawn(hangs, lifts)
    const upper = was.upper > drawn(rest, raised) + 0.5 ? Math.max(was.upper, longest) : longest
    if (upper < LEAST_BONE) return null
    deepen(hangs, upper)
    deepen(lifts, upper)
    model.upper = upper
  }
  if (joint !== 'shoulder') {
    if (pose === 'raised') {
      model.fore = lengthOf(lifts.e, lifts.w)
      if (model.fore < LEAST_BONE) return null
    } else if (was.restFore !== undefined) {
      model.restFore = lengthOf(hangs.e, hangs.w)
      if (model.restFore < LEAST_BONE) return null
    }
    // A bust's forearm hangs out of the picture: the way it is put, as long as the gesture draws it.
    if (was.restFore === undefined) {
      const put = lengthOf(hangs.e, hangs.w)
      if (put < LEAST_BONE) return null
      hangs.w = hangs.w.map((to, axis) => hangs.e[axis] + (to - hangs.e[axis]) * (model.fore / put)) as P3
    }
  }
  measuredRaised(model, raised, lifts)
  measuredHanging(model, rest, hangs)
  model.rest = { ...was.rest, ...written(hangs) }
  model.raised = { ...was.raised, ...written(lifts) }
  const held = [hangs, lifts].flatMap(({ s, e, w }) => [...s, ...e, ...w]).concat(model.upper, model.fore, model.restFore ?? 0, model.bareShift ?? 0, ...(model.foreShift ?? []), ...(model.restReach ?? []).flatMap(sides => sides ?? []))
  return held.every(value => Number.isFinite(value) && Math.abs(value) <= FURTHEST) ? model : null
}
