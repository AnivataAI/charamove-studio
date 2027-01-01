// The shelves of LivLiv (src-tauri/src/livliv_shelf.rs): the user's own characters, those had on the Market, and the
// samples, which need no account; each read a page at a time, with a small picture of everyone on them.

import type { LivLivAccountKnown, LivLivMarketCharacter, LivLivPage, LivLivRemoteCharacter, LivLivSampleCharacter, StudioHost } from './host.ts'
import type { Bench } from './animate/bench.ts'
import type { Language } from './copy.ts'
import type { Character, Shelf } from './livliv/about.ts'
import type { LivLivAccount } from './livlivAccount.ts'
import { useSyncExternalStore } from 'react'
import { codeOf } from './host.ts'
import { sameFrom } from './livliv/about.ts'
import { nameIn } from './livliv/toggles.ts'
import { signedIn } from './signIn.ts'

/** What has been read of a shelf. */
export interface Listed<T> {
  items: readonly T[]
  /** Where the next page begins; null after the last. */
  next: string | null
  /** The first page is being read, or the next one. */
  loading: boolean
  more: boolean
  /** It was read once: while it cannot be read anew, what was there stays. */
  loaded: boolean
  /** Why it could not be read the last time: a code. */
  problem: string | null
}

interface Rows {
  mine: LivLivRemoteCharacter
  market: LivLivMarketCharacter
  sample: LivLivSampleCharacter
}

/** One on a shelf. */
export type Row = Rows[Shelf]

/** What one on a shelf is called: on the Market in `language`. */
export const nameOnShelf = ({ id, name }: Row, language: Language): string => (typeof name === 'string' ? name || id : nameIn(id, name, language))

/** Which one is brought here: `package`, its file, of those that are not of the Market; `rev`, that version of one of the Market, else the newest. */
export interface Wanted {
  id: string
  package?: string | null
  rev?: string
}

export type LivLivShelfState = { [S in Shelf]: Listed<Rows[S]> } & {
  /** Object URLs of the pictures, by their paths. */
  pictures: Readonly<Record<string, string>>
}

export type LivLivShelfHost = Pick<StudioHost, 'livlivCharacters' | 'livlivMarket' | 'livlivSamples' | 'livlivPicture'>

const PAGE = 50
/** So many pictures are read at once. */
const PICTURES_AT_ONCE = 6
const NONE: Listed<never> = { items: [], next: null, loading: false, more: false, loaded: false, problem: null }

export class LivLivShelf {
  private now: LivLivShelfState = { mine: NONE, market: NONE, sample: NONE, pictures: {} }
  private readonly told = new Set<() => void>()
  /** Counts what was begun of each, so that what an earlier one comes to is let go; and how often the account's were cleared. */
  private readonly turns = { mine: 0, market: 0, sample: 0, account: 0 }
  private waiting: { path: string, shelf: Shelf, turn: number }[] = []
  /** The paths that wait or are being read. */
  private readonly asked = new Set<string>()
  private fetching = 0

  constructor(
    private readonly host: LivLivShelfHost,
    private readonly onEnded: () => void,
    private readonly revoke = (url: string) => URL.revokeObjectURL(url),
  ) {}

  readonly snapshot = (): LivLivShelfState => this.now
  readonly subscribe = (told: () => void): () => void => {
    this.told.add(told)
    return () => this.told.delete(told)
  }

  private put(next: Partial<LivLivShelfState>): void {
    this.now = { ...this.now, ...next }
    for (const told of [...this.told]) told()
  }

  private list(shelf: Shelf, next: Partial<Listed<Row>>): void {
    this.put({ [shelf]: { ...this.now[shelf], ...next } })
  }

  /** Reads the first page, unless that was tried, or is under way: then that is waited for; `again`: all the same. */
  async load(shelf: Shelf, again = false): Promise<void> {
    const { loaded, loading, problem } = this.now[shelf]
    if (again || !(loaded || loading || problem)) this.reading[shelf] = this.read(shelf, null)
    await this.reading[shelf]
  }
  private readonly reading: Partial<Record<Shelf, Promise<void>>> = {}

  /** The same for someone who comes to look at it: where it could not be read, that is tried again. */
  open(shelf: Shelf): Promise<void> {
    return this.load(shelf, this.now[shelf].problem !== null)
  }

  async more(shelf: Shelf): Promise<void> {
    const { loading, more, next } = this.now[shelf]
    if (!loading && !more && next !== null) this.reading[shelf] = this.read(shelf, next)
    await this.reading[shelf]
  }

  /** Reads the page that begins at `before`, the first one when null. */
  private async read(shelf: Shelf, before: string | null): Promise<void> {
    const turn = before === null ? ++this.turns[shelf] : this.turns[shelf]
    this.list(shelf, before === null ? { loading: true, more: false, problem: null } : { more: true, problem: null })
    try {
      const { items, next } = await this.page(shelf, before)
      if (turn !== this.turns[shelf]) return
      const had = before === null ? [] : this.now[shelf].items
      const known = new Set(had.map(({ id }) => id))
      this.list(shelf, { items: [...had, ...items.filter(({ id }) => !known.has(id))], next, loading: false, more: false, loaded: true })
      this.picture(shelf)
    } catch (error) {
      if (turn !== this.turns[shelf]) return
      const problem = codeOf(error)
      if (shelf !== 'sample' && problem === 'livliv-account-ended') this.ended()
      else this.list(shelf, { loading: false, more: false, problem })
    }
  }

  private async page(shelf: Shelf, before: string | null): Promise<LivLivPage<Row>> {
    if (shelf === 'mine') return this.host.livlivCharacters(before, PAGE)
    if (shelf === 'market') return this.host.livlivMarket(before, PAGE)
    return { items: await this.host.livlivSamples(), next: null }
  }

  /** What is on a row after a download, without reading the shelf anew. */
  updateItemRev(shelf: Shelf, id: string, rev: string): void {
    const { items } = this.now[shelf]
    if (rev && items.some(item => item.id === id && item.rev !== rev)) this.list(shelf, { items: items.map(item => (item.id === id ? { ...item, rev } : item)) })
  }

  /** Has `bench` bring one here. Her row then says the version that came, when that is the newest: not one that was asked for by itself, for a film. */
  async take(bench: Pick<Bench, 'takeLivLivCharacter'>, shelf: Shelf, wanted: Wanted): Promise<Character> {
    const isNewest = !wanted.rev || wanted.rev === this.row(shelf, wanted.id)?.rev
    const turn = this.turns.account
    const isLeft = () => shelf !== 'sample' && turn !== this.turns.account
    try {
      const character = await bench.takeLivLivCharacter(shelf, wanted, isLeft).catch(error => this.takeAnew(bench, shelf, wanted, isNewest, isLeft, error))
      const { from } = character
      if (from?.rev && isNewest && turn === this.turns.account && sameFrom(from, { shelf, id: wanted.id })) this.updateItemRev(shelf, wanted.id, from.rev)
      return character
    } catch (error) {
      // Of who was signed in when it was asked for: another may be by now.
      if (codeOf(error) === 'livliv-account-ended' && turn === this.turns.account) this.ended()
      throw error
    }
  }

  /** One of the Market was not to be had as her row says: it is read anew, for there may be a newer version of her, or she is not to be had any more (`livliv-state …`). */
  private async takeAnew(bench: Pick<Bench, 'takeLivLivCharacter'>, shelf: Shelf, { id, rev }: Wanted, isNewest: boolean, isLeft: () => boolean, error: unknown): Promise<Character> {
    const code = codeOf(error)
    const isOld = code === 'livliv-rev-missing' && rev !== undefined && isNewest
    if (shelf !== 'market' || !(isOld || code === 'livliv-refused 403') || isLeft()) throw error
    await this.load(shelf, true)
    if (isLeft()) throw error
    if (isOld) return bench.takeLivLivCharacter(shelf, { id }, isLeft)
    const { state = 'ok' } = this.row(shelf, id) ?? {}
    throw state === 'ok' ? error : new Error(`livliv-state ${state}`)
  }

  private row<S extends Shelf>(shelf: S, id: string): Rows[S] | undefined {
    return (this.now[shelf].items as readonly Rows[S][]).find(each => each.id === id)
  }

  /** The sign-in is not good any more, as an answer said. */
  private ended(): void {
    this.reset()
    this.onEnded()
  }

  /** Clears what is of the account; the samples stay. */
  reset(): void {
    for (const each of ['mine', 'market', 'account'] as const) this.turns[each] += 1
    delete this.reading.mine
    delete this.reading.market
    this.waiting = this.waiting.filter(({ path, shelf }) => shelf === 'sample' || !this.asked.delete(path))
    if (this.now.mine === NONE && this.now.market === NONE) return
    this.put({ mine: NONE, market: NONE })
    this.dropPictures()
  }

  private shown(): Set<string | null> {
    const { mine, market, sample } = this.now
    return new Set([mine, market, sample].flatMap(({ items }) => items.map(({ picture }) => picture)))
  }

  /** Lets go of the pictures of those who are on no shelf any more. */
  private dropPictures(): void {
    const shown = this.shown()
    const all = Object.entries(this.now.pictures)
    const gone = all.filter(([path]) => !shown.has(path))
    for (const [, url] of gone) this.revoke(url)
    if (gone.length > 0) this.put({ pictures: Object.fromEntries(all.filter(([path]) => shown.has(path))) })
  }

  /** Has the pictures of those on `shelf` read that are not there yet. */
  private picture(shelf: Shelf): void {
    this.dropPictures()
    for (const { picture: path } of this.now[shelf].items) {
      if (!path || this.now.pictures[path] || this.asked.has(path)) continue
      this.asked.add(path)
      this.waiting.push({ path, shelf, turn: this.turns.account })
    }
    this.pump()
  }

  private pump(): void {
    while (this.fetching < PICTURES_AT_ONCE && this.waiting.length > 0) void this.fetch(this.waiting.shift()!)
  }

  private async fetch({ path, shelf, turn }: LivLivShelf['waiting'][number]): Promise<void> {
    const stale = () => (shelf !== 'sample' && turn !== this.turns.account) || !this.shown().has(path)
    if (stale()) return void this.asked.delete(path)
    this.fetching += 1
    try {
      const url = await this.host.livlivPicture(path)
      if (stale()) this.revoke(url)
      else this.put({ pictures: { ...this.now.pictures, [path]: url } })
    } catch (error) {
      // One without a picture is shown without it.
      if (!stale() && shelf !== 'sample' && codeOf(error) === 'livliv-account-ended') this.ended()
    }
    this.fetching -= 1
    this.asked.delete(path)
    // Someone signed in anew meanwhile: the same picture may be wanted again, and was not asked for while this went on.
    if (turn !== this.turns.account) this.picture(shelf)
    else this.pump()
  }
}

/** Keeps `shelf` tied to `account` regardless of whether any shelf UI is mounted: clears on sign-out, expiry, or new sign-in. */
export function bindLivLivShelf(account: LivLivAccount, shelf: LivLivShelf): () => void {
  let { session } = account
  const sync = () => {
    if (account.session === session && signedIn(account.snapshot().known)) return
    session = account.session
    shelf.reset()
  }
  sync()
  return account.subscribe(sync)
}

export const useLivLivShelf = (shelf: LivLivShelf): LivLivShelfState => useSyncExternalStore(shelf.subscribe, shelf.snapshot)

/**
 * Whether LivLiv takes this app: it shows its featured characters to it then, and before that there is no way in to be
 * shown. Someone who is signed in has been let in.
 */
export const livlivOpen = (known: LivLivAccountKnown | null, { sample }: LivLivShelfState): boolean => known !== null || sample.items.length > 0
