// Who made a LivLiv character, on what terms, and the mark it asks for: as its file says, which anyone may have
// written. It is only ever shown, and cut to what can be.

import type { ModelDef } from '@livliv-dev/player/runtime'

export interface About {
  name: string
  author: { name: string, url?: string } | null
  license: { id: string, url?: string, text?: string } | null
  watermark: { kind: 'livliv' | 'text' | 'none', text?: string, center: boolean }
}

/** A character that is kept here: what its file is, and what it says of itself. */
export interface Character {
  /** Its file's SHA-256: what it is kept under. */
  hash: string
  about: About
  /** A small picture of it, as a data URL the page made. */
  portrait?: string
}

/** What a film calls one by. */
export const characterKey = (hash: string) => `livliv:${hash}`

/** `value` as one line of text of up to `most` letters, without what cannot be seen or would turn the line about. */
function line(value: unknown, most: number): string {
  if (typeof value !== 'string') return ''
  const clean = value.slice(0, most * 4).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]+/gu, ' ').replace(/\s+/g, ' ').trim()
  const letters = [...clean]
  return letters.length > most ? `${letters.slice(0, most - 1).join('')}…` : clean
}

function address(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 500 || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return url.protocol === 'https:' && url.username === '' && url.password === '' ? url.href : undefined
}

/** What `model` says of itself. */
export function aboutOf({ name, meta, watermark }: Pick<ModelDef, 'name' | 'meta' | 'watermark'>): About {
  const [author, license] = [line(meta?.author?.name, 80), line(meta?.license?.id, 60)]
  const [home, terms, text] = [address(meta?.author?.url), address(meta?.license?.url), line(meta?.license?.text, 1000)]
  // As the player reads it: before there was `meta`, the mark was a word of its own.
  const mark = meta ? meta.watermark : watermark ? { kind: watermark === 'LivLiv' ? 'livliv' as const : 'text' as const, text: watermark } : undefined
  const said = mark?.kind === 'text' ? line(mark.text ?? watermark, 60) : ''
  return {
    name: line(name, 80) || 'LivLiv',
    author: author ? { name: author, ...(home ? { url: home } : {}) } : null,
    license: license || text ? { id: license, ...(terms ? { url: terms } : {}), ...(text && text !== license ? { text } : {}) } : null,
    watermark: { kind: mark?.kind === 'text' && !said ? 'none' : mark?.kind ?? 'none', ...(said ? { text: said } : {}), center: mark?.center !== false },
  }
}
