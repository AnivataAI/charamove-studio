// What of a scene changes as it goes on, set by hand: a moment put in, taken out, or moved.

import type { Segment } from '../animate/document.ts'
import type { Key } from './keys.js'
import type { SceneValues } from './params.ts'
import { isKeyed, keyedAt } from './keys.js'
import { zeroOf } from './sheet.ts'

const tidy = (time: number) => Math.round(time * 1000) / 1000
/** Where `time` of the film is in the scene's own, as far as `segment` goes. */
export const ownAt = (segment: Segment, time: number): number => tidy(Math.min(segment.start + segment.duration, Math.max(segment.start, time)) - zeroOf(segment))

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

/** All moments something is set of `segment`, as far as it goes, each once. */
export function momentsOf({ values = {}, into = 0, duration }: Segment): number[] {
  const all = Object.values(values).flatMap(value => (isKeyed(value) ? value.map(({ at }) => tidy(at)) : []))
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
