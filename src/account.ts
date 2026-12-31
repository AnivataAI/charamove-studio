// The user's Anivata account (src-tauri/src/account.rs): signing in through its page in the browser, and the
// name and the points it has.

import type { AccountInbox, AccountKnown, AccountSelection, Copying, Figure, StudioHost } from './host'
import { useSyncExternalStore } from 'react'

export interface AccountState {
  /** Null when no one is signed in. */
  known: AccountKnown | null
  /** The code to be typed into the account's page, while that is waited for. */
  code: string | null
  /** Something is asked that the user waits for. */
  busy: boolean
  /** Why the last thing did not come about, or what is to be known of it: a code. */
  problem: string | null
}

export type AccountHost = Pick<StudioHost, 'account' | 'accountBegin' | 'accountAsk' | 'accountStop' | 'accountLook' | 'accountLeave' | 'accountPage' | 'accountHandoff' | 'accountReceive'>

/** The key store did not give what is kept in it. */
const KEY_READ = 'account-key-read'

const codeOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export class Account {
  private now: AccountState = { known: null, code: null, busy: false, problem: null }
  private readonly told = new Set<() => void>()
  /** Counts what was begun, so that what an earlier one comes to is let go. */
  private turn = 0
  /** Only closing the code window can race a completed sign-in. Signing out must always win. */
  private stoppedTurn = -1
  /** From asking for a code until it was allowed, refused or given up. */
  private signing = false
  /** The code that is being asked for; the next one is asked for after it, for the service keeps the last it gave. */
  private beginning: Promise<unknown> | null = null
  private restoring: Promise<void> | null = null
  private looking = false
  /** The key store did not give the sign-in: it is asked again when the user says so, not by itself, for it may put a question of its own to them each time. */
  private refused = false
  private offered: AccountSelection | null = null

  constructor(private readonly host: AccountHost, private readonly rest = (seconds: number) => new Promise<void>(rested => setTimeout(rested, seconds * 1000))) {
    this.restoring = host.account().then(known => {
      if (this.turn === 0) this.put({ known })
    }, () => {
      if (this.turn === 0) this.put({ problem: KEY_READ })
    }).finally(() => { this.restoring = null })
  }

  readonly snapshot = (): AccountState => this.now
  readonly subscribe = (told: () => void): () => void => {
    this.told.add(told)
    return () => this.told.delete(told)
  }

  private put(next: Partial<AccountState>): void {
    this.now = { ...this.now, ...next }
    for (const told of [...this.told]) told()
  }

  /** Wake an approved sign-in on startup or shortly before expiry. All credentials and rotation stay in the shell. */
  async renew(): Promise<void> {
    if (this.restoring) await this.restoring
    const at = this.now.known?.renew_at
    if (!this.refused && at != null && at * 1000 <= Date.now()) await this.look()
  }

  /** The workspace can stay open for hours without settings. Leave a hidden or idle window asleep. */
  watch(): () => void {
    const check = () => {
      if (!document.hidden && document.hasFocus()) void this.renew()
    }
    void this.renew()
    const interval = window.setInterval(check, 60_000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }

  /** Gets a code and waits until it was allowed, refused or ran out. */
  async signIn(access?: import('./generation/types').JobAccess): Promise<void> {
    if (this.now.busy || this.now.code !== null) return
    this.dismissHandoff()
    const turn = ++this.turn
    this.signing = true
    this.put({ busy: true, problem: null })
    try {
      await this.beginning?.catch(() => {})
      if (turn !== this.turn) return
      const begun = this.host.accountBegin(access)
      this.beginning = begun
      const { code, wait } = await begun
      // Given up before there was one.
      if (turn !== this.turn) return void this.host.accountStop().catch(console.error)
      this.put({ busy: false, code })
      // Only a new, explicit sign-in opens the browser. Keep polling even if it cannot open.
      void this.open('connect')
      for (let next = wait; ;) {
        await this.rest(next)
        if (turn !== this.turn) return
        const asked = await this.host.accountAsk()
        if (asked.state === 'in') {
          // Given up too late: it is signed in all the same.
          if (turn !== this.turn) {
            if (this.stoppedTurn === turn && this.turn === turn + 1) this.put({ known: asked.known })
            return
          }
          this.signing = false
          this.refused = false
          this.put({ code: null, known: asked.known, problem: null })
          // Why the name could not be read yet is said.
          return asked.known.name === '' ? await this.look() : undefined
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
    this.turn++
    this.put({ code: null, busy: false, problem: null })
    const turn = this.turn
    // One before it may have been allowed as it was given up: who is signed in then is shown.
    this.host.accountStop().then(() => this.host.account()).then(known => {
      if (turn === this.turn && known && !known.ended && (!this.now.known || this.now.known.ended)) this.put({ known })
    }).catch(console.error)
  }

  /** Reads the name and the points anew, when someone is signed in; `asked`: the user wants it. */
  async look(asked = false): Promise<void> {
    // Settings can open before the shell has restored the local account.
    if (this.restoring) await this.restoring
    if (this.looking || this.now.busy || this.now.code !== null || !this.now.known || this.now.known.ended) return
    if (this.refused && !asked) return this.put({ problem: KEY_READ })
    this.looking = true
    const turn = ++this.turn
    try {
      const known = await this.host.accountLook()
      this.refused = false
      if (turn === this.turn) this.put({ known, problem: null })
    } catch (error) {
      this.refused = codeOf(error) === KEY_READ
      if (turn === this.turn) this.put({ problem: codeOf(error) })
    } finally {
      this.looking = false
    }
  }

  async leave(): Promise<void> {
    if (this.now.busy) return
    this.dismissHandoff()
    const turn = ++this.turn
    this.signing = false
    this.put({ busy: true, code: null, problem: null })
    try {
      const told = await this.host.accountLeave()
      this.refused = false
      if (turn === this.turn) this.put({ busy: false, known: null, problem: told ? null : 'account-untold' })
    } catch (error) {
      if (turn === this.turn) this.put({ busy: false, problem: codeOf(error) })
    }
  }

  /** A handoff is checked and then taken by two separate clicks. Never ask for it on restore or focus. */
  private async transfer<T>(work: () => Promise<T>): Promise<T | undefined> {
    const { known, busy, code } = this.now
    if (!known || known.ended || busy || code !== null) return
    const turn = ++this.turn
    this.put({ busy: true, problem: null })
    try {
      const value = await work()
      this.refused = false
      if (turn === this.turn) return value
    } catch (error) {
      const why = codeOf(error)
      this.refused = why === KEY_READ
      if (turn !== this.turn) return
      if (why === 'account-ended') this.put({ known: { ...known, ended: true, avatar_png: null, points: null } })
      else this.put({ problem: why === 'stopped' ? 'account-transfer-stopped' : why })
    } finally {
      if (turn === this.turn) this.put({ busy: false })
    }
  }

  async handoff(): Promise<AccountInbox | undefined> {
    const inbox = await this.transfer(() => this.host.accountHandoff())
    if (inbox) this.offered = inbox.pending
    return inbox
  }

  dismissHandoff(): void {
    this.offered = null
  }

  async receive(selection: AccountSelection, how: Copying): Promise<Figure | undefined> {
    if (this.offered !== selection) return
    this.dismissHandoff()
    if (selection.expires_at <= Date.now()) {
      this.put({ problem: 'account-transfer-gone' })
      return
    }
    return this.transfer(() => this.host.accountReceive(selection, how))
  }

  /** What was wrong has been read. */
  hush(): void {
    if (this.now.problem !== null) this.put({ problem: null })
  }

  async open(page: 'connect' | 'account'): Promise<void> {
    const turn = this.turn
    const current = () => this.turn === turn && (page !== 'connect' || this.signing)
    try {
      await this.host.accountPage(page)
      if (current() && this.now.problem === 'account-page') this.put({ problem: null })
    } catch (error) {
      if (current()) this.put({ problem: codeOf(error) })
    }
  }
}

export const useAccount = (account: Account): AccountState => useSyncExternalStore(account.subscribe, account.snapshot)
