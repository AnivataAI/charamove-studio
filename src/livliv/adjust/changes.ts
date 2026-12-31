// What is changed of a LivLiv character, kept beside its file: how it moves, what it wears at first, how what hangs on it
// swings, and its layers. The file stays as it was; ./write.ts makes one with the changes in it.

import type { ModelDef } from '@livliv-dev/player/runtime'
import type { Feel } from '../toggles.ts'
import { FEEL_MOST, FEELS } from '../toggles.ts'

/** Of what hangs and swings: how readily it does, how soon it comes to rest, and how much the breeze moves it. */
export const SWINGS = ['drive', 'damp', 'wind'] as const
export type Swing = (typeof SWINGS)[number]
/** A layer's colours moved: degrees, and percent. */
export interface Shade { hue: number, saturation: number, lightness: number }
/** How far a layer lies before or behind the face at most. */
export const DEEPEST = 0.5

/** Everything not said is as the file has it. Never changed in place: what is the same object is the same. */
export interface Changes {
  /** Times what its file has, as in a film (../toggles.ts). */
  feel: Readonly<Partial<Record<Feel, number>>>
  /** What it wears at first. */
  worn: Readonly<Record<string, boolean>>
  /** By chain, times what its file has. */
  swings: Readonly<Record<string, Readonly<Partial<Record<Swing, number>>>>>
  /** Layers taken out. */
  hidden: readonly string[]
  /** Its layers from the back to the front, when that is not as it was. */
  order: readonly string[] | null
  depths: Readonly<Record<string, number>>
  shades: Readonly<Record<string, Shade>>
  /** Pictures put in for a layer's own, PNGs. */
  pictures: Readonly<Record<string, Uint8Array>>
}

export const UNCHANGED: Changes = { feel: {}, worn: {}, swings: {}, hidden: [], order: null, depths: {}, shades: {}, pictures: {} }

/** The changes with what there was before each, and what was taken back. */
export interface Edited {
  now: Changes
  past: readonly Changes[]
  future: readonly Changes[]
  /** What is being changed: a slider that is still held is one step. */
  going: string | null
}

export const UNTOUCHED: Edited = { now: UNCHANGED, past: [], future: [], going: null }
const MOST_STEPS = 100

/** `going`: what is held while it changes; `settled` lets it go. */
export function changed(edited: Edited, by: Partial<Changes>, going: string | null = null): Edited {
  const goesOn = going !== null && going === edited.going
  return { now: { ...edited.now, ...by }, past: goesOn ? edited.past : [...edited.past, edited.now].slice(-MOST_STEPS), future: [], going }
}
export const settled = (edited: Edited): Edited => (edited.going === null ? edited : { ...edited, going: null })
export function undone({ now, past, future, ...rest }: Edited): Edited {
  const before = past.at(-1)
  return before ? { now: before, past: past.slice(0, -1), future: [now, ...future], going: null } : { now, past, future, ...rest }
}
export function redone({ now, past, future, ...rest }: Edited): Edited {
  const [next, ...others] = future
  return next ? { now: next, past: [...past, now], future: others, going: null } : { now, past, future, ...rest }
}

/** `record` with `key` as `value`; without it when that is as it was, `usual`. */
export function put<T>(record: Readonly<Record<string, T>>, key: string, value: T, usual?: T): Record<string, T> {
  const { [key]: _, ...others } = record
  return value === usual ? others : { ...others, [key]: value }
}

/** How many things are changed. */
export const countOf = ({ order, hidden, swings, ...records }: Changes): number =>
  (order ? 1 : 0) + hidden.length + Object.values(swings).reduce((sum, of) => sum + Object.keys(of).length, 0) + Object.values(records).reduce((sum, of) => sum + Object.keys(of).length, 0)

/** Whether the pictures and layers are the same in both: then it can go on moving as it is, and is not loaded again. */
export const sameLayers = (a: Changes, b: Changes) => a.order === b.order && a.depths === b.depths && a.shades === b.shades && a.pictures === b.pictures

/** The layers of `model` that are not there with those of `hidden` taken out: what is drawn only within one goes with it. */
export function hiddenIn({ layers }: Pick<ModelDef, 'layers'>, hidden: readonly string[]): Set<string> {
  const gone = new Set(hidden)
  return new Set(layers.filter(({ id, clip }) => gone.has(id) || (clip !== undefined && gone.has(clip))).map(({ id }) => id))
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The changes left unsaved, as they were kept (`JSON`): what of them still fits `model`. A picture put in is not among them. */
export function readChanges(kept: unknown, { layers, toggles = [], rig }: ModelDef): Changes {
  const record = isObject(kept) ? kept : {}
  const within = (value: unknown, least: number, most: number): value is number => typeof value === 'number' && value >= least && value <= most
  const only = <T>(value: unknown, keys: readonly string[], fits: (value: unknown) => value is T): Record<string, T> =>
    Object.fromEntries(Object.entries(isObject(value) ? value : {}).filter((entry): entry is [string, T] => keys.includes(entry[0]) && fits(entry[1])))
  const isTimes = (value: unknown): value is number => within(value, 0, FEEL_MOST)
  const ids = layers.map(({ id }) => id)
  const listed = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => ids.includes(id as string)) : [])
  const order = listed(record.order)
  return {
    feel: only(record.feel, FEELS, isTimes),
    worn: only(record.worn, toggles.map(({ id }) => id), (value): value is boolean => typeof value === 'boolean'),
    swings: Object.fromEntries(Object.entries(only(record.swings, (rig?.chains ?? []).map(({ id }) => id), isObject)).map(([id, of]) => [id, only(of, SWINGS, isTimes)])),
    hidden: listed(record.hidden),
    order: new Set(order).size === ids.length ? order : null,
    depths: only(record.depths, ids, (value): value is number => within(value, -DEEPEST, DEEPEST)),
    shades: only(record.shades, ids, (value): value is Shade => isObject(value) && within(value.hue, -180, 180) && within(value.saturation, -100, 100) && within(value.lightness, -100, 100)),
    pictures: {},
  }
}
