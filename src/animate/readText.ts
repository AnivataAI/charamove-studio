// A text file's words, whatever letters it was written in.

import { language } from '../copy'
import { inLetters } from './letters'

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
export const decoded = (bytes: Uint8Array<ArrayBuffer>) => inLetters(bytes, language === 'ja')
