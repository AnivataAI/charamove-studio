// Who made a LivLiv character, on what terms, and the mark it asks for: as its file says, which anyone may have
// written. It is only ever shown, and cut to what can be.

import type { ModelDef } from '@livliv-dev/player/runtime'

export interface About {
  name: string
  author: { name: string, url?: string } | null
  /** `id` is empty where the terms have no name. */
  license: { id: string, url?: string, text?: string } | null
  /** `other`: a mark there is no drawing of here. */
  watermark: { kind: 'livliv' | 'text' | 'none' | 'other', text?: string, center: boolean }
}

/** A character that is kept here, LivLiv's or another's (../characters.ts): what its file is, and what it says of itself. */
export interface Character {
  /** Its file's SHA-256: what it is kept under. */
  hash: string
  /** Whose it is; LivLiv's when it does not say. */
  kind?: 'catchlight'
  about: About
  /** A small picture of it, as a data URL the page made. */
  portrait?: string
}

const isTold = (value: unknown, ...lines: string[]): value is Record<string, unknown> => typeof value === 'object' && value !== null && lines.every(name => typeof (value as Record<string, unknown>)[name] === 'string')

/** Whether what was kept of one can be shown: the file it was in may be damaged. */
export function isCharacter(value: unknown): value is Character {
  if (!isTold(value, 'hash') || !isTold(value.about, 'name')) return false
  if (value.kind !== undefined && value.kind !== 'catchlight') return false
  const { author, license } = value.about
  const maybe = (value: unknown) => value === undefined || typeof value === 'string'
  return (author === null || (isTold(author, 'name') && maybe(author.url))) && (license === null || (isTold(license, 'id') && maybe(license.text) && maybe(license.url)))
    && (value.portrait === undefined || (typeof value.portrait === 'string' && value.portrait.startsWith('data:image/png;')))
}

/** What a film calls one by. */
export const characterKey = ({ hash, kind }: Pick<Character, 'hash' | 'kind'>) => `${kind ?? 'livliv'}:${hash}`

/** The most that is read of a text, letters of it or not. */
export const MOST_READ = 65536

/** `value` without what cannot be seen or would turn a line about; its lines and spaces are kept. */
export const seen = (value: string) => value.slice(0, MOST_READ).replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]+|[\p{Cf}\p{Zl}\p{Zp}\p{Cs}]+/gu, ' ')

/** `value` as one line of text of up to `most` letters. */
export function line(value: unknown, most: number): string {
  if (typeof value !== 'string') return ''
  const clean = seen(value).replace(/\s+/g, ' ').trim()
  const letters = [...clean]
  return letters.length > most ? `${letters.slice(0, most - 1).join('')}…` : clean
}

/** An address as it can be shown; it is not made a link of. */
function address(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512 || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return /^https?:$/.test(url.protocol) && url.username === '' && url.password === '' ? url.href : undefined
}

/** What `model` says of itself. */
export function aboutOf({ name, meta, watermark }: Pick<ModelDef, 'name'> & Partial<Pick<ModelDef, 'meta' | 'watermark'>>): About {
  const [author, license] = [line(meta?.author?.name, 80), line(meta?.license?.id, 60)]
  const [home, terms, text] = [address(meta?.author?.url), address(meta?.license?.url), line(meta?.license?.text, 1000)]
  // As the player reads it: before there was `meta`, the mark was a word of its own.
  const mark = meta ? meta.watermark : watermark ? { kind: watermark === 'LivLiv' ? 'livliv' as const : 'text' as const, text: watermark } : undefined
  const kind = mark?.kind === undefined ? 'none' : ['livliv', 'text', 'none'].includes(mark.kind) ? mark.kind : 'other'
  const said = mark?.kind === 'text' ? line(mark.text ?? watermark, 60) : ''
  return {
    name: line(name, 80) || 'LivLiv',
    author: author ? { name: author, ...(home ? { url: home } : {}) } : null,
    license: license || text || terms ? { id: license, ...(terms ? { url: terms } : {}), ...(text && text !== license ? { text } : {}) } : null,
    watermark: { kind: kind === 'text' && !said ? 'none' : kind, ...(said ? { text: said } : {}), center: mark?.center !== false },
  }
}
