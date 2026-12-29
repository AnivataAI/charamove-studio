// The user's Anivata account in the settings: the way to sign in to it, who is signed in, and signing out.

import type { Account } from './account'
import { useEffect } from 'react'
import { AnivataMark, Holder, Residents } from './Anivata'
import { useAccount } from './account'
import { Button, Link } from './controls'
import { copy } from './copy'

/** What went wrong, by its code, in words. */
export function accountError(said: string): string {
  return copy.accountErrors[said] ?? (said.startsWith('account-refused ') ? copy.accountRefused(said.slice(16)) : copy.failed(said))
}

export function AccountField({ account, onSignIn }: { account: Account, onSignIn: () => void }) {
  const { known, busy, problem } = useAccount(account)
  useEffect(() => {
    const check = () => { void account.look() }
    check()
    window.addEventListener('focus', check)
    return () => {
      window.removeEventListener('focus', check)
      account.hush()
    }
  }, [account])
  const inside = known !== null && !known.ended
  return (
    <div className="field">
      <section className="account-band" aria-label={copy.account}>
        <header>
          <AnivataMark width={112} />
          <Residents peeking mood={known?.ended ? 'asleep' : 'calm'} />
        </header>
        {inside
          ? (
              <div className="account-line">
                <Holder name={known.name} avatar={known.avatar_png} points={known.points} unnamed={copy.account} unit={copy.accountPoints} />
                <Link onClick={() => void account.open('account')}>{copy.accountManage}</Link>
                <Button busy={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button>
              </div>
            )
          : (
              <div className="account-line">
                <p className="hint">{known?.ended ? copy.accountEnded(known.name) : copy.accountHow}</p>
                {known?.ended && <Button disabled={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button>}
                <Button main busy={busy} onClick={onSignIn}>{copy.accountSignIn}</Button>
              </div>
            )}
      </section>
      {problem && <p className="note" role="alert">{accountError(problem)}</p>}
      {problem && inside && problem !== 'account-page' && <div className="actions"><Button disabled={busy} onClick={() => void account.look()}>{copy.siteAgain}</Button></div>}
    </div>
  )
}
