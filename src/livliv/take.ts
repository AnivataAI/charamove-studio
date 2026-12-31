// A LivLiv character made into a figure on this computer: for the user (../ConvertSheet.tsx) or an AI
// (../animate/agentLibrary.ts).

import type { Figure, StudioHost } from '../host.ts'
import type { About } from './about.ts'
import type { Lost, MadeFrom } from './made.ts'
import type { LivLivFile } from './read.ts'
import { mayGoOn, termsOf } from './made.ts'

/** A file on this computer, or a character that is kept here for films already. */
export type Whence = { path: string } | { hash: string }

export interface Read { hash: string, file: LivLivFile }

export interface Taken { figure: Figure, about: About, lost: Lost, /** Its terms in full, where `about` has only the beginning. */ terms: string | null, /** Such a figure was here already: nothing new was made. */ again: boolean }

let last: Promise<unknown> = Promise.resolve()

/** `work` once whatever else takes a character in is done: of two with the same file, one would take it from under the other. */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work, work)
  last = mine
  return mine
}

/** Reads the character, leaving nothing of it here that was not here before. */
export const readFrom = (host: StudioHost, whence: Whence): Promise<Read> => inTurn(async () => {
  const hash = 'hash' in whence ? whence.hash : await host.importCharacter(whence.path)
  try {
    const [{ readLivLiv }, bytes] = await Promise.all([import('./read.ts'), host.characterBytes(hash)])
    return { hash, file: await readLivLiv(new Blob([bytes])) }
  } finally {
    // One that films can have stays: it was told what it is. What was told of one may be damaged.
    if ('path' in whence && !(await host.characters().catch(() => null) ?? [{ hash }]).some(kept => (kept as { hash?: string } | null)?.hash === hash)) await host.removeCharacter(hash).catch(() => {})
  }
})

/** Whether the character with this file was ever had on LivLiv's Market, as far as is known on this computer. */
export const isHadOnMarket = async (host: Pick<StudioHost, 'hadOnMarket'>, hash: string): Promise<boolean> => (await host.hadOnMarket()).includes(hash)

/** The hash of the LivLiv character the figure with this `manifest` was made of; null for any other figure. */
export const madeOfHash = ({ sourceMasterAssetId }: Record<string, unknown>): string | null => /^livliv:([0-9a-f]{64})/.exec(String(sourceMasterAssetId))?.[1] ?? null

/**
 * Whether a piece of the figure `from` may go on the figure `onto`, both as their manifests are (./made.ts: mayGoOn). One
 * made before its character was had on the Market does not say so itself.
 */
export async function mayTake(host: Pick<StudioHost, 'hadOnMarket'>, from: Record<string, unknown>, onto: Record<string, unknown>): Promise<boolean> {
  if (!mayGoOn(from.anime25dPlayback as object, onto.anime25dPlayback as object)) return false
  const [one, other] = [madeOfHash(from), madeOfHash(onto)]
  if (one === null || one === other) return true
  const had = await host.hadOnMarket()
  return had.includes(one) === (other !== null && had.includes(other))
}

/** `signal` ends it, as long as the figure is not being put in the library yet. */
export async function takeAsFigure(host: StudioHost, { hash, file }: Read, signal?: AbortSignal, chosenToggles?: Readonly<Record<string, boolean>>): Promise<Taken> {
  const { figureOf } = await import('./figure.ts')
  const { manifest, atlas, about, lost } = await figureOf(file, hash, signal, chosenToggles)
  const { madeFrom } = manifest.anime25dPlayback as { madeFrom?: MadeFrom }
  if (madeFrom && await isHadOnMarket(host, hash)) madeFrom.lost.market = true
  const before = new Set((await host.figures()).map(({ key }) => key))
  signal?.throwIfAborted()
  const figure = await host.importMade(about.name, manifest, atlas)
  return { figure, about, lost, terms: termsOf(file.model.meta?.license?.text, about), again: before.has(figure.key) }
}
