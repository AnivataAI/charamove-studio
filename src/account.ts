// The user's Anivata account (src-tauri/src/account.rs): signing in through its page in the browser (signIn.ts), the
// name and the points it has, and figures sent from there.

import type { JobAccess } from './generation/types'
import type { AccountInbox, AccountKnown, AccountSelection, Copying, Figure, StudioHost } from './host'
import { codeOf } from './host.ts'
import { SignIn, useSignIn } from './signIn.ts'

export type AccountHost = Pick<StudioHost, 'account' | 'accountBegin' | 'accountAsk' | 'accountStop' | 'accountLook' | 'accountLeave' | 'accountPage' | 'accountHandoff' | 'accountReceive'>

export class Account extends SignIn<AccountKnown, JobAccess> {
  private offered: AccountSelection | null = null

  constructor(private readonly host: AccountHost, rest?: (seconds: number) => Promise<void>) {
    super({
      name: 'account',
      known: () => host.account(),
      begin: access => host.accountBegin(access),
      ask: () => host.accountAsk(),
      stop: () => host.accountStop(),
      look: () => host.accountLook(),
      leave: () => host.accountLeave(),
      open: page => host.accountPage(page),
      isUnread: ({ name }) => name === '',
    }, rest)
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

  override signIn(access?: JobAccess): Promise<void> {
    if (!this.now.busy && this.now.code === null) this.dismissHandoff()
    return super.signIn(access)
  }

  override leave(): Promise<void> {
    if (!this.now.busy) this.dismissHandoff()
    return super.leave()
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
      this.refused = why === this.code('key-read')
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
}

export const useAccount = (account: Account) => useSignIn(account)
