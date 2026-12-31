// Signing in to Anivata: the code that is allowed on its web page, waiting for that, and what came of it.

import type { Account } from './account'
import type { Mood } from './Anivata'
import { useEffect, useRef } from 'react'
import { accountError } from './AccountField'
import { AnivataMark, Holder, Residents } from './Anivata'
import { useAccount } from './account'
import { Button } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'

export function AccountSheet({ account, access, onClose, onAuthorized }: { account: Account, onAuthorized?: () => void, access?: import('./generation/types').JobAccess, onClose: () => void }) {
  const { known, code, busy, problem } = useAccount(account)
  const waiting = code !== null
  const close = () => {
    account.stop()
    account.hush()
    // Why the name could not be read is said again in the settings, if it still cannot.
    void account.look()
    onClose()
  }
  const open = async () => {
    // The code is on the screen too, to be typed.
    if (code !== null) await navigator.clipboard.writeText(code).catch(console.error)
    await account.open('connect')
  }
  const again = () => {
    void account.signIn(access)
  }
  const inside = !busy && code === null && known !== null && !known.ended && (!access || !problem && known.job_access===access)
  useEffect(() => {
    if (inside && onAuthorized) onAuthorized()
  }, [inside, onAuthorized])
  const failed = !busy && code === null && !inside
  const mood: Mood = inside ? 'glad' : failed ? 'asleep' : waiting ? 'waiting' : 'calm'
  // One that was let in and at once let go has no other reason.
  const why = problem ?? (failed ? 'account-ended' : null)
  const wrong = why && <p className="note" role="alert">{accountError(why)}</p>
  const step = inside ? 'inside' : failed ? 'failed' : 'code'
  const at = useRef(step)
  const place = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (at.current === step) return
    at.current = step
    // The button that was held is gone with its step: the window has the keys again, and is read out by its new title.
    place.current?.closest('dialog')?.focus()
  }, [step])
  return (
    <Sheet title={inside ? copy.accountDone : failed ? copy.accountFailed : copy.accountEnter} onClose={close} onEnter={inside ? close : failed ? again : code !== null && problem === 'account-page' ? () => void open() : undefined}>
      <div className="account-art">
        <AnivataMark width={152} />
        <Residents key={mood === 'glad' ? 'glad' : 'here'} mood={mood} />
      </div>
      <div ref={place} className="account-step">
        {inside
          ? (
              <>
                <Holder name={known.name} avatar={known.avatar_png} points={known.points} unnamed={copy.account} unit={copy.accountPoints} />
                {wrong}
                <Button main wide onClick={close}>{copy.accountFinish}</Button>
              </>
            )
          : failed
            ? (
                <>
                  {wrong}
                  <Button main wide onClick={again}>{copy.accountAgain}</Button>
                </>
              )
            : (
                <>
                  <p className="hint">{copy.accountCodeHow}</p>
                  <output
                    className={code === null ? 'account-code none' : 'account-code'}
                    aria-label={copy.accountCode}
                    aria-busy={code === null}
                    onCopy={event => {
                      // Its letters stand apart, and would be copied each on a line.
                      if (code === null) return
                      event.preventDefault()
                      event.clipboardData.setData('text/plain', code)
                    }}
                  >
                    {[...code ?? '    -    '].map((letter, at) => letter === '-' ? <i key={at}>-</i> : <span key={at}>{letter.trim()}</span>)}
                  </output>
                  {wrong}
                  <Button main={problem === 'account-page'} wide disabled={!waiting} onClick={() => void open()}>{copy.accountReopen}</Button>
                  <p className="account-wait" role="status">{waiting && <span aria-hidden><i /><i /><i /></span>}{waiting ? copy.accountWaiting : copy.accountLasts}</p>
                </>
              )}
      </div>
    </Sheet>
  )
}
