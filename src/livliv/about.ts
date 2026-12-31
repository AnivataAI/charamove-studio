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

/** The shelves of LivLiv: the user's own characters, those had on the Market, and the samples, which are for anyone. */
export type Shelf = 'mine' | 'market' | 'sample'

/** Where a character came from on LivLiv, so re-imports match by character id instead of file hash. */
export interface CharacterFrom {
  id: string
  shelf: Shelf
  rev?: string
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
  /** Set when imported from a LivLiv shelf. */
  from?: CharacterFrom
}

const isTold = (value: unknown, ...lines: string[]): value is Record<string, unknown> => typeof value === 'object' && value !== null && lines.every(name => typeof (value as Record<string, unknown>)[name] === 'string')

const SHELVES = new Set(['mine', 'market', 'sample'])
const FROM_TOKEN = /^[A-Za-z0-9._-]{1,128}$/

/** A safe identifier or revision token for remote LivLiv provenance (`id`, `rev`). */
export const validFromToken = (value: unknown): value is string => typeof value === 'string' && value !== '.' && value !== '..' && FROM_TOKEN.test(value)

/** Keeps a valid `from` provenance object; drops malformed provenance instead of hiding the character. */
export function sanitizeFrom(value: unknown): CharacterFrom | undefined {
  if (!isTold(value, 'id', 'shelf')) return undefined
  if (!SHELVES.has(value.shelf as string) || !validFromToken(value.id)) return undefined
  if (value.rev !== undefined && !validFromToken(value.rev)) return undefined
  return {
    id: value.id as string,
    shelf: value.shelf as CharacterFrom['shelf'],
    ...(value.rev !== undefined ? { rev: value.rev as string } : {}),
  }
}

/** Whether two LivLiv provenance records refer to the same remote character. */
export const sameFrom = (a?: CharacterFrom, b?: CharacterFrom): boolean => Boolean(a && b && a.shelf === b.shelf && a.id === b.id)

/** Finds local copies matching a remote LivLiv character and whether a newer revision is available. */
export function matchLocal(local: readonly Character[], shelf: Shelf, id: string, rev: string) {
  const copies = local.filter(character => character.from?.shelf === shelf && character.from.id === id)
  const currentCopy = rev ? copies.find(character => character.from?.rev === rev) : copies[0]
  const hasCurrent = Boolean(currentCopy)
  const hasUpdate = copies.length > 0 && Boolean(rev) && !hasCurrent
  return { best: currentCopy ?? copies[0], hasAny: copies.length > 0, hasUpdate }
}

/** Merges new provenance onto an existing character record: never downgrades `market` provenance to another shelf. */
export function mergeFrom(existing: CharacterFrom | undefined, incoming: CharacterFrom): CharacterFrom {
  if (existing?.shelf === 'market' && incoming.shelf !== 'market') return existing
  return {
    shelf: incoming.shelf,
    id: incoming.id,
    ...(incoming.rev !== undefined ? { rev: incoming.rev } : existing && sameFrom(existing, incoming) && existing.rev !== undefined ? { rev: existing.rev } : {}),
  }
}

/** What was kept of a character; null when it is not whole. Where it came from is left out alone when that is not. */
export function readCharacter(value: unknown): Character | null {
  if (!isTold(value, 'hash') || !isTold(value.about, 'name')) return null
  if (value.kind !== undefined && value.kind !== 'catchlight') return null
  const { author, license } = value.about
  const maybe = (value: unknown) => value === undefined || typeof value === 'string'
  const whole = (author === null || (isTold(author, 'name') && maybe(author.url))) && (license === null || (isTold(license, 'id') && maybe(license.text) && maybe(license.url)))
    && (value.portrait === undefined || (typeof value.portrait === 'string' && value.portrait.startsWith('data:image/png;')))
  if (!whole) return null
  const { from: told, ...character } = value as Record<string, unknown> & Character
  const from = sanitizeFrom(told)
  return from ? { ...character, from } : character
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
  // If `meta` exists without `meta.watermark`, still honor a legacy top-level `watermark` so adding generator metadata never strips protection.
  const legacyMark = watermark ? { kind: watermark === 'LivLiv' ? 'livliv' as const : 'text' as const, text: watermark, center: true } : undefined
  const rawMark = meta?.watermark !== undefined && meta?.watermark !== null ? meta.watermark : legacyMark
  const markObj = typeof rawMark === 'object' && rawMark !== null && !Array.isArray(rawMark) ? rawMark : undefined
  const kind = rawMark === undefined
    ? 'none'
    : !markObj
        ? 'other'
        : markObj.kind === undefined
            ? 'none'
            : typeof markObj.kind === 'string' && ['livliv', 'text', 'none'].includes(markObj.kind)
                ? markObj.kind
                : 'other'
  const said = markObj?.kind === 'text' ? line(markObj.text ?? watermark, 60) : ''
  return {
    name: line(name, 80) || 'LivLiv',
    author: author ? { name: author, ...(home ? { url: home } : {}) } : null,
    license: license || text || terms ? { id: license, ...(terms ? { url: terms } : {}), ...(text && text !== license ? { text } : {}) } : null,
    watermark: { kind: kind === 'text' && !said ? 'none' : kind, ...(said ? { text: said } : {}), center: markObj?.center !== false },
  }
}
