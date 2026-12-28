// What of a scene changes as it goes on, set by hand: a moment put in, taken out, or moved.

import type { Segment } from '../animate/document.ts'
import type { Key } from './keys.js'
import type { SceneParam, SceneValues } from './params.ts'
import { isKeyed, keyedAt } from './keys.js'
import { movedChanges } from '../animate/changing.ts'
import { CHANGES } from './params.ts'
import { isPlace } from './places.js'
import { zeroOf } from './sheet.ts'

const tidy = (time: number) => Math.round(time * 1000) / 1000
/** Where `time` of the film is in the scene's own, as far as `segment` goes. */
export const ownAt = (segment: Segment, time: number): number => tidy(Math.min(segment.start + segment.duration, Math.max(segment.start, time)) - zeroOf(segment))

/** Where in the film something is set of `segment` with it looked at at `time`: there, or where it is seen first or last. `each`: how long (s) a frame is. */
export function setAt({ start, duration }: Segment, time: number, each: number): number {
  const end = tidy(start + duration)
  return time < start ? start : time > end ? tidy(Math.max(start, end - each)) : time
}

/** The moments `given` sets of `param`, as it goes by them: another kind of thing, as it may have been before its code was written anew, is as the code has it. Null where it does not change. */
export function keysOf(param: SceneParam, given: SceneValues[string] | null): readonly Key[] | null {
  if (given === null || !isKeyed(given) || !CHANGES.includes(param.kind)) return null
  const { value: usual, kind } = param as SceneParam & { kind: 'number' | 'colour' | 'point' | 'area' }
  if (kind === 'point' || kind === 'area') return given.map(key => (isPlace(key.value, kind) ? key : { ...key, value: usual }))
  return given.map(key => (typeof key.value !== typeof usual ? { ...key, value: usual } : kind === 'number' ? { ...key, value: Math.min((param as { max: number }).max, Math.max((param as { min: number }).min, key.value as number)) } : key))
}

/** Which of `keys` is `at` that moment, or so near (`within`, s) that no other frame is between; −1 where none is. */
export const keyNear = (keys: readonly Key[], at: number, within: number): number => keys.findIndex(key => Math.abs(key.at - at) < within)

/** `keys` with `value` at that moment: the one there set otherwise, or another put in, which goes on as the one before it did. */
export function withKey(keys: readonly Key[], at: number, value: Key['value'], within: number): Key[] {
  const near = keyNear(keys, at, within)
  if (near >= 0) return keys.map((key, index) => (index === near ? { ...key, value } : key))
  const ease = keys.findLast(key => key.at < at)?.ease
  return [...keys, { at, value, ...(ease ? { ease } : {}) }].sort((one, other) => one.at - other.at)
}

/** `keys` without the one at that moment; the last gone, it is what that was all along. */
export function withoutKey(keys: readonly Key[], at: number, within: number): readonly Key[] | Key['value'] {
  const near = keyNear(keys, at, within)
  const left = keys.filter((_, index) => index !== near)
  return left.length > 0 ? left : keyedAt(keys, at)
}

/** All moments something is set of `segment`, as far as it goes, each once; what changes of it itself (../animate/changing.ts) in the scene's time, too. */
export function momentsOf({ values = {}, keys = {}, into = 0, duration }: Segment): number[] {
  const all = [...Object.values(values).flatMap(value => (isKeyed(value) ? value.map(({ at }) => tidy(at)) : [])), ...Object.values(keys).flatMap(moments => moments.map(({ at }) => tidy(at + into)))]
  return [...new Set(all)].filter(at => at >= into - 0.0005 && at <= into + duration + 0.0005).sort((one, other) => one - other)
}

/** What of `values` changes when all that is set at `from` is set at `to`; what was there gives way to it. */
export function movedKeys(values: SceneValues, from: number, to: number): SceneValues {
  return Object.fromEntries(Object.entries(values).flatMap(([name, keys]) => {
    const held = isKeyed(keys) ? keys.find(({ at }) => tidy(at) === from) : undefined
    if (!held || !isKeyed(keys)) return []
    return [[name, [...keys.filter(key => key !== held && Math.abs(key.at - to) >= 0.001), { ...held, at: to }].sort((one, other) => one.at - other.at)]]
  }))
}

/** What to change of `segment` for all that is set at `from`, in the scene's own time, to be set at `to`. */
export const movedMoment = ({ values, keys, into = 0 }: Segment, from: number, to: number): Partial<Segment> => ({
  ...(values ? { values: movedKeys(values, from, to) } : {}), ...(keys ? { keys: movedChanges(keys, from - into, to - into) } : {}),
})
