// A scene kept apart from the films, to be put in others and given to others: what is written of it, and what is
// read. A file comes from anyone: only what is sound is taken, and its code runs in the room as any other does.

import type { Film, Scene, Segment } from '../animate/document.ts'
import type { SceneParam, SceneValues } from './params.ts'
import { sceneSince, wrongScene } from '../animate/document.ts'
import { wrongValues } from './params.ts'
import { isKeyed } from './keys.js'
import { somePlaces } from './whom.ts'
import { SCENE_GROUPS } from './ready.ts'
import { drawsNothing, onlySteers, usesOf } from './uses.ts'

export const SCENE_FILE = 'charascene'
const FORMAT = 'charamove-scene'
/** The newest that is known. */
const VERSION = 4
/** The films that are written so have no more in their scenes than the first knows, than the second, and than the third. */
const FIRST_KNOWS = 17
const SECOND_KNOWS = 19
const THIRD_KNOWS = 21
/** The most letters a small picture has, as a data URL. */
const MOST_PICTURE = 400_000
/** One this short (s) before everyone is taken for a transition. */
const PASSING = 2

export type Group = (typeof SCENE_GROUPS)[number]
/** `values`: what was set of it, but for the film's pictures; `picture`: how it looks, small, a data URL. */
export interface KeptScene extends Scene { group: Group, values?: SceneValues, picture?: string }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
/** Whether a scene shows the words itself, as far as it says so in one plain line. */
export const showsWords = (code: string): boolean => /^[ \t]*export\s+const\s+captions\s*=\s*false\b/m.test(code)
const joins = (code: string) => usesOf(code).some(use => use === 'before' || use === 'after')

/** What a scene is for where nothing says it. */
const groupOf = (code: string): Group => (joins(code) ? 'cut' : showsWords(code) ? 'words' : onlySteers(code) ? 'camera' : usesOf(code).length > 0 || drawsNothing(code) ? 'over' : 'behind')

/** The scene on `segment` as one kept apart; `params`: what can be set of it. */
export function keptOf(film: Film, segment: Segment, params: readonly SceneParam[]): KeptScene {
  const { name, code } = film.scenes![segment.scene!]
  const values = Object.entries(segment.values ?? {}).filter(([key]) => params.some(param => param.key === key && param.kind !== 'image'))
  const group = onlySteers(code) ? 'camera' : joins(code) || (segment.row === 'front' && segment.duration <= PASSING) ? 'cut' : segment.row === 'front' ? (showsWords(code) ? 'words' : 'over') : 'behind'
  return { name, code, group, ...(values.length > 0 ? { values: Object.fromEntries(values) } : {}) }
}

/** Whether both are the same but for their pictures. */
export const isSame = (one: KeptScene, other: KeptScene): boolean => {
  // In a file its fields come in another order.
  const inOrder = (_: string, value: unknown) => (isObject(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value)
  const said = ({ name, code, group, values = {} }: KeptScene) => JSON.stringify([name, code, group, values], inOrder)
  return said(one) === said(other)
}

export const written = (scene: KeptScene): Record<string, unknown> => ({ format: FORMAT, version: sceneSince(scene) > THIRD_KNOWS ? VERSION : somePlaces(scene.values) || sceneSince(scene) > SECOND_KNOWS ? 3 : Object.values(scene.values ?? {}).some(isKeyed) || sceneSince(scene) > FIRST_KNOWS ? 2 : 1, ...scene })

/** What `value` holds, as `written` gave it; throws `scene-not-one`, or `scene-newer`. */
export function readKept(value: unknown): KeptScene {
  if (!isObject(value) || value.format !== FORMAT) throw new Error('scene-not-one')
  if (typeof value.version !== 'number' || value.version > VERSION) throw new Error('scene-newer')
  if (wrongScene(value) !== null) throw new Error('scene-not-one')
  const { name, code, group, values, picture } = value as unknown as KeptScene
  return {
    name, code, group: SCENE_GROUPS.includes(group) ? group : groupOf(code),
    ...(values !== undefined && wrongValues(values) === null ? { values: { ...values } } : {}),
    ...(typeof picture === 'string' && picture.length <= MOST_PICTURE && /^data:image\/(?:webp|png|jpeg);base64,[\w+/=]+$/.test(picture) ? { picture } : {}),
  }
}

/** The scene in a file called `name` that says `text`: its own kind, or the program alone. */
export function fromFile(file: string, name: string): KeptScene {
  // As some editors begin one.
  const text = file.replace(/^\uFEFF/, '')
  if (!name.toLowerCase().endsWith(`.${SCENE_FILE}`)) {
    const scene = { name: name.replace(/\.[^.]+$/, '').slice(0, 100), code: text }
    // Any program may end so: a scene has a draw.
    if (wrongScene(scene) !== null || !/\bexport\b[^;]*\b(draw|camera|light)\b/.test(text)) throw new Error('scene-not-one')
    return { ...scene, group: groupOf(text) }
  }
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('scene-not-one') }
  return readKept(value)
}
