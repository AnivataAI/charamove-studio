// The shapes a mouth takes for what is said, and what the figure is set to for each.

import type { Anime25DDriver } from '@myriad-you/figure-player'

/** The five vowels, the lips shut (m, b, p), and nearly shut with a hiss through (s, sh, ch). */
export const MOUTH_SHAPES = ['a', 'i', 'u', 'e', 'o', 'closed', 'narrow'] as const
export type Mouth = (typeof MOUTH_SHAPES)[number]

/** A pause shorter than this (s) does not bring the mouth to rest. */
export const PAUSE = 0.3

type Set = Pick<Anime25DDriver, 'jaw' | 'mouthWide' | 'mouthRound' | 'mouthNarrow' | 'mouthSeal' | 'mouthScale'>

export const SHUT: Readonly<Set> = { jaw: 0, mouthWide: 0, mouthRound: 0, mouthNarrow: 0, mouthSeal: 0, mouthScale: 1 }

/** Each shape at its fullest: the vowels as the player's clips have them. */
const FULL: Record<Mouth, Partial<Set>> = {
  a: { jaw: 0.85 },
  i: { jaw: 0.25, mouthWide: 0.85 },
  u: { jaw: 0.3, mouthRound: 0.85 },
  e: { jaw: 0.5, mouthWide: 0.5 },
  o: { jaw: 0.6, mouthRound: 0.6 },
  closed: { mouthSeal: 1 },
  narrow: { jaw: 0.2, mouthNarrow: 0.6 },
}

/** What the mouth is set to for `shape`, opened `amount`: 1 is as wide as one speaks, and past it the mouth is larger, its shape as it was. Lips that are shut are shut whatever the amount. */
export function mouthOf(shape: Mouth, amount: number): Set {
  const by = shape === 'closed' ? 1 : amount
  return { ...SHUT, ...Object.fromEntries(Object.entries(FULL[shape]).map(([name, value]) => [name, Math.min(1, value * (name === 'jaw' ? by : Math.min(1, by)))])), mouthScale: Math.max(1, by) }
}
