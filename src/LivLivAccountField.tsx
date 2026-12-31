// The user's LivLiv account in the settings.

import type { LivLivAccountKnown } from './host'
import type { LivLivAccount } from './livlivAccount'
import { useEffect } from 'react'
import { Button } from './controls'
import { copy, livlivSaid } from './copy'
import { PlayerMark } from './PlayerMark'
import { signedIn, useSignIn } from './signIn'

/** What went wrong with the LivLiv account or shelf, in words. */
export const livlivError = (code: string): string => livlivSaid(code) ?? copy.failed(code)

/** Said where one has to connect first: `how`, what for; and on the button. */
export const connectHow = (known: LivLivAccountKnown | null, how: string): string => (known?.ended ? copy.livlivAccountEnded(known.email || known.name) : how)
export const connectName = (known: LivLivAccountKnown | null): string => (known?.ended ? copy.livlivAccountReconnect : copy.livlivAccountConnect)

export function LivLivHolder({ email, name }: LivLivAccountKnown) {
  const first = name || email || copy.livlivAccount
  return (
    <div className="holder">
      <span className="initial" aria-hidden>{[...first.trim()][0]?.toUpperCase() ?? '·'}</span>
      <div>
        <b>{first}</b>
        {email && email !== first && <span className="hint">{email}</span>}
      </div>
    </div>
  )
}

export function LivLivAccountField({ account, onConnect }: { account: LivLivAccount, onConnect: () => void }) {
  const { known, busy, problem } = useSignIn(account)
  // Allowed or taken away in the browser: read anew when the window is come back to.
  useEffect(() => {
    const check = () => { void account.look() }
    check()
    window.addEventListener('focus', check)
    return () => {
      window.removeEventListener('focus', check)
      account.hush()
    }
  }, [account])
  const inside = signedIn(known)
  return (
    <div className="field">
      <section className="account-band livliv-account-band" aria-label={copy.livlivAccount}>
        <header><PlayerMark of="livliv" /></header>
        <div className="account-line">
          {inside ? <LivLivHolder {...known} /> : <p className="hint">{connectHow(known, copy.livlivAccountHow)}</p>}
          {known && <Button busy={busy && inside} disabled={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button>}
          {!inside && <Button main busy={busy} onClick={onConnect}>{connectName(known)}</Button>}
        </div>
      </section>
      {problem && <p className="note" role="alert">{livlivError(problem)}</p>}
      {problem && inside && problem !== account.code('page') && <div className="actions"><Button disabled={busy} onClick={() => void account.look(true)}>{copy.again}</Button></div>}
    </div>
  )
}
