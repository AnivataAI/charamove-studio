// What can be set of a scene, as its code declares it, and what is set of it on the timeline.

/** What it is called, or that in each of the page's languages. */
export type ParamName = string | Partial<Record<'zh' | 'ja' | 'en', string>>
export type SceneParam = { key: string, name: ParamName } & (
  | { kind: 'number', value: number, min: number, max: number, step: number }
  | { kind: 'colour' | 'text', value: string }
  | { kind: 'toggle', value: boolean }
  | { kind: 'choice', value: string, choices: string[] }
  | { kind: 'image', value: string | null }
)
export type SceneValues = Readonly<Record<string, number | string | boolean>>

const MOST = 40
const isKey = (key: unknown): key is string => typeof key === 'string' && /^[\w$-]{1,40}$/.test(key)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const nameIn = (name: unknown, key: string): ParamName => {
  if (typeof name !== 'object' || name === null) return String(name ?? key).slice(0, 40)
  const all = (['zh', 'ja', 'en'] as const).flatMap(language => { const own = (name as Record<string, unknown>)[language]; return typeof own === 'string' && own ? [[language, own.slice(0, 40)]] : [] })
  return all.length > 0 ? Object.fromEntries(all) : key
}
/** What `param` is called in `language`. */
export const paramName = ({ name, key }: Pick<SceneParam, 'name' | 'key'>, language: 'zh' | 'ja' | 'en'): string => (typeof name === 'string' ? name : name[language] ?? name.en ?? name.zh ?? name.ja ?? key)

/** What the room says can be set, as far as it is sound: it is not to be trusted. */
export function paramsIn(value: unknown): SceneParam[] {
  return (Array.isArray(value) ? value : []).slice(0, MOST).flatMap((each): SceneParam[] => {
    if (typeof each !== 'object' || each === null || !isKey(each.key)) return []
    const about = { key: each.key as string, name: nameIn(each.name, each.key) }
    const { kind, value: given, min, max, step, choices } = each
    if (kind === 'number') return isNumber(given) && isNumber(min) && isNumber(max) && isNumber(step) && min < max && step > 0 ? [{ ...about, kind, value: given, min, max, step }] : []
    if (kind === 'toggle') return [{ ...about, kind, value: given === true }]
    if (kind === 'colour') return [{ ...about, kind, value: /^#[0-9a-f]{6}$/i.test(String(given)) ? String(given) : '#ffffff' }]
    if (kind === 'text') return [{ ...about, kind, value: String(given ?? '').slice(0, 500) }]
    if (kind === 'image') return [{ ...about, kind, value: typeof given === 'string' ? given.slice(0, 40) : null }]
    if (kind === 'choice' && Array.isArray(choices)) return [{ ...about, kind, value: String(given), choices: choices.slice(0, MOST).map(choice => String(choice).slice(0, 80)) }]
    return []
  })
}

/** What is wrong with setting `value` of `param`, or null. `pictures`: whether the film has a picture called so. */
export function wrongValue(param: SceneParam, value: unknown, pictures: (id: string) => boolean): string | null {
  const { key } = param
  if (param.kind === 'number') return isNumber(value) && value >= param.min && value <= param.max ? null : `${key} is a number from ${param.min} to ${param.max}`
  if (param.kind === 'toggle') return typeof value === 'boolean' ? null : `${key} is true or false`
  if (param.kind === 'colour') return /^#[0-9a-f]{6}$/i.test(String(value)) ? null : `${key} is a colour, #rrggbb`
  if (param.kind === 'choice') return param.choices.includes(String(value)) ? null : `${key} is one of ${param.choices.join(', ')}`
  if (param.kind === 'image') return typeof value === 'string' && pictures(value) ? null : `${key} is one of the film’s pictures, by its media id (add_media, as image, puts one in)`
  return typeof value === 'string' ? null : `${key} is a text`
}

/** What is wrong with `values` as they are kept in a film, or null. Which of them the scene knows is seen once it runs. */
export function wrongValues(values: unknown): string | null {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return 'values must be an object: what is set of the scene, by name'
  const all = Object.entries(values)
  return all.length <= MOST && all.every(([key, value]) => isKey(key) && (isNumber(value) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 500)))
    ? null : `values must be up to ${MOST} names, each with a number, true or false, or up to 500 letters`
}
