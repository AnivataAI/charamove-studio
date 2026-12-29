// A mouth that says something, to see how the figure talks: a few syllables, then a breath, over and over.

import type { Mouth } from './animate/mouthShapes.ts'
import { mouthOf } from './animate/mouthShapes.ts'

/** What is said, a syllable each; null is a pause as long. */
const SAID: readonly (Mouth | null)[] = ['a', 'i', 'o', 'closed', 'e', 'a', null, 'u', 'a', 'narrow', 'i', 'o', 'e', 'a', null, null, null, null]
/** How long (s) a syllable is, how much of it the mouth is open, and how far it still is as the next begins. */
const SYLLABLE = 0.17
const OPEN = 0.65
const LESS = 0.4

/** What the mouth is set to `seconds` after she began. */
export function talkAt(seconds: number): ReturnType<typeof mouthOf> {
  const at = Math.max(0, seconds) / SYLLABLE
  const shape = SAID[Math.floor(at) % SAID.length]
  return shape === null ? mouthOf('a', 0) : mouthOf(shape, at % 1 < OPEN ? 1 : LESS)
}
