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
  const made = figure.site.made[index]
  return made ? new Date(made).toLocaleString(language, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : copy.versionOnSite
}
