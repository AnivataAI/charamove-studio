// The user's Anivata account in the settings: signing in to it, what it has, and signing out.

import type { Account } from './account'
import { useEffect } from 'react'
import { useAccount } from './account'
import { Button, Field, Link } from './controls'
import { copy, language } from './copy'

/** What went wrong, by its code, in words. */
function accountError(said: string): string {
  return copy.accountErrors[said] ?? (said.startsWith('account-refused ') ? copy.accountRefused(said.slice(16)) : copy.failed(said))
}

export function AccountField({ account }: { account: Account }) {
  const { known, code, busy, problem } = useAccount(account)
  useEffect(() => {
    void account.look()
    return () => account.hush()
  }, [account])
  const wrong = problem && <p className="note" role="alert">{accountError(problem)}</p>
  if (code !== null) {
    const open = async () => {
      // The code is on the screen too, to be typed.
      await navigator.clipboard.writeText(code).catch(console.error)
      await account.open('connect')
    }
    return (
      <Field name={copy.account}>
        <p className="hint">{copy.accountCodeHow}</p>
        <output className="account-code" aria-label={copy.accountCode}>{code}</output>
        {wrong}
        <div className="actions">
          <Button onClick={() => account.stop()}>{copy.accountStop}</Button>
          <Button main onClick={() => void open()}>{copy.accountOpen}</Button>
        </div>
      </Field>
    )
  }
  if (known && !known.ended) {
    return (
      <Field name={copy.account}>
        <div className="agent-now"><span className="agent-there">{copy.accountIn(known.name)}</span><Button busy={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button></div>
        <div className="account-has">
          <span className="hint">{known.points !== null && copy.accountPoints(known.points.toLocaleString(language))}</span>
          <Link onClick={() => void account.open('account')}>{copy.accountManage}</Link>
        </div>
        {wrong}
        {problem && problem !== 'account-page' && <div className="actions"><Button disabled={busy} onClick={() => void account.look()}>{copy.siteAgain}</Button></div>}
      </Field>
    )
  }
  return (
    <Field name={copy.account}>
      {known?.ended && <p className="note">{copy.accountEnded(known.name)}</p>}
      <p className="hint">{copy.accountHow}</p>
      {wrong}
      <div className="actions">
        {known?.ended && <Button disabled={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button>}
        <Button main busy={busy} onClick={() => void account.signIn()}>{copy.accountSignIn}</Button>
      </div>
    </Field>
  )
}
