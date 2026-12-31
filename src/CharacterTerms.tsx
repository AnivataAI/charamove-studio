// Whose work a character is, on what terms, and the mark it asks for: of one played as it is, and of a figure made of one.

import type { About } from './livliv/about'
import { copy } from './copy'
import { forbidsChanges } from './livliv/made'

/** A licence of one's own by its name alone: `LicenseRef-` is for programs. */
const nameOf = (id: string) => (id.startsWith('LicenseRef-') ? id.slice(11).replaceAll('-', ' ') : id)

/** Who made a character, and on what terms, as its file says. `compact`: folds long licence prose behind a summary row. */
export function Terms({ about: { author, license, watermark }, compact = false }: { about: About, compact?: boolean }) {
  const { notSaid, markUnknown } = copy.livliv
  const details = (
    <dl className="terms">
      <dt>{copy.livliv.author}</dt>
      <dd>{author?.name ?? notSaid}{author?.url && <small>{author.url}</small>}</dd>
      <dt>{copy.livliv.terms}</dt>
      <dd>{license ? license.id || license.text : notSaid}{license?.id && license.text && <small>{license.text}</small>}{license?.url && <small>{license.url}</small>}</dd>
    </dl>
  )
  return (
    <>
      {compact
        ? (
            <details className="terms-fold">
              <summary>
                <span>{author?.name ? `${author.name} · ${copy.livliv.terms}` : copy.livliv.terms}</span>
                <small>{license ? nameOf(license.id) || license.text : notSaid}</small>
              </summary>
              {details}
            </details>
          )
        : details}
      {watermark.kind === 'other' && <p className="note">{markUnknown}</p>}
    </>
  )
}

/** The same of the character a figure was made of. `whole`: the terms in full, when `about` has not. */
export function CharacterTerms({ about, whole }: { about: About, whole: string | null }) {
  const { kind } = about.watermark
  return (
    <div className="character-terms">
      <Terms about={about} />
      {whole && <details><summary>{copy.livliv.whole}</summary><p>{whole}</p></details>}
      <p className="note">{forbidsChanges(about) ? copy.livliv.noChanges : copy.livliv.askFirst}</p>
      {kind !== 'none' && kind !== 'other' && <p className="hint">{copy.livliv.mark}</p>}
    </div>
  )
}
