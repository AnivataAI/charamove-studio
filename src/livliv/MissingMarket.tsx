// Of a film whose characters came from the LivLiv Market: one that is not on this computer, and one that was updated.

import type { Bench } from '../animate/bench'
import type { Film } from '../animate/document'
import type { LivLivSource } from './useLivLiv'
import { useEffect } from 'react'
import { everyone, figureOf, wholeFilm } from '../animate/cast'
import { marketStateLabel, words } from '../animate/copy'
import { Button } from '../controls'
import { copy } from '../copy'
import { connectHow, livlivError } from '../LivLivAccountField'
import { useLivLivShelf } from '../livlivShelf'
import { signedIn, useSignIn } from '../signIn'
import { Notice } from './Notice'
import { ConnectButton } from './Shelves'

type Figure = NonNullable<Film['figure']>

/** Those of `film` that are of the Market and not here, each file once. */
function missingOf(film: Film, bench: Bench): Figure[] {
  const all = everyone(film).map(who => figureOf(film, who))
  const missing = all.filter((figure): figure is Figure => figure?.from?.shelf === 'market' && !bench.state.characters.some(({ hash }) => hash === figure.package))
  return [...new Map(missing.map(figure => [figure.package, figure])).values()]
}

export function MissingMarket({ livliv, bench, film, disabled }: { livliv: LivLivSource, bench: Bench, film: Film, disabled: boolean }) {
  const { known } = useSignIn(livliv.account)
  const missing = missingOf(wholeFilm(film), bench)
  const wanted = signedIn(known) && missing.length > 0
  useEffect(() => { if (wanted) void livliv.shelf.load('market') }, [wanted, livliv.account.session, livliv.shelf])
  return missing.map(figure => <MissingOne key={figure.package} livliv={livliv} figure={figure} disabled={disabled} />)
}

function MissingOne({ livliv, figure, disabled }: { livliv: LivLivSource, figure: Figure, disabled: boolean }) {
  const { known } = useSignIn(livliv.account)
  const { market } = useLivLivShelf(livliv.shelf)
  const { id } = figure.from!
  const owned = market.items.find(item => item.id === id)
  const blocked = owned ? marketStateLabel(owned.state) : null
  /** It may be on a page that was not read yet. */
  const maybe = !owned && market.next !== null
  const view = <Button quiet disabled={disabled} onClick={() => livliv.onOpenMarket(id)}>{words.livlivMarketView}</Button>
  const fetch = (name: string, useAvailable: boolean) => (
    <Button main busy={livliv.importing === `market:${id}`} disabled={disabled || livliv.importing !== null} onClick={() => livliv.onDownloadMissing(figure, useAvailable)}>{name}</Button>
  )
  const name = <p><strong>{words.livlivMarketMissing(figure.name)}</strong></p>
  if (!signedIn(known)) return <Notice actions={<><ConnectButton livliv={livliv} disabled={disabled} />{view}</>}>{name}<p className="hint">{connectHow(known, words.livlivMarketConnectHow)}</p></Notice>
  if (market.loading && !market.loaded) return <Notice>{name}<p className="hint">{copy.livlivLooking}</p></Notice>
  if (market.problem && !market.loaded) {
    return <Notice actions={<Button disabled={disabled} onClick={() => void livliv.shelf.load('market', true)}>{copy.again}</Button>}>{name}<p className="note" role="alert">{livlivError(market.problem)}</p></Notice>
  }
  if (blocked) return <Notice actions={owned!.state === 'plus_expired' && view}>{name}<p className="hint">{blocked}</p></Notice>
  if (!owned && !maybe) return <Notice actions={view}>{name}<p className="hint">{words.livlivMarketNotOwned(figure.name)}</p></Notice>
  if (livliv.fallbackMarket.has(figure.package)) return <Notice actions={fetch(words.livlivMarketUseAvailable, true)}>{name}<p className="hint">{words.livlivMarketRevMissing(figure.name)}</p></Notice>
  return <Notice actions={<>{fetch(words.livlivMarketDownload, false)}{maybe && view}</>}>{name}</Notice>
}

/** Asked once a character in the film was updated on this computer. */
export function ReplaceNotice({ livliv: { pendingReplace, onReplaceConfirm, onReplaceDismiss }, disabled, onReplaced }: { livliv: LivLivSource, disabled: boolean, onReplaced: () => void }) {
  if (!pendingReplace) return null
  const replace = () => {
    onReplaced()
    onReplaceConfirm()
  }
  return (
    <Notice
      actions={(
        <>
          <Button main disabled={disabled} onClick={replace}>{words.livlivReplaceYes}</Button>
          <Button quiet disabled={disabled} onClick={onReplaceDismiss}>{words.livlivReplaceNo}</Button>
        </>
      )}
    >
      <p>{words.livlivReplaceInFilm(pendingReplace.about.name)}</p>
    </Notice>
  )
}
