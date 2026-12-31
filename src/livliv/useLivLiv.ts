// What is done with LivLiv's characters while a film is made: one is brought here and put in, put in for an older version
// of it, or fetched for a film that came without it.

import type { Bench, Ready } from '../animate/bench'
import type { Film } from '../animate/document'
import type { StudioHost } from '../host'
import type { LivLivAccount } from '../livlivAccount'
import type { LivLivShelf, Row } from '../livlivShelf'
import type { Character, Shelf } from './about'
import { useEffect, useState } from 'react'
import { codeOf } from '../host'
import { useSignIn } from '../signIn'

export interface LivLivImportRequest {
  shelf: Shelf
  item: Row
  /** It is here already, in another version. */
  update?: boolean
}

export type LivLivSource = ReturnType<typeof useLivLiv>

export function useLivLiv({ host, bench, account, shelf, filmId, onConnect, onReady, onError }: {
  host: StudioHost
  bench: Bench
  account: LivLivAccount
  shelf: LivLivShelf
  filmId: string | undefined
  onConnect: () => void
  /** Has one in the film once she is ready; `add`: beside those who are in it. */
  onReady: (made: () => Promise<Ready>, add?: boolean) => Promise<void>
  onError: (error: unknown) => void
}) {
  /** Who is being brought here, `<shelf>:<id>`: one at a time. */
  const [importing, setImporting] = useState<string | null>(null)
  /** One who was brought here anew, until it is said whether the film takes her too; `isLeft`: by another account by now, or of another film. */
  const [pending, setPending] = useState<{ character: Character, isLeft: () => boolean } | null>(null)
  /** The files of the Market's that a film was made with and that are not to be had any more: another version is offered. */
  const [fallbackMarket, setFallbackMarket] = useState<ReadonlySet<string>>(new Set())
  useSignIn(account)
  useEffect(() => setPending(null), [filmId, account.session])
  // What one account cannot have, another may.
  useEffect(() => setFallbackMarket(new Set()), [filmId, account.session])

  const during = async <T,>(tag: string, job: () => Promise<T>): Promise<T> => {
    setImporting(tag)
    try {
      return await job()
    } finally {
      setImporting(null)
    }
  }

  const onImport = ({ shelf: from, item, update }: LivLivImportRequest, add = false) => {
    if (importing !== null || ('package' in item && item.package === null)) return
    const tag = `${from}:${item.id}`
    const [film, { session }] = [bench.film?.id, account]
    /** Asked for by one who is not signed in any more. */
    const isLeft = () => from !== 'sample' && account.session !== session
    if (!update) return void onReady(() => during(tag, async () => {
      const ready = await bench.readyCharacter(await shelf.take(bench, from, item))
      if (isLeft()) throw new Error('livliv-account-ended')
      return ready
    }), add)
    const isGone = () => isLeft() || bench.film?.id !== film
    during(tag, async () => {
      const character = await shelf.take(bench, from, item)
      if (!isGone() && bench.olderOf(character).length > 0) setPending({ character, isLeft: isGone })
    }).catch((error: unknown) => { if (!isLeft()) onError(error) })
  }

  const onReplaceConfirm = () => {
    if (!pending) return
    setPending(null)
    bench.replaceLivLiv(pending.character, pending.isLeft).catch(onError)
  }

  /** `useAvailable`: the version there is, not the one the film was made with. */
  const onDownloadMissing = ({ package: hash, from }: NonNullable<Film['figure']>, useAvailable: boolean) => {
    if (from?.shelf !== 'market' || importing !== null) return
    const film = bench.film?.id
    const { session } = account
    const isGone = () => (film !== undefined && bench.film?.id !== film) || account.session !== session
    const offer = () => setFallbackMarket(had => new Set([...had, hash]))
    during(`market:${from.id}`, async () => {
      const character = await shelf.take(bench, 'market', { id: from.id, rev: useAvailable ? undefined : from.rev })
      if (isGone()) return
      if (!useAvailable && character.hash !== hash) return offer()
      setFallbackMarket(had => new Set([...had].filter(each => each !== hash)))
      if (character.hash === hash) await bench.reloadMissing()
      else await bench.replaceLivLiv(character, isGone)
    }).catch((error: unknown) => {
      if (isGone()) return
      if (!useAvailable && codeOf(error) === 'livliv-rev-missing') offer()
      else onError(error)
    })
  }

  return {
    account,
    shelf,
    importing,
    pendingReplace: pending?.character ?? null,
    fallbackMarket,
    onConnect,
    onImport,
    onReplaceConfirm,
    onReplaceDismiss: () => setPending(null),
    onDownloadMissing,
    onOpenMarket: (slug: string) => { host.livlivOpenMarket(slug).catch(onError) },
  }
}
