// The user's Anivata account in the settings: the way to sign in to it, who is signed in, and signing out.

import type { Account } from './account'
import type { AccountSelection, Figure } from './host'
import { useEffect, useRef, useState } from 'react'
import { AnivataMark, Holder, Residents } from './Anivata'
import { useAccount } from './account'
import { Button, Link } from './controls'
import { copy, language } from './copy'
import { uncut } from './updates'

/** What went wrong, by its code, in words. */
export function accountError(said: string): string {
  if (said === 'package-newer') return copy.newerStudio('', '')
  return copy.accountErrors[said] ?? copy.charaErrors[said] ?? (said.startsWith('account-refused ') ? copy.accountRefused(said.slice(16)) : copy.failed(said))
}

interface Receiving {
  account: Account
  disabled: boolean
  onHeld: (held: boolean) => void
  onReceived: (figure: Figure) => void
}

/** No lookup on mount or focus. Leaving the settings discards a preview without taking the package. */
function Receive({ account, disabled, onHeld, onReceived }: Receiving) {
  const [selection, select] = useState<AccountSelection | null>(null)
  const [hint, setHint] = useState<string>()
  const [notice, say] = useState<'expired' | 'empty' | null>(null)
  const [doing, setDoing] = useState(false)
  /** How much of it is here, while it comes. */
  const [share, setShare] = useState<number | null>(null)
  const coming = useRef<AbortController | null>(null)
  const [stopping, setStopping] = useState(false)
  const dismiss = () => {
    account.dismissHandoff()
    select(null)
  }
  useEffect(() => () => {
    account.dismissHandoff()
    coming.current?.abort()
  }, [account])
  useEffect(() => {
    if (!selection || doing) return
    const timer = setTimeout(() => {
      account.dismissHandoff()
      select(null)
      say('expired')
    }, Math.max(0, selection.expires_at - Date.now()))
    return () => clearTimeout(timer)
  }, [account, selection, doing])
  const take = async () => {
    if (disabled || doing) return
    setDoing(true)
    onHeld(true)
    say(null)
    try {
      if (selection) {
        const { signal } = coming.current = new AbortController()
        setShare(0)
        const figure = await uncut(() => account.receive(selection, { signal, onShare: setShare }))
        select(null)
        if (figure) onReceived(figure)
      } else {
        const next = await account.handoff()
        setHint(next?.session_hint)
        if (next?.pending === null) say('empty')
        if (next?.pending) select(next.pending)
      }
    } finally {
      onHeld(false)
      setDoing(false)
      setShare(null)
      setStopping(false)
    }
  }
  const cancel = () => {
    if (share === null) return dismiss()
    setStopping(true)
    coming.current?.abort()
  }
  return (
    <div className="account-receive">
      {hint && <strong>{copy.accountSessionHint(hint)}</strong>}
      {notice && <p className="hint" role="status">{notice === 'empty' ? copy.accountEmpty : copy.accountErrors['account-transfer-gone']}</p>}
      {share !== null && (
        <>
          <p className="hint" role="status">{copy.updateTaking(Math.floor(share * 100))}</p>
          <div className="progress share"><i style={{ width: `${share * 100}%` }} /></div>
        </>
      )}
      {selection && share === null && <p className="hint" role="status">{copy.accountTransfer(selection.job_id.slice(0, 9), new Date(selection.expires_at).toLocaleTimeString(language))}</p>}
      <div className="actions">
        {selection && <Button disabled={stopping} onClick={cancel}>{copy.cancel}</Button>}
        <Button main={!!selection} busy={doing} disabled={disabled} onClick={() => void take()}>{selection ? copy.accountReceive : copy.accountHandoff}</Button>
      </div>
    </div>
  )
}

export function AccountField({ account, onSignIn, disabled, onHeld, onReceived, onNewer }: Receiving & { onSignIn: () => void, /** What was sent needs a newer version of the app. */ onNewer: () => void }) {
  const { known, busy, problem } = useAccount(account)
  const newer = useRef(onNewer)
  newer.current = onNewer
  useEffect(() => { if (problem === 'package-newer') newer.current() }, [problem])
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
                <Button busy={busy && !disabled} disabled={disabled} onClick={() => void account.leave()}>{copy.accountLeave}</Button>
              </div>
            )
          : (
              <div className="account-line">
                <p className="hint">{known?.mode === 'uncertain' ? copy.accountUncertain : known?.ended ? copy.accountEnded(known.name) : copy.accountHow}</p>
                {known?.ended && <Button disabled={busy} onClick={() => void account.leave()}>{copy.accountLeave}</Button>}
                <Button main busy={busy} onClick={onSignIn}>{copy.accountSignIn}</Button>
              </div>
            )}
        {inside && known.mode && (
          <p className="hint account-duration">
            {known.mode === 'saved' ? copy.accountSaved : known.mode === 'memory' ? copy.accountMemory : known.mode === 'uncertain' ? copy.accountUncertain : copy.accountShort}
          </p>
        )}
        {inside && <Receive account={account} disabled={disabled || busy} onHeld={onHeld} onReceived={onReceived} />}
      </section>
      {problem && <p className="note" role="alert">{accountError(problem)}</p>}
      {problem && inside && problem !== 'account-page' && problem.startsWith('account-') && !problem.startsWith('account-transfer-') && <div className="actions"><Button disabled={busy} onClick={() => void account.look(true)}>{copy.siteAgain}</Button></div>}
    </div>
  )
}
