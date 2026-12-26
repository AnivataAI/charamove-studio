// Reads a Catchlight character's file (.clm). It comes from anyone: here it is seen to that it is one, is not too
// large, and holds all that its table of contents says; its player holds what is within to limits of its own (how
// large a picture, how many of anything) as it loads it.

import { MOST_BYTES } from '../livliv/read.ts'

/** What every such file begins with. As in src-tauri/src/characters.rs. */
export const HEAD = 'NYANPASU'
/** The versions of the format that its player reads. */
const [OLDEST, NEWEST] = [5, 7]
const MOST_SECTIONS = 4096
/** Where the table begins, and how long each line of it is, bytes: what it is of, where that begins (8), how long it is. */
const [TABLE, LINE] = [14, 16]

/** Why a file is not taken: it is no such character; it is of a version its player no longer reads, or not yet; it is too large; it is damaged; nothing of it can be moved. */
export class CatchlightRefused extends Error {
  constructor(readonly code: 'not-one' | 'older' | 'newer' | 'large' | 'broken' | 'still', cause?: unknown) {
    super(`catchlight-${code}`, { cause })
  }
}

/** `bytes`, once it is seen that a character may be in them. */
export function readCatchlight(bytes: ArrayBuffer): Uint8Array<ArrayBuffer> {
  if (bytes.byteLength > MOST_BYTES) throw new CatchlightRefused('large')
  const view = new DataView(bytes)
  if (bytes.byteLength < TABLE || [...HEAD].some((letter, at) => view.getUint8(at) !== letter.charCodeAt(0))) throw new CatchlightRefused('not-one')
  const version = view.getUint16(8, true)
  if (version < OLDEST || version > NEWEST) throw new CatchlightRefused(version < OLDEST ? 'older' : 'newer')
  const sections = view.getUint32(10, true)
  if (sections === 0 || sections > MOST_SECTIONS || TABLE + sections * LINE > bytes.byteLength) throw new CatchlightRefused('broken')
  for (let at = TABLE; at < TABLE + sections * LINE; at += LINE) {
    if (view.getBigUint64(at + 4, true) + BigInt(view.getUint32(at + 12, true)) > BigInt(bytes.byteLength)) throw new CatchlightRefused('broken')
  }
  return new Uint8Array(bytes)
}
