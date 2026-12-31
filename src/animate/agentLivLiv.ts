// LivLiv's shelves (../livlivShelf.ts) for an AI: who is on them, and one of them brought to this computer. No code and
// no token of the sign-in is ever told: the page has none but the code, which the user reads off the sheet.

import type { Character, Shelf } from '../livliv/about.ts'
import type { LivLivAccount } from '../livlivAccount.ts'
import type { LivLivShelf } from '../livlivShelf.ts'
import type { Bench } from './bench.ts'
import { settledWithin } from '../breathe.ts'
import { codeOf } from '../host.ts'
import { matchLocal } from '../livliv/about.ts'
import { nameOnShelf } from '../livlivShelf.ts'
import { signedIn } from '../signIn.ts'
import { refuseCut } from './bench.ts'
import { NotDone } from './notDone.ts'

/** So many are told of. */
const MOST = 50
/** What is on this computer is told of without LivLiv, when that takes longer (ms). */
const WAITS = 1500

const SIGN_IN = 'LivLiv is not connected, or the connection has ended. Ask the user to connect their LivLiv account in Settings.'
const AWAY = 'LivLiv cannot be reached right now. Ask the user to check their connection and try again.'
const ODD = 'LivLiv returned an unexpected package for this character.'
const NOT_THEIRS = 'This LivLiv character is not available in the user’s account.'

/** Why one of the Market is not brought. */
const STATES: Record<string, string> = {
  plus_expired: 'This LivLiv Market character cannot be downloaded because LivLiv Plus has expired. Ask the user to check or reconnect their LivLiv account in Settings.',
  removed: 'This LivLiv Market character has been removed and can no longer be downloaded.',
  refunded: 'This LivLiv Market character was refunded and can no longer be downloaded.',
}

const UNKNOWN: Record<Shelf, (id: string) => string> = {
  mine: id => `There is no LivLiv character ${id} in the user’s shelf. Read get_project to see which characters are available.`,
  market: id => `There is no LivLiv Market character ${id} in the user’s account. Read get_project to see which characters are available.`,
  sample: id => `There is no curated LivLiv sample ${id}. Read get_project to see which samples are available.`,
}

/** What the shell says went wrong with a download. */
const REASONS: Record<string, readonly [string, string]> = {
  'livliv-account-ended': ['cannot_do', SIGN_IN],
  'livliv-account-key-read': ['cannot_do', 'The LivLiv sign-in could not be read from the key store. Ask the user to allow access or reconnect LivLiv in Settings.'],
  'livliv-unreachable': ['cannot_do', AWAY],
  'livliv-down': ['cannot_do', AWAY],
  'livliv-download': ['cannot_do', AWAY],
  'livliv-busy': ['cannot_do', 'LivLiv is busy right now. Try again in a moment.'],
  'livliv-large': ['cannot_do', 'This LivLiv character file is too large to import.'],
  'livliv-not-one': ['cannot_do', ODD],
  'livliv-answer': ['cannot_do', ODD],
  'livliv-rev-missing': ['not_found', NOT_THEIRS],
  'livliv-refused 404': ['not_found', NOT_THEIRS],
  'livliv-refused 403': ['cannot_do', 'This LivLiv character cannot be downloaded right now. Ask the user to check their LivLiv account in Settings.'],
}

/** How many of each are told of, of so many as there are of each: `most` in all, and as many of one as of another as far as they go. */
function shares(there: readonly number[], most: number): number[] {
  const told = there.map(() => 0)
  for (let left = most; left > 0 && told.some((each, index) => each < there[index]);) {
    for (const index of there.keys()) if (left > 0 && told[index] < there[index]) [told[index], left] = [told[index] + 1, left - 1]
  }
  return told
}

export class AgentLivLiv {
  constructor(
    private readonly bench: Bench,
    private readonly account: Pick<LivLivAccount, 'snapshot'>,
    private readonly shelf: Pick<LivLivShelf, 'snapshot' | 'open' | 'more' | 'take'>,
  ) {}

  private get inside(): boolean {
    return signedIn(this.account.snapshot().known)
  }

  /** Who is on the shelves: the samples only, while no one is signed in. */
  async list(): Promise<Record<string, unknown>> {
    const before = this.shelf.snapshot()
    const unread = (this.inside ? ['mine', 'market', 'sample'] as const : ['sample'] as const).filter(shelf => !before[shelf].loaded)
    const inTime = await settledWithin(Promise.all(unread.map(shelf => this.shelf.open(shelf))), WAITS)
    // The sign-in may have ended by that.
    const { inside } = this
    const state = this.shelf.snapshot()
    const shelves: Shelf[] = inside ? ['mine', 'market', 'sample'] : ['sample']
    const told = shares(shelves.map(shelf => state[shelf].items.length), MOST)
    const isAll = shelves.every((shelf, index) => told[index] === state[shelf].items.length && state[shelf].next === null)
    return {
      signed_in: inside,
      characters: shelves.flatMap((shelf, index) => state[shelf].items.slice(0, told[index]).map(item => {
        const { hasAny, hasUpdate } = matchLocal(this.bench.state.characters, shelf, item.id, item.rev)
        return { id: item.id, source_name: nameOnShelf(item, 'en'), shelf, here: hasAny, newer: hasUpdate }
      })),
      ...(isAll ? {} : { more: true, more_how: 'There are more characters than are listed here. Of one that is not among them, do not say that there is none: ask the user to bring it in in the studio.' }),
      ...(inTime ? {} : { loading: true, loading_how: 'The shelves are still being read. Read the project again in a few seconds before you say what is there.' }),
      ...(shelves.some(shelf => state[shelf].problem) ? { offline: true, how: 'Could not reach LivLiv just now; showing cached items if any.' } : {}),
    }
  }

  /** Brings `id` of `shelf` here. */
  async bring({ shelf, id }: { shelf: Shelf, id: string }, signal: AbortSignal | undefined): Promise<Character> {
    const refuseOut = () => { if (shelf !== 'sample' && !this.inside) throw new NotDone('cannot_do', SIGN_IN) }
    refuseOut()
    await this.shelf.open(shelf)
    refuseCut(signal)
    refuseOut()
    const read = () => this.shelf.snapshot()[shelf]
    const find = () => read().items.find(each => each.id === id)
    // It may be on a page that was not read yet; one that has no one new is the last.
    for (let had = -1; !find() && read().items.length > had && read().next !== null;) {
      had = read().items.length
      await this.shelf.more(shelf)
      refuseCut(signal)
      refuseOut()
    }
    const item = find()
    if (!item) throw read().problem ? new NotDone('cannot_do', AWAY) : new NotDone('not_found', UNKNOWN[shelf](id))
    if ('package' in item && !item.package) throw new NotDone('cannot_do', 'This LivLiv character is not ready to download yet.')
    if ('state' in item && item.state !== 'ok') throw new NotDone('cannot_do', STATES[item.state])
    try {
      // Of one of the Market the newest there is, whatever its row says.
      return await this.shelf.take(this.bench, shelf, shelf === 'market' ? { id } : item)
    } catch (error) {
      const code = codeOf(error)
      const state = STATES[code.replace('livliv-state ', '')]
      const known = REASONS[code] ?? (state ? ['cannot_do', state] : code.startsWith('livliv-refused ') ? ['cannot_do', AWAY] : null)
      throw known ? new NotDone(known[0], known[1]) : error
    }
  }
}
