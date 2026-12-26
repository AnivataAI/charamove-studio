// How long what was just done, or went wrong, is said for.

export interface Message {
  text: string
  /** Something went wrong. */
  bad?: boolean
  /** Something done: saved, exported. */
  good?: boolean
  /** Said until it is closed: it is still so, or tells where something was put. */
  stays?: boolean
}

/** How long (ms) `message` is there to be read; null: until it is closed or the next thing is said. */
export function readingTime({ text, bad, stays }: Message): number | null {
  if (bad || stays) return null
  // A Chinese or Japanese letter takes about as long to read as three of the others.
  const length = [...text].reduce((sum, letter) => sum + (letter > '⺀' ? 3 : 1), 0)
  return Math.min(12_000, 4_000 + length * 50)
}
