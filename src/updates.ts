// The studio's own newer versions: whether there is one, having it downloaded, and opening it.
// It is looked for by itself when the window opens and once a day while it stays open; nothing is
// downloaded or replaced before the user asks for it.

import type { StudioHost } from './host'
import { useEffect, useSyncExternalStore } from 'react'

/** What a look came to; `unset`: this build is told of none. */
export type Looked = { state: 'unset' | 'newest' } | { state: 'there', version: string, notes: string }

export interface UpdateState {
  /** `idle`: not known yet. */
  state: 'idle' | 'unset' | 'looking' | 'newest' | 'there' | 'taking' | 'taken' | 'opening'
  version: string
  notes: string
  /** How much of it is here, 0–1. */
  share: number
  /** Why the last thing the user asked for did not come about: a code. */
  problem: string | null
}

const DAY = 24 * 60 * 60 * 1000
/** Longer than it takes until the last change to a film is written (ms). */
const WRITTEN = 500

/** What is being done that opening the studio again would cut off, by who does it. */
const working = new Set<unknown>()
const workers = new Set<() => void>()

/** Tells whether `who` is doing what must not be cut off. */
export function atWork(who: unknown, on: boolean): void {
  if (working.has(who) === on) return
  if (on) working.add(who)
  else working.delete(who)
  for (const told of [...workers]) told()
}

/** Does `work`, which must not be cut off. */
export async function uncut<T>(work: () => Promise<T>): Promise<T> {
  const who = Symbol('work')
  atWork(who, true)
  try { return await work() } finally { atWork(who, false) }
}

export const isAtWork = (): boolean => working.size > 0

export function useAtWork(): boolean {
  return useSyncExternalStore(told => { workers.add(told); return () => workers.delete(told) }, isAtWork)
}

const codeOf = (error: unknown): string => {
  const said = error instanceof Error ? error.message : String(error)
  return said.startsWith('update-') ? said : 'update-failed'
}

export class Updates {
  private now: UpdateState = { state: 'idle', version: '', notes: '', share: 0, problem: null }
  private readonly told = new Set<() => void>()
  /** It is in place, and only to be opened. */
  private placed = false

  constructor(private readonly host: Pick<StudioHost, 'updateLook' | 'updateTake' | 'updatePlace' | 'updateOpen'>, private readonly wait = WRITTEN) {}

  readonly snapshot = (): UpdateState => this.now
  readonly subscribe = (told: () => void): () => void => {
    this.told.add(told)
    return () => this.told.delete(told)
  }

  private put(next: Partial<UpdateState>): void {
    this.now = { ...this.now, ...next }
    for (const told of [...this.told]) told()
  }

  /** `quietly`: not asked for by the user, who is not told that it could not be done. */
  async look(quietly = false): Promise<void> {
    const { state } = this.now
    if (state === 'looking' || state === 'taking' || state === 'taken' || state === 'opening' || (quietly && state === 'unset')) return
    // One known of stays offered meanwhile.
    if (state !== 'there') this.put({ state: 'looking' })
    this.put({ problem: null })
    try {
      const looked = await this.host.updateLook()
      // It may have been asked for since.
      if (this.now.state !== 'looking' && this.now.state !== 'there') return
      this.put(looked.state === 'there' ? looked : { state: looked.state, version: '', notes: '' })
    } catch (error) {
      if (this.now.state !== 'looking' && this.now.state !== 'there') return
      this.put({ state: state === 'there' ? 'there' : 'idle', problem: quietly ? null : codeOf(error) })
    }
  }

  async take(): Promise<void> {
    if (this.now.state !== 'there') return
    this.put({ state: 'taking', share: 0, problem: null })
    try {
      const version = await this.host.updateTake(share => { if (this.now.state === 'taking') this.put({ share }) })
      this.put({ state: 'taken', version })
    } catch (error) {
      this.put({ state: 'there', problem: codeOf(error) })
    }
  }

  private written(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, this.wait))
  }

  /** Puts it in place and opens it: this window ends. */
  async open(): Promise<void> {
    if (this.now.state !== 'taken' || isAtWork()) return
    this.put({ state: 'opening', problem: null })
    try {
      if (!this.placed) {
        await this.written()
        if (isAtWork()) return this.put({ state: 'taken' })
        await this.host.updatePlace()
        this.placed = true
      }
      // The system may have asked for a password meanwhile, and something been begun.
      await this.written()
      if (isAtWork()) return this.put({ state: 'taken' })
      await this.host.updateOpen()
    } catch (error) {
      this.put({ state: 'taken', problem: codeOf(error) })
    }
  }
}

/** Has them looked for by themselves for as long as the window is there. */
export function useLookingForUpdates(updates: Updates): void {
  useEffect(() => {
    void updates.look(true)
    const daily = setInterval(() => void updates.look(true), DAY)
    return () => clearInterval(daily)
  }, [updates])
}

export const useUpdates = (updates: Updates): UpdateState => useSyncExternalStore(updates.subscribe, updates.snapshot)
