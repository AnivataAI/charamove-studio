// Whom the places that are set of a scene go with.

import type { Place } from './places.js'
import type { SceneValues } from './params.ts'
import { isKeyed } from './keys.js'
import { isPlace } from './places.js'

const placesOf = (values: SceneValues): Place[] => Object.values(values).flatMap(value => (isKeyed(value) ? value.map(({ value }) => value) : [value])).filter(value => isPlace(value))
/** Whether there is a place among `values`. */
export const somePlaces = (values: SceneValues = {}): boolean => placesOf(values).length > 0
/** Whom some of `values` go with. */
export const withIn = (values: SceneValues = {}): ReadonlySet<string> => new Set(placesOf(values).flatMap(place => (place.with === undefined ? [] : [place.with])))

/** `values` with whom each goes with as `now` has it: null where there is nobody of that name, and what went with them is as the code has it. */
export function goingBy(values: SceneValues, now: (id: string) => string | null): SceneValues {
  const of = (value: unknown): unknown => {
    if (!isPlace(value) || value.with === undefined) return value
    const whom = now(value.with)
    return whom === null ? undefined : whom === value.with ? value : { ...value, with: whom }
  }
  if (withIn(values).size === 0) return values
  return Object.fromEntries(Object.entries(values).flatMap(([key, value]) => {
    if (!isKeyed(value)) { const next = of(value); return next === undefined ? [] : [[key, next]] }
    const left = value.flatMap(each => { const next = of(each.value); return next === undefined ? [] : [{ ...each, value: next }] })
    return left.length > 0 ? [[key, left]] : []
  })) as SceneValues
}
