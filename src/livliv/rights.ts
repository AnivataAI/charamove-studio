// What may not be done with a LivLiv character that can be changed here as it is (./adjust) or that a figure is written
// back as (./exportLivLiv.ts): one had on the Market is only played, and a licence without derivatives keeps what was
// changed with the user. Conversion into a figure is as it always was, with its terms said (../ConvertSheet.tsx).

import type { About, CharacterFrom } from './about.ts'
import { forbidsChanges, madeOf } from './made.ts'

/** Why something may not be done; ../copy.ts has the words. */
export type Refusal = 'livliv-market-locked' | 'livliv-nd-no-export' | 'livliv-mark-unknown' | 'livliv-pixels-locked'

const MARKET = /^LicenseRef-LivLiv-Market\b/i

/** Had on LivLiv's Market: by where it came from, or by its file's own licence. */
export const isMarket = ({ license }: Pick<About, 'license'>, from?: CharacterFrom): boolean => from?.shelf === 'market' || MARKET.test(license?.id ?? '')

/** Null where it may be done. */
export interface Rights {
  /** Keeping a changed copy on this computer. */
  keep: Refusal | null
  /** Changing its pictures: LivLiv draws its mark into them. */
  pixels: Refusal | null
  /** Writing it to a file. */
  export: Refusal | null
}

export function rightsOf(about: About, from?: CharacterFrom): Rights {
  const { watermark: { kind } } = about
  const market = isMarket(about, from) ? 'livliv-market-locked' : null
  return {
    keep: market,
    pixels: market ?? (kind === 'none' ? null : 'livliv-pixels-locked'),
    export: market ?? (forbidsChanges(about) ? 'livliv-nd-no-export' : kind === 'other' ? 'livliv-mark-unknown' : null),
  }
}

/** Why the figure with this `playback` may not be written as a LivLiv character: by the one it was made of. */
export function whyNotLivLiv(playback: object): Refusal | null {
  const made = madeOf(playback)
  if (made?.lost.market) return 'livliv-market-locked'
  return made && rightsOf(made.about).export
}
