// Signing in to a service through its page in the browser, and who is signed in: the Anivata account (account.ts) and
// LivLiv's (livlivAccount.ts). The shell keeps the key; the page never has it.

import { useSyncExternalStore } from 'react'
import { codeOf } from './host.ts'

export interface SignInState<Known> {
  /** Null when no one is signed in. */
  known: Known | null
  /** The code to be allowed on the service's page, while that is waited for. */
  code: string | null
  /** Something is asked that the user waits for. */
  busy: boolean
  /** Why the last thing did not come about, or what is to be known of it: a code. */
  problem: string | null
}

/** What a service is asked through the shell. */
export interface Service<Known, Ask = void> {
  /** What its codes begin with. */
  name: string
  /** Who is signed in, as last read. */
  known: () => Promise<Known | null>
  begin: (ask?: Ask) => Promise<{ code: string, wait: number }>
  ask: () => Promise<{ state: 'waiting', wait: number } | { state: 'in', known: Known }>
  stop: () => Promise<void>
  look: () => Promise<Known | null>
  leave: () => Promise<boolean>
  open: (page: 'connect' | 'account') => Promise<void>
  /** Whether it could not be read yet who that is. */
  isUnread: (known: Known) => boolean
}

/** Whether someone is signed in, and can be asked for. */
export const signedIn = <Known extends { ended: boolean }>(known: Known | null): known is Known & { ended: false } => known !== null && !known.ended

export class SignIn<Known extends { ended: boolean }, Ask = void> {
  protected now: SignInState<Known> = { known: null, code: null, busy: false, problem: null }
  private readonly told = new Set<() => void>()
  /** Counts who was signed in and out: what was asked for before belongs to another. */
  session = 0
  /** Counts what was begun, so that what an earlier one comes to is let go. */
  protected turn = 0
  /** Only closing the code window can race a completed sign-in. Signing out must always win. */
  private stoppedTurn = -1
  /** From asking for a code until it was allowed, refused or given up. */
  private signing = false
  /** The code that is being asked for; the next one is asked for after it, for the service keeps the last it gave. */
  private beginning: Promise<unknown> | null = null
  protected restoring: Promise<void> | null = null
  private looking = false
  /** The key store did not give the sign-in: it is asked again when the user says so, not by itself, for it may put a question of its own to them each time. */
  protected refused = false

  constructor(private readonly service: Service<Known, Ask>, private readonly rest = (seconds: number) => new Promise<void>(rested => setTimeout(rested, seconds * 1000))) {
    this.restoring = service.known().then(known => {
      if (this.turn === 0) this.put({ known })
    }, () => {
      if (this.turn === 0) this.put({ problem: this.code('key-read') })
    }).finally(() => { this.restoring = null })
  }

  readonly snapshot = (): SignInState<Known> => this.now
  readonly subscribe = (told: () => void): () => void => {
    this.told.add(told)
    return () => this.told.delete(told)
  }

  protected put(next: Partial<SignInState<Known>>): void {
    this.now = { ...this.now, ...next }
    for (const told of [...this.told]) told()
  }

  /** Someone is signed in from here on. */
  private enter(known: Known): void {
    this.session += 1
    this.put({ known })
  }

  /** Gets a code and waits until it was allowed, refused or ran out. */
  async signIn(ask?: Ask): Promise<void> {
    if (this.now.busy || this.now.code !== null) return
    const turn = ++this.turn
    this.signing = true
    this.put({ busy: true, problem: null })
    try {
      await this.beginning?.catch(() => {})
      if (turn !== this.turn) return
      const begun = this.service.begin(ask)
      this.beginning = begun
      const { code, wait } = await begun
      // Given up before there was one.
      if (turn !== this.turn) return void this.service.stop().catch(console.error)
      this.put({ busy: false, code })
      // Only a new, explicit sign-in opens the browser. Keep polling even if it cannot open.
      void this.open('connect')
      for (let next = wait; ;) {
        await this.rest(next)
        if (turn !== this.turn) return
        const asked = await this.service.ask()
        if (asked.state === 'in') {
          // Given up too late: it is signed in all the same.
          if (turn !== this.turn) {
            if (this.stoppedTurn === turn && this.turn === turn + 1) this.enter(asked.known)
            return
          }
          this.signing = false
          this.refused = false
          this.put({ code: null, problem: null })
          this.enter(asked.known)
          // Why the name could not be read yet is said.
          return this.service.isUnread(asked.known) ? await this.look() : undefined
        }
        if (turn !== this.turn) return
        next = asked.wait
      }
    } catch (error) {
      if (turn !== this.turn) return
      this.signing = false
      this.put({ busy: false, code: null, problem: codeOf(error) })
    }
  }

  /** Gives up signing in, the code there or still asked for. */
  stop(): void {
    if (!this.signing) return
    this.signing = false
    this.stoppedTurn = this.turn
    const turn = ++this.turn
    this.put({ code: null, busy: false, problem: null })
    // One before it may have been allowed as it was given up: who is signed in then is shown.
    this.service.stop().then(() => this.service.known()).then(known => {
      if (turn === this.turn && signedIn(known) && !signedIn(this.now.known)) this.enter(known)
    }).catch(console.error)
  }

  /** Reads anew who it is, when someone is signed in; `asked`: the user wants it. */
  async look(asked = false): Promise<void> {
    // Settings can open before the shell has restored the local account.
    if (this.restoring) await this.restoring
    if (this.looking || this.now.busy || this.now.code !== null || !signedIn(this.now.known)) return
    if (this.refused && !asked) return this.put({ problem: this.code('key-read') })
    this.looking = true
    const turn = ++this.turn
    try {
      const known = await this.service.look()
      this.refused = false
      if (turn !== this.turn) return
      if (!signedIn(known)) this.session += 1
      this.put({ known, problem: null })
    } catch (error) {
      this.refused = codeOf(error) === this.code('key-read')
      if (turn === this.turn) this.put({ problem: codeOf(error) })
    } finally {
      this.looking = false
    }
  }

  /** What was asked for elsewhere was refused: the sign-in is not good any more. */
  markEnded(): void {
    // One who is signing out is out in a moment, which is said then; or is not, and then this is.
    if (this.leaving) this.leaving.ended = true
    if (!signedIn(this.now.known) || this.now.busy) return
    this.turn++
    this.session += 1
    this.put({ known: { ...this.now.known, ended: true } })
  }

  /** Someone is signing out; `ended`: their sign-in was found to be not good any more meanwhile. */
  private leaving: { ended: boolean } | null = null

  async leave(): Promise<void> {
    if (this.now.busy) return
    const turn = ++this.turn
    const leaving = this.leaving = { ended: false }
    this.signing = false
    this.put({ busy: true, code: null, problem: null })
    try {
      const told = await this.service.leave()
      this.refused = false
      if (turn !== this.turn) return
      this.session += 1
      this.put({ busy: false, known: null, problem: told ? null : this.code('untold') })
    } catch (error) {
      if (turn !== this.turn) return
      this.put({ busy: false, problem: codeOf(error) })
      if (leaving.ended) this.markEnded()
    } finally {
      this.leaving = null
    }
  }

  /** What was wrong has been read. */
  hush(): void {
    if (this.now.problem !== null) this.put({ problem: null })
  }

  async open(page: 'connect' | 'account'): Promise<void> {
    const turn = this.turn
    const current = () => this.turn === turn && (page !== 'connect' || this.signing)
    try {
      await this.service.open(page)
      if (current() && this.now.problem === this.code('page')) this.put({ problem: null })
    } catch (error) {
      if (current()) this.put({ problem: codeOf(error) })
    }
  }

  /** Its code for what is to be known: the sign-in has ended, the page could not be opened, the service could not be told, the key store did not give what is kept in it. */
  code(what: 'ended' | 'page' | 'untold' | 'key-read'): string {
    return `${this.service.name}-${what}`
  }
}

export const useSignIn = <Known extends { ended: boolean }, Ask = void>(account: SignIn<Known, Ask>): SignInState<Known> => useSyncExternalStore(account.subscribe, account.snapshot)
