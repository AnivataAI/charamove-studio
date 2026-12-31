// The shelves of LivLiv (../livlivShelf.ts) among the figures there are to choose from, and what they say of those that
// came from there: a newer version, or that it is not to be had any more.

import type { ReactNode } from 'react'
import type { Bench } from '../animate/bench'
import type { Film } from '../animate/document'
import type { LivLivShelfState, Row } from '../livlivShelf'
import type { Character, CharacterFrom, Shelf } from './about'
import type { LivLivImportRequest, LivLivSource } from './useLivLiv'
import { useEffect, useState } from 'react'
import { marketStateLabel, words } from '../animate/copy'
import { Button, IconButton, Segments } from '../controls'
import { copy, language } from '../copy'
import { Icon } from '../Icon'
import { connectHow, connectName, livlivError } from '../LivLivAccountField'
import { livlivOpen, nameOnShelf, useLivLivShelf } from '../livlivShelf'
import { signedIn, useSignIn } from '../signIn'
import { characterKey, matchLocal, sameFrom } from './about'

const isReady = (row: Row): boolean => ('state' in row ? row.state === 'ok' : row.package !== null)

export function ConnectButton({ livliv, disabled }: { livliv: LivLivSource, disabled: boolean }) {
  const { known } = useSignIn(livliv.account)
  return <Button main disabled={disabled} onClick={livliv.onConnect}>{connectName(known)}</Button>
}

/** Keeps the newest local copy for each LivLiv remote id (plus whichever is currently selected) so re-imports stay tidy while old files remain intact on disk. */
export function localChoices(theirs: readonly Character[], chosen: string | undefined): Character[] {
  const seen = new Set<string>()
  return theirs.filter(character => {
    if (characterKey(character) === chosen || !character.from) return true
    const tag = `${character.from.shelf}:${character.from.id}`
    if (seen.has(tag)) return false
    seen.add(tag)
    return true
  })
}

interface Choosing {
  livliv: LivLivSource
  /** Those that are kept here. */
  local: readonly Character[]
  chosen: string | undefined
  disabled: boolean
  onCharacter: (character: Character) => void
}

/** One on a shelf. The whole of it is pressed: one that is here goes into the film, any other is fetched first. */
function OnShelf({ shelf, item, picture, livliv, local, chosen, disabled, onCharacter }: Choosing & { shelf: Shelf, item: Row, picture: string | undefined }) {
  const { best, hasUpdate } = matchLocal(local, shelf, item.id, item.rev)
  const blocked = 'state' in item ? marketStateLabel(item.state) : null
  const ready = isReady(item)
  const busy = livliv.importing === `${shelf}:${item.id}`
  const held = disabled || livliv.importing !== null
  const name = nameOnShelf(item, language)
  const seen = picture ?? best?.portrait
  const inside = (
    <>
      <span className="portrait" style={seen ? { backgroundImage: `url(${seen})` } : undefined} aria-hidden>
        {!seen && <Icon name="body" />}
        {(busy || (!best && ready)) && <span className="shelf-fetch">{busy ? <span className="spin" /> : <Icon name="fetch" size={14} />}</span>}
      </span>
      <span className="name">{name}{(blocked ?? (!best && !ready)) && <small>{blocked ?? words.livlivUnavailable}</small>}</span>
    </>
  )
  return (
    <li>
      {best
        ? <button type="button" className="row" aria-pressed={characterKey(best) === chosen} disabled={held} onClick={() => onCharacter(best)}>{inside}</button>
        : ready
          ? <button type="button" className="row" aria-label={words.livlivImportOne(name)} aria-busy={busy} disabled={held} onClick={() => livliv.onImport({ shelf, item })}>{inside}</button>
          : <div className="row still shelf-gone">{inside}</div>}
      {hasUpdate && ready && <Button busy={busy} disabled={held} onClick={() => livliv.onImport({ shelf, item, update: true })}>{words.livlivUpdate}</Button>}
    </li>
  )
}

/** What is on one shelf, or why nothing is. */
function OneShelf({ shelf, how, empty, ...choosing }: Choosing & { shelf: Shelf, /** Why to sign in, where that is needed. */ how?: string, empty: string }) {
  const { livliv, disabled } = choosing
  const { known } = useSignIn(livliv.account)
  const { [shelf]: { items, next, loading, more, problem }, pictures } = useLivLivShelf(livliv.shelf)
  if (how !== undefined && !signedIn(known)) return <div className="shelf-none"><p className="hint">{connectHow(known, how)}</p><ConnectButton livliv={livliv} disabled={disabled} /></div>
  if (items.length === 0) {
    if (loading) return <div className="shelf-none"><span className="spin" role="status" aria-label={copy.livlivLooking} /></div>
    if (!problem) return <div className="shelf-none"><p className="hint">{empty}</p></div>
    return <div className="shelf-none"><p className="hint" role="alert">{livlivError(problem)}</p><Button disabled={disabled} onClick={() => void livliv.shelf.load(shelf, true)}>{copy.again}</Button></div>
  }
  return (
    <>
      {problem && <p className="hint" role="alert">{words.livlivOfflineCached}</p>}
      <ul className="choices">
        {items.map(item => <OnShelf key={item.id} {...choosing} shelf={shelf} item={item} picture={item.picture ? pictures[item.picture] : undefined} />)}
      </ul>
      {next !== null && <Button quiet busy={more} disabled={disabled || loading || more} onClick={() => void livliv.shelf.more(shelf)}>{words.livlivMore}</Button>}
    </>
  )
}

type Tab = Shelf | 'here'

/** LivLiv's characters: those that are kept here (`here`: the list of them) and the shelves, one at a time. */
export function Shelves({ here, ...choosing }: Choosing & { here: ReactNode }) {
  const { account, shelf } = choosing.livliv
  const { known } = useSignIn(account)
  const state = useLivLivShelf(shelf)
  const { sample } = state
  const [picked, setPicked] = useState<Tab | null>(null)
  const inside = signedIn(known)
  useEffect(() => {
    if (!inside) return
    void shelf.open('mine')
    void shelf.open('market')
  }, [inside, account.session, shelf])
  useEffect(() => { void shelf.open('sample') }, [shelf])
  const samples = sample.items.length > 0
  const tabs: Tab[] = [...(here ? ['here' as const] : []), ...(livlivOpen(known, state) ? ['mine' as const, 'market' as const] : []), ...(samples ? ['sample' as const] : [])]
  if (tabs.length === 0) return null
  // To begin with, where there is something to choose from.
  const tab = picked && tabs.includes(picked) ? picked : here ? 'here' : inside || !samples ? 'mine' : 'sample'
  const names: Record<Tab, string> = { here: words.livlivLocal, mine: words.livlivMine, market: words.livlivMarket, sample: words.livlivSamples }
  const read = tab === 'sample' ? sample : tab !== 'here' && inside ? state[tab] : null
  return (
    <>
      <div className="shelf-tabs">
        {tabs.length > 1 && <Segments name="LivLiv" value={tab} choices={tabs.map(value => ({ value, name: names[value] }))} onPick={setPicked} />}
        <span style={{ visibility: read ? undefined : 'hidden' }}><IconButton icon="rest" name={copy.livlivRefresh} disabled={!read || read.loading} onClick={() => void (tab !== 'here' && shelf.load(tab, true))} /></span>
      </div>
      <div className="shelf">
        {tab === 'here'
          ? here
          : tab === 'mine'
            ? <OneShelf {...choosing} shelf="mine" how={words.livlivConnectHow} empty={words.livlivEmpty} />
            : tab === 'market'
              ? <OneShelf {...choosing} shelf="market" how={words.livlivMarketConnectHow} empty={words.livlivMarketEmpty} />
              : <OneShelf {...choosing} shelf="sample" empty={words.livlivEmpty} />}
      </div>
    </>
  )
}

/** Said of one that is here and was taken off the Market, or given back: it stays, and is not to be had anew. */
export function GoneNote({ livliv, from }: { livliv: LivLivSource, from: CharacterFrom | undefined }) {
  const { market } = useLivLivShelf(livliv.shelf)
  const state = from?.shelf === 'market' ? market.items.find(({ id }) => id === from.id)?.state : undefined
  const note = state && state !== 'plus_expired' && marketStateLabel(state)
  return note ? <small>{note}</small> : null
}

/** The version LivLiv has now of one that is in the film, when that is another: `here` already, or to be `asked` for. */
function newerOf(state: LivLivShelfState, bench: Bench, figure: Film['figure']): { here?: Character, asked?: LivLivImportRequest } {
  const from = bench.fromOf(figure)
  const item = from && state[from.shelf].items.find(({ id }) => id === from.id)
  if (!item?.rev || item.rev === from!.rev) return {}
  const here = bench.state.characters.find(each => each.hash !== figure!.package && sameFrom(each.from, from) && each.from?.rev === item.rev)
  return here ? { here } : isReady(item) ? { asked: { shelf: from!.shelf, item, update: true } } : {}
}

interface InFilm {
  livliv: LivLivSource
  bench: Bench
  figure: Film['figure']
}

/** What the shelves say of one in the film, beside its name. */
export function LivLivNotes({ livliv, bench, figure }: InFilm) {
  const { here, asked } = newerOf(useLivLivShelf(livliv.shelf), bench, figure)
  return (
    <>
      {(here || asked) && <small>{words.livlivNewer}</small>}
      <GoneNote livliv={livliv} from={bench.fromOf(figure)} />
    </>
  )
}

/** Takes the newer version of one in the film. */
export function UpdateButton({ livliv, bench, figure, disabled, onCharacter }: InFilm & { disabled: boolean, onCharacter: (character: Character) => void }) {
  const { here, asked } = newerOf(useLivLivShelf(livliv.shelf), bench, figure)
  if (here) return <Button disabled={disabled} onClick={() => onCharacter(here)}>{words.livlivUpdate}</Button>
  if (!asked) return null
  return <Button busy={livliv.importing === `${asked.shelf}:${asked.item.id}`} disabled={disabled || livliv.importing !== null} onClick={() => livliv.onImport(asked)}>{words.livlivUpdate}</Button>
}
