// Whose work a character is, on what terms, and the mark it asks for: of one played as it is, and of a figure made of one.

import type { About } from './livliv/about'
import { copy } from './copy'
import { forbidsChanges } from './livliv/made'

/** Who made a character, and on what terms, as its file says. */
export function Terms({ about: { author, license, watermark } }: { about: About }) {
  const { notSaid, markUnknown } = copy.livliv
  return (
    <>
      <dl className="terms">
        <dt>{copy.livliv.author}</dt>
        <dd>{author?.name ?? notSaid}{author?.url && <small>{author.url}</small>}</dd>
        <dt>{copy.livliv.terms}</dt>
        <dd>{license ? license.id || license.text : notSaid}{license?.id && license.text && <small>{license.text}</small>}{license?.url && <small>{license.url}</small>}</dd>
      </dl>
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
