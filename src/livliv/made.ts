// What a figure that was made of a LivLiv character carries of it: who made the character, on what terms, the mark it
// asks for, and what of it was lost. It stands in the figure's package under `madeFrom` (docs/format.md of the player,
// §5.16), so it goes wherever the package goes; one made of a character in another format says the same there. A
// package may come from anyone: what it says is read as a character's own file is.

import type { ModelDef } from '@livliv-dev/player/runtime'
import type { About } from './about.ts'
import { aboutOf, line, MOST_READ, seen as shown } from './about.ts'

/**
 * What a figure does not have of the character it was made of. `faces`: those drawn whole that it only imitates, by
 * LivLiv's ids; `names`: what the character's file calls those, by language.
 */
export interface Lost {
  faces: { id: string, names: Record<string, string> }[]
  /** The laugh as it was drawn. */
  laugh: boolean
  /** What it had drawn as its smile is the figure's laugh: its smile is done with its usual eyes and mouth. */
  smile: boolean
  /** So many things to put on and take off; ears, cheeks and the like that move by themselves; hanging things that swing. */
  toggles: number
  parts: number
  chains: number
  /** It was had on LivLiv's Market: a file of a free one, or of a Plus member's, does not say so by its licence. */
  market?: true
}

/** What stands in the package under `madeFrom`. */
export interface MadeFrom {
  format: 'livliv'
  name?: string
  author?: { name: string, url?: string }
  license?: { id?: string, url?: string, text?: string }
  watermark: { kind: string, text?: string, center?: boolean }
  lost: Lost
}

export interface MadeOf {
  /** What the character's files end in. */
  format: string
  about: About
  /** Its terms as they are in full, where `about` has only the beginning. */
  terms: string | null
  /** Nothing, of a character that was not LivLiv's. */
  lost: Lost
}

/** The most any text but the terms may be in a package; they, MOST_READ. */
const MOST_WORDS = 512
export const CUT = ' [shortened: the rest is with the character]'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const count = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? Math.min(value as number, 9999) : 0)
const word = (value: unknown) => line(value, 80)

/** `value` as it stands in the character's file, cut to `most`; nothing when nothing is said. */
function words(value: unknown, most = MOST_WORDS, end = '…'): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  // Not within a letter that is two.
  return value.length <= most ? value : `${value.slice(0, most - end.length).replace(/[\uD800-\uDBFF]$/, '')}${end}`
}
/** An address cut short is none. */
const address = (value: unknown) => (typeof value === 'string' && value && value.length <= MOST_WORDS ? value : undefined)
const said = <T extends object>(record: T): T => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T

/** What the package is to say of a character, but for what was lost: in its file's own words. `about` is what that file was read as. */
export function sourceOf({ name, meta }: Pick<ModelDef, 'name' | 'meta'>, { watermark }: Pick<About, 'watermark'>): Omit<MadeFrom, 'lost'> {
  // Before there was `meta` the mark was said otherwise. Never downgrade an unsupported/non-string mark to `'none'`.
  const rawMark = watermark.kind === 'none' ? watermark : (isObject(meta?.watermark) ? meta.watermark : watermark)
  const kind = watermark.kind === 'other' ? (words(rawMark.kind) ?? 'other') : watermark.kind
  const { text, center } = rawMark
  const author = words(meta?.author?.name)
  const license = said({ id: words(meta?.license?.id), url: address(meta?.license?.url), text: words(meta?.license?.text, MOST_READ, CUT) })
  return said({
    format: 'livliv' as const,
    name: words(name),
    author: author === undefined ? undefined : said({ name: author, url: address(meta?.author?.url) }),
    license: Object.keys(license).length > 0 ? license : undefined,
    watermark: said({ kind, text: words(text ?? watermark.text), center: kind === 'none' || kind === 'text' ? undefined : center !== false }),
  })
}

/** Terms in full, as they can be shown. Null when they are no more than `about` has. */
export function termsOf(text: unknown, about: About): string | null {
  const whole = typeof text === 'string' ? shown(text).trim() : ''
  return whole.replace(/\s+/g, ' ') === (about.license?.text ?? about.license?.id ?? '') ? null : whole || null
}

const seen = new WeakMap<object, MadeOf | null>()

/** The character the figure with this `playback` was made of; null for any other figure. */
export function madeOf(playback: object): MadeOf | null {
  const had = seen.get(playback)
  if (had !== undefined) return had
  const { madeFrom } = playback as { madeFrom?: unknown }
  const made = isObject(madeFrom) ? read(madeFrom) : null
  seen.set(playback, made)
  return made
}

/** Whether the figure with this `playback` was made here, of a LivLiv character: how it is put together goes by that. */
export const isOfLivLiv = (playback: object): boolean => madeOf(playback)?.format === 'livliv'

function read({ format, name, author, license, watermark, lost }: Record<string, unknown>): MadeOf {
  const record = (value: unknown) => (isObject(value) ? value : undefined)
  // Pass `watermark` directly (not through `record()`) so malformed primitive/array values classify as `'other'`.
  const about = aboutOf({ name: name as string, meta: { author: record(author), license: record(license), watermark } as unknown as ModelDef['meta'] })
  const livliv = format === 'livliv'
  if (!livliv) {
    about.name = word(name)
    // The mark by that name is another one there; and words that are asked for and not said are a mark all the same.
    if (about.watermark.kind === 'livliv' || (about.watermark.kind === 'none' && record(watermark)?.kind === 'text')) about.watermark.kind = 'other'
  }
  // What another program says was lost is in its own words.
  const gone = livliv && isObject(lost) ? lost : {}
  return {
    // Nothing else is taken for it.
    format: livliv ? 'livliv' : word(format).replace(/^livliv$/, ''),
    about,
    terms: termsOf(record(license)?.text, about),
    lost: {
      faces: (Array.isArray(gone.faces) ? gone.faces : []).slice(0, 64).flatMap(face => (isObject(face) && typeof face.id === 'string'
        ? [{ id: word(face.id), names: Object.fromEntries(Object.entries(isObject(face.names) ? face.names : {}).slice(0, 32).map(([language, each]) => [language, word(each)])) }]
        : [])),
      laugh: gone.laugh === true,
      smile: gone.smile === true,
      toggles: count(gone.toggles),
      parts: count(gone.parts),
      chains: count(gone.chains),
      ...(gone.market === true && { market: true as const }),
    },
  }
}

/** What one of LivLiv's faces is called in `language`, as its file has it. */
export const faceName = ({ id, names }: Lost['faces'][number], language: string): string =>
  names[language] ?? Object.entries(names).find(([key]) => key.startsWith(language))?.[1] ?? names.en ?? id

/** Those of LivLiv's faces there is one of the same meaning for; a figure has nothing for the others. */
const ALIKE = new Set(['smile', 'laugh', 'shy', 'angry', 'sad', 'surprised'])
export const alikeIn = ({ faces }: Lost) => ({ alike: faces.filter(({ id }) => ALIKE.has(id)), gone: faces.filter(({ id }) => !ALIKE.has(id)) })

/**
 * Whether a piece of the figure `from` may go on the figure `onto`. One made of a character keeps its pieces to itself:
 * on another they would be without the character's terms and its mark.
 */
export function mayGoOn(from: object, onto: object): boolean {
  const made = madeOf(from)
  const own = madeOf(onto)
  const said = ({ about, terms, lost: { market } }: MadeOf) => JSON.stringify([about, terms, market === true])
  return !made || (own !== null && said(made) === said(own))
}

/** Its terms are a Creative Commons licence without derivatives: what is changed of it may not be passed on. */
export const forbidsChanges = ({ license }: About): boolean => /^CC[- ]BY(?:[- ]NC)?[- ]ND\b/i.test(license?.id ?? '')
