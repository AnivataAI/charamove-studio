// The toggles of a LivLiv character, what it can put on or take off, and its feel, how it moves: by its file, but for what
// the user chose. And what a film calls its own faces and its toggles.

import type { ModelDef, Puppet } from '@livliv-dev/player/runtime'
import type { Film, Segment } from '../animate/document.ts'
import type { Language } from '../copy.ts'
import { line } from './about.ts'

/** How it moves, each by how much of what its file has: 1 is as it is. */
export const FEELS = ['turn', 'nod', 'hair', 'breath', 'gaze'] as const
export type Feel = (typeof FEELS)[number]
export const FEEL_MOST = 2
export const MOST_TOGGLES = 64
/** What a toggle or a face of its own may be called. */
export const OWN_ID = /^[A-Za-z0-9_-]{1,64}$/

const OWN = 'livliv:'
/** The kind of a segment that is of one character's own: the face, or the toggle, `id`. */
export const ownKind = (id: string): string => `${OWN}${id}`
/** The face or toggle a segment's `kind` is of, null when it is not of a character's own. */
export function ownId(kind: unknown): string | null {
  if (typeof kind !== 'string') return null
  const id = kind.startsWith(OWN) ? kind.slice(OWN.length) : ''
  return OWN_ID.test(id) ? id : null
}

/** What the user chose of a character, kept with it in the film. */
export interface TogglesAndFeel {
  toggles?: Readonly<Record<string, boolean>>
  feel?: Readonly<Partial<Record<Feel, number>>>
}

/** A face drawn for a LivLiv character, and what it is called, by language. */
export interface OwnFace {
  id: string
  labels?: Readonly<Record<string, string>>
}

/** Something it can put on or take off, as its player tells of it (`puppet.toggles`). */
export interface ToggleSlot {
  id: string
  group: string | null
  defaultOn: boolean
  labels?: Readonly<Record<string, string>>
}

/** Standard LivLiv expression names from FORMAT.md Appendix A, for when a file omits labels for the UI language. */
const STANDARD_FACES: Readonly<Record<string, Readonly<Record<Language, string>>>> = {
  smile: { zh: '笑', ja: '笑顔', en: 'Smile', ko: '미소' },
  shy: { zh: '害羞', ja: '照れ', en: 'Shy', ko: '수줍음' },
  angry: { zh: '生气', ja: '怒り', en: 'Angry', ko: '화남' },
  sad: { zh: '难过', ja: '悲しい', en: 'Sad', ko: '슬픔' },
  surprised: { zh: '惊讶', ja: '驚き', en: 'Surprised', ko: '놀람' },
  puffed: { zh: '鼓脸', ja: 'ふくれっ面', en: 'Puffed cheeks', ko: '볼 부풀리기' },
  tongue_out: { zh: '吐舌', ja: '舌を出す', en: 'Tongue out', ko: '혀 내밀기' },
  laugh: { zh: '大笑', ja: '大笑い', en: 'Laughing', ko: '크게 웃음' },
  smirk: { zh: '坏笑', ja: 'にやり', en: 'Smirk', ko: '씨익 웃음' },
  starry_eyes: { zh: '星星眼', ja: 'きらきら目', en: 'Starry eyes', ko: '반짝이는 눈' },
  raised_brow: { zh: '挑眉', ja: '眉上げ', en: 'Raised brow', ko: '눈썹 올리기' },
}

/** As far as a head turns on livliv.ai; and eyes go no farther than they were drawn to. */
const MOST: Partial<Record<string, number>> = { turn: 1.5, gaze: 1 }
/** The hair before the face, and the long hair, may each have a number of its own, which goes before `hair`. */
const NAMES: Record<Feel, readonly string[]> = { turn: ['turn'], nod: ['nod'], hair: ['hair', 'hairFront', 'hairBack'], breath: ['breath'], gaze: ['gaze'] }

/** What `feel` makes of what its file has, `own`, by the names of the player's `tuning`. */
export function feltOf(own: Readonly<Record<string, number | undefined>>, feel: TogglesAndFeel['feel'] = {}): Record<string, number> {
  const most = mostFelt(own)
  return Object.fromEntries(FEELS.flatMap(each => NAMES[each].flatMap((name) => {
    const had = own[name]
    return had === undefined ? [] : [[name, had * Math.min(feel[each] ?? 1, Math.max(1, most[each]))]]
  })))
}

/** How a character moves whose file does not say. */
export const AS_DRAWN = { turn: 1, nod: 1, hair: 1, breath: 1, gaze: 1 }

/** The most each can be set to for a character that moves as `own` says: past it she would move no more than before. Zero where she does not move at all, and nothing makes her. */
export const mostFelt = (own: Readonly<Record<string, number | undefined>> = {}): Record<Feel, number> => Object.fromEntries(FEELS.map((name) => {
  const [had, most] = [Math.max(own[name] ?? AS_DRAWN[name], ...NAMES[name].map(each => own[each] ?? 0)), MOST[name]]
  // In the steps of a slider.
  const times = had <= 0 ? 0 : most === undefined ? FEEL_MOST : Math.min(FEEL_MOST, Math.max(1, most / had))
  return [name, Math.floor(times * 20 + 1e-6) / 20]
})) as Record<Feel, number>

/** Sets how it moves; `own`: what its file has. */
export function feelOf(puppet: Pick<Puppet, 'tuning' | 'retune'>, own: Readonly<Record<string, number | undefined>>, feel: TogglesAndFeel['feel'] = {}): void {
  Object.assign(puppet.tuning, feltOf(own, feel))
  // What was measured of its turned head goes by these.
  if (feel.turn !== undefined || feel.nod !== undefined) puppet.retune()
}

/** Whether each toggle (`puppet.toggles`) is on: as its file says, then as each of `chosen` says. Of a group one at most is on. */
export function statesOf(toggles: readonly Pick<ToggleSlot, 'id' | 'group' | 'defaultOn'>[], ...chosen: readonly (TogglesAndFeel['toggles'] | undefined)[]): Record<string, boolean> {
  const groups = new Map(toggles.map(({ id, group }) => [id, group]))
  const states: Record<string, boolean> = Object.fromEntries(toggles.map(({ id, defaultOn }) => [id, defaultOn]))
  // What is taken off first, so that of a group the one put on stays.
  for (const some of chosen) for (const [id, on] of Object.entries(some ?? {}).sort(([, a], [, b]) => Number(a) - Number(b))) {
    const group = groups.get(id)
    if (group === undefined) continue
    if (on && group !== null) for (const [other, its] of groups) if (its === group) states[other] = false
    states[id] = on
  }
  return states
}

/** Updates a film's toggle overrides by `patch`, omitting entries that already match the model's defaults. */
export function nextToggles(toggles: readonly Pick<ToggleSlot, 'id' | 'group' | 'defaultOn'>[], current: TogglesAndFeel['toggles'] | undefined, patch: Readonly<Record<string, boolean>>): Record<string, boolean> | undefined {
  const base = statesOf(toggles)
  const target = statesOf(toggles, current, patch)
  const known = new Set(toggles.map(({ id }) => id))
  const next: Record<string, boolean> = {}
  // Preserve overrides for ids not in this model revision so nothing unexpected is dropped silently.
  for (const [id, on] of Object.entries(current ?? {})) if (!known.has(id)) next[id] = on
  for (const { id } of toggles) if (target[id] !== base[id]) next[id] = target[id]
  return Object.keys(next).length > 0 ? next : undefined
}

/**
 * What was chosen of the toggles `before`, for another version of the same character that has those `now`: where what was on of
 * a group is not there any more, the others of it are not kept off, and the group is as the file has it.
 */
export function carriedOver(chosen: Readonly<Record<string, boolean>>, before: readonly ToggleSlot[], now: readonly ToggleSlot[]): Record<string, boolean> {
  const isThere = (id: string) => now.some(each => each.id === id)
  const lost = before.filter(({ id }) => chosen[id] && !isThere(id)).map(({ group }) => group)
  const isFree = (id: string) => before.some(each => each.id === id && each.group !== null && lost.includes(each.group))
  return Object.fromEntries(Object.entries(chosen).filter(([id]) => !(isThere(id) && isFree(id))))
}

/** `chosen` without a `toggles` or a `feel` with nothing in it; undefined when nothing is set. */
export function tidyLivLiv(chosen: TogglesAndFeel | undefined): TogglesAndFeel | undefined {
  if (!chosen) return undefined
  const toggles = chosen.toggles && Object.keys(chosen.toggles).length > 0 ? chosen.toggles : undefined
  const feel = chosen.feel && Object.keys(chosen.feel).length > 0 ? chosen.feel : undefined
  return toggles || feel ? { ...(toggles ? { toggles } : {}), ...(feel ? { feel } : {}) } : undefined
}

/** The same for two that say the same. */
export function livlivKey(chosen: TogglesAndFeel | undefined): string {
  const clean = tidyLivLiv(chosen)
  if (!clean) return ''
  const toggles = clean.toggles ? Object.entries(clean.toggles).sort(([a], [b]) => a.localeCompare(b)) : []
  const feel = clean.feel ? FEELS.filter(name => clean.feel![name] !== undefined).map(name => [name, clean.feel![name]]) : []
  return JSON.stringify({ t: toggles, f: feel })
}

/** By what one who is loaded is told apart, and a figure in a film: its file, and what was chosen of it. */
export const loadKey = (of: { package: string, livliv?: TogglesAndFeel } | null | undefined): string | null => (of ? [of.package, livlivKey(of.livliv)].filter(Boolean).join(' ') : null)

type Labels = Readonly<Record<string, string>>

/**
 * What `id` is called in `lang`, on one line: of `labels` that in it, else that in English, in Chinese, or any, in the order
 * of the player's own `pickLabel` (which would bring all of the player into the first page). `usual`: what goes before one in
 * another language.
 */
export function nameIn(id: string, labels: Labels = {}, lang: Language, usual?: string): string {
  const first = (tags: readonly string[]) => tags.map(tag => line(labels[tag], 80)).find(Boolean)
  return first(lang === 'zh' ? ['zh', 'zh-Hans', 'zh-Hant'] : [lang]) ?? usual ?? first(['en', 'zh', ...Object.keys(labels)]) ?? id
}

/** What a face of a character's own is called: where its file does not say it in `lang`, as LivLiv calls it. */
export const faceName = (id: string, labels: Labels | undefined, lang: Language): string => nameIn(id, labels, lang, STANDARD_FACES[id]?.[lang])

/** The faces of a character's own, in the order its file has them in. */
export function ownFacesOf({ expressions = [], layers }: Pick<ModelDef, 'expressions' | 'layers'>): OwnFace[] {
  const told = expressions.map(({ id, label, labels = label ? { und: label } : undefined }) => ({ id, ...(labels ? { labels } : {}) }))
  const drawn = layers.filter(({ role }) => role === 'expr').map(({ param }) => ({ id: param ?? 'smile' }))
  const all = new Map<string, OwnFace>()
  // `x_toggle` is written for players from before there were toggles: they hide a toggle's layers by it.
  for (const face of [...told, ...drawn]) if (OWN_ID.test(face.id) && face.id !== 'x_toggle' && !all.has(face.id)) all.set(face.id, face)
  return [...all.values()]
}

/** Extracts toggle slots from `model.toggles` using the exact semantics of `@livliv-dev/player`'s `ToggleStore` (missing `default` = on, empty `group` = null, first default-on per group wins). */
export function togglesOf(model: Pick<ModelDef, 'toggles'>): ToggleSlot[] {
  const seenIds = new Set<string>()
  const seenGroups = new Set<string>()
  const out: ToggleSlot[] = []
  for (const decl of model.toggles ?? []) {
    if (!decl || typeof decl.id !== 'string' || !OWN_ID.test(decl.id) || seenIds.has(decl.id)) continue
    seenIds.add(decl.id)
    const group = decl.group || null
    let defaultOn = decl.default !== false
    if (defaultOn && group) {
      if (seenGroups.has(group)) defaultOn = false
      else seenGroups.add(group)
    }
    out.push({ id: decl.id, group, defaultOn, ...(decl.label ? { labels: decl.label } : {}) })
  }
  return out
}

/** Times this near are the same (s). */
const SAME = 1e-6

/**
 * What the segments of the toggles set at `time`, in the order those begin in: of each toggle the last to begin of those that
 * go on then; where none does, the last there was, if it is held until the next. After the film's own (`statesOf`) they come to
 * the same however that time is come to.
 */
export function togglePatchesAt(film: Pick<Film, 'segments'>, time: number): Record<string, boolean>[] {
  const last = new Map<string, Segment>()
  const begun = film.segments.filter(({ part, start }) => part === 'toggle' && start <= time + SAME).sort((a, b) => a.start - b.start)
  for (const each of begun) last.set(each.kind, each)
  const on = new Map([...last].filter(([, { then }]) => then === 'hold'))
  for (const each of begun) if (time < each.start + each.duration - SAME) on.set(each.kind, each)
  return begun.flatMap(each => {
    const id = on.get(each.kind) === each ? ownId(each.kind) : null
    return id ? [{ [id]: each.amount >= 0.5 }] : []
  })
}
