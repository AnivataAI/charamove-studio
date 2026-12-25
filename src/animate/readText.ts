// A text file's words, whatever letters it was written in.

import { language } from '../copy'

/** No words of twenty minutes are so many: it is another kind of file. */
const [MOST_BYTES, MOST_LETTERS] = [1_000_000, 200_000]

/** A text file's words; an old one may be in its language's own letters. */
export async function readText(file: File): Promise<string> {
  if (file.size > MOST_BYTES) throw new Error('words-long')
  const text = decoded(new Uint8Array(await file.arrayBuffer()))
  if (text.length > MOST_LETTERS) throw new Error('words-long')
  return text
}

/** Words of a file, by the letters they are in. */
export function decoded(bytes: Uint8Array<ArrayBuffer>): string {
  const wide = bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le' : bytes[0] === 0xFE && bytes[1] === 0xFF ? 'utf-16be' : null
  for (const letters of wide ? [wide] : ['utf-8', ...(language === 'ja' ? ['shift_jis', 'gb18030'] : ['gb18030', 'shift_jis'])]) {
    try {
      return new TextDecoder(letters, { fatal: true }).decode(bytes)
    } catch {
      // Not in these.
    }
  }
  return new TextDecoder().decode(bytes)
}
