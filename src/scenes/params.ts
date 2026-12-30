// What can be set of a scene, as its code declares it, and what is set of it on the timeline.

import { EASES, isKeyed, type Key } from './keys.js'
import { BESIDE, isPlace, isWithin, type Place } from './places.js'

/** What it is called, or that in each of the page's languages. */
export type ParamName = string | Partial<Record<'zh' | 'ja' | 'en' | 'ko', string>>
export type SceneParam = { key: string, name: ParamName } & (
  | { kind: 'number', value: number, min: number, max: number, step: number, /** It is a whole one all along. */ whole?: boolean }
  | { kind: 'colour' | 'text', value: string }
  | { kind: 'toggle', value: boolean }
  | { kind: 'choice', value: string, choices: string[], /** What each is called. */ names?: ParamName[] }
  | { kind: 'image', value: string | null }
  | { kind: 'point' | 'area', value: Place }
)
/** What is set of a scene; of a number, a colour or a place, how it changes too. */
export type SceneValues = Readonly<Record<string, number | string | boolean | Place | readonly Key[]>>
/** What may change as a scene goes on. */
export const CHANGES: readonly SceneParam['kind'][] = ['number', 'colour', 'point', 'area']
const MOST = 40
/** So many moments of one of them are set. */
export const MOST_KEYS = 200
/** Two of them are so far apart (s). */
export const KEYS_APART = 0.001
const isKey = (key: unknown): key is string => typeof key === 'string' && /^[\w$-]{1,40}$/.test(key)
const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const nameIn = (name: unknown, key: string): ParamName => {
  if (typeof name !== 'object' || name === null) return String(name ?? key).slice(0, 40)
  const all = (['zh', 'ja', 'en', 'ko'] as const).flatMap(language => { const own = (name as Record<string, unknown>)[language]; return typeof own === 'string' && own ? [[language, own.slice(0, 40)]] : [] })
  return all.length > 0 ? Object.fromEntries(all) : key
}
/** What `param` is called in `language`. */
export const paramName = ({ name, key }: Pick<SceneParam, 'name' | 'key'>, language: 'zh' | 'ja' | 'en' | 'ko'): string => (typeof name === 'string' ? name : name[language] ?? name.en ?? name.zh ?? name.ja ?? name.ko ?? key)

/** What the room says can be set, as far as it is sound: it is not to be trusted. */
export function paramsIn(value: unknown): SceneParam[] {
  return (Array.isArray(value) ? value : []).slice(0, MOST).flatMap((each): SceneParam[] => {
    if (typeof each !== 'object' || each === null || !isKey(each.key)) return []
    const about = { key: each.key as string, name: nameIn(each.name, each.key) }
    const { kind, value: given, min, max, step, whole, choices, names } = each
    if (kind === 'number') return isNumber(given) && isNumber(min) && isNumber(max) && isNumber(step) && min < max && step > 0 ? [{ ...about, kind, value: given, min, max, step, ...(whole === true ? { whole } : {}) }] : []
    if (kind === 'toggle') return [{ ...about, kind, value: given === true }]
    if (kind === 'colour') return [{ ...about, kind, value: isColour(given) ? given : '#ffffff' }]
    if (kind === 'text') return [{ ...about, kind, value: String(given ?? '').slice(0, 500) }]
    if (kind === 'image') return [{ ...about, kind, value: typeof given === 'string' ? given.slice(0, 40) : null }]
    if (kind === 'point' || kind === 'area') return isPlace(given, kind) && given.with === undefined ? [{ ...about, kind, value: kind === 'point' ? { x: given.x, y: given.y } : { x: given.x, y: given.y, width: given.width, height: given.height } }] : []
    if (kind === 'choice' && Array.isArray(choices)) return [{ ...about, kind, value: String(given), choices: choices.slice(0, MOST).map(choice => String(choice).slice(0, 80)), ...(Array.isArray(names) ? { names: choices.slice(0, MOST).map((choice, at) => nameIn(names[at], String(choice).slice(0, 80))) } : {}) }]
    return []
  })
}

/** What is wrong with setting `value` of `param`, or null. `pictures`: whether the film has a picture called so; `figures`: a figure. */
export function wrongValue(param: SceneParam, value: unknown, pictures: (id: string) => boolean, figures: (id: string) => boolean = () => true): string | null {
  const { key } = param
  if (isKeyed(value)) {
    if (!CHANGES.includes(param.kind)) return `${key} is a ${param.kind}: only a number, a colour, a point or an area changes as the scene goes on`
    return wrongKeys(value) ? `${key}: ${wrongKeys(value)}` : value.map(each => wrongValue(param, each.value, pictures, figures)).find(wrong => wrong !== null) ?? null
  }
  if (param.kind === 'number') return isNumber(value) && value >= param.min && value <= param.max ? null : `${key} is a number from ${param.min} to ${param.max}`
  if (param.kind === 'toggle') return typeof value === 'boolean' ? null : `${key} is true or false`
  if (param.kind === 'colour') return isColour(value) ? null : `${key} is a colour, #rrggbb`
  if (param.kind === 'point' || param.kind === 'area') {
    if (!isPlace(value, param.kind)) return `${key} is ${param.kind === 'point' ? 'a point, { x, y }' : 'an area, { x, y, width, height }, x and y its upper left corner'}: in shares of the picture, or with: a figure’s id in heights of their face, from its middle on`
    if (value.with !== undefined) return figures(value.with) ? null : `${key}: there is no figure ${value.with} in the film`
    return !isWithin(value) ? `${key} is in shares of the picture, 0 to 1 from its left and top: at most ${BESIDE} beside it` : null
  }
  if (param.kind === 'choice') return param.choices.includes(String(value)) ? null : `${key} is one of ${param.choices.join(', ')}`
  if (param.kind === 'image') return typeof value === 'string' && pictures(value) ? null : `${key} is one of the film’s pictures, by its media id (add_media, as image, puts one in)`
  return typeof value === 'string' ? null : `${key} is a text`
}

const kindOf = (value: unknown) => (isPlace(value, 'point') ? 'point' : isPlace(value, 'area') ? 'area' : typeof value)
/** What is wrong with `keys` as moments, whatever they are of. */
function wrongKeys(keys: readonly unknown[]): string | null {
  if (keys.length === 0 || keys.length > MOST_KEYS) return `a list is of 1 to ${MOST_KEYS} moments, { at, value, ease }`
  let last = -Infinity
  const kind = kindOf((keys[0] as Partial<Key> | null)?.value)
  for (const each of keys) {
    const { at, value, ease } = (each ?? {}) as Partial<Key>
    if (!isNumber(at) || at < 0 || !(isNumber(value) || isColour(value) || isPlace(value))) return 'each moment is { at, value, ease }: at in seconds of the scene’s own time, from 0'
    if (kindOf(value) !== kind) return 'its values are all of one kind: numbers, colours as #rrggbb, points or areas'
    if (at < last + KEYS_APART) return 'its moments go in the order of at, no two at once'
    if (ease !== undefined && !EASES.includes(ease)) return `ease is one of ${EASES.join(', ')}: how it goes on from there to the next`
    last = at
  }
  return null
}

/** What is wrong with `values` as they are kept in a film, or null. Which of them the scene knows is seen once it runs. */
export function wrongValues(values: unknown): string | null {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return 'values must be an object: what is set of the scene, by name'
  const all = Object.entries(values)
  for (const [key, value] of all) {
    const wrong = isKeyed(value) ? wrongKeys(value) : null
    if (wrong) return `values, ${key.slice(0, 40)}: ${wrong}`
  }
  return all.length <= MOST && all.every(([key, value]) => isKey(key) && (isKeyed(value) || isPlace(value) || isNumber(value) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 500)))
    ? null : `values must be up to ${MOST} names, each with a number, true or false, up to 500 letters, a place { x, y } in shares of the picture, or a list of moments`
}
