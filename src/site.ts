// The site the studio is connected to, as the page holds it, and what saving there needs.

import type { Figure, SiteShown } from './host'
import { copy, language } from './copy'

export type SiteState =
  | { state: 'none' }
  | { state: 'looking', address: string }
  | { state: 'there', shown: SiteShown }
  /** Connected, but its figures could not be read: `why`, a `site-…` code. */
  | { state: 'failed', address: string, why: string }

/** A site's address as it is said: without `https://`. */
export function placeOf(address: string): string {
  return address.replace(/^https?:\/\//, '')
}

/** Whether a code or address sends its key unencrypted over a network: http, and not to this computer. */
export function exposed(address: string): boolean {
  return /^\s*http:\/\//i.test(address) && !/^\s*http:\/\/(?:localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^/:#]+\.localhost)(?:[:/#]|$)/i.test(address)
}

/** What the shell's error `said` is in words, when it is one of the site's. */
export function siteError(said: string): string | undefined {
  const [code] = said.split(' ', 1)
  if (code === 'site-refused') return copy.siteRefused(said.slice(code.length + 1))
  return copy.siteErrors[code]
}

/** What figure `figure` is called: the site need not have named it. */
export function nameOf(figure: Figure): string {
  return figure.name || (figure.site ? copy.siteKinds[figure.site.kind] ?? copy.figures : '')
}

/** What the version at `index` is called: its number here, when it was made on the site. */
export function versionName(figure: Figure, index: number): string {
  if (!figure.site) return copy.versionLabel(index + 1)
  const named = (made: string, second?: '2-digit') => new Date(made).toLocaleString(language, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second })
  const { made } = figure.site
  if (!made[index]) return copy.versionOnSite
  const name = named(made[index])
  // Two made in one minute are told apart.
  return made.some((other, at) => at !== index && named(other) === name) ? named(made[index], '2-digit') : name
}

/** The connection to a site as the settings show and change it. */
export interface SiteLink {
  /** The site connected to; null when none is. */
  address: string | null
  /** Why the site connected to cannot be read. */
  problem: string | null
  /** Connects by a code; what went wrong, or null. */
  connect: (code: string) => Promise<string | null>
  /** Leaves it; what is to be known of that, or null. */
  disconnect: () => Promise<string | null>
}
