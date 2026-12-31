// Signing in to a service (signIn.ts): the code that is allowed on its web page, waiting for that, and what came of it.

import type { ReactNode } from 'react'
import type { Mood } from './Anivata'
import type { SignIn } from './signIn'
import { useEffect, useRef } from 'react'
import { Button } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'
import { signedIn, useSignIn } from './signIn'

export function SignInSheet<Known extends { ended: boolean }, Ask = void>({ account, className, words, picture, holder, error, ready, onAgain, onAuthorized, onClose }: {
  account: SignIn<Known, Ask>
  className: string
  words: { title: string, /** What is to be done with the code. */ how: string }
  /** Beside or over what is to be done. */
  picture: (mood: Mood) => ReactNode
  /** Who is signed in. */
  holder: (known: Known) => ReactNode
  /** What went wrong, by its code, in words. */
  error: (code: string) => string
  /** Whether the signed-in session satisfies what was asked for. */
  ready?: (known: Known, problem: string | null) => boolean
  onAgain?: () => void
  onAuthorized?: () => void
  onClose: () => void
}) {
  const { known, code, busy, problem } = useSignIn(account)
  const waiting = code !== null
  /** The page could not be opened: that is left to the user. */
  const unopened = problem === account.code('page')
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
  const again = onAgain ?? (() => {
    void account.signIn()
  })
  const inside = !busy && code === null && signedIn(known) && (ready ? ready(known, problem) : true)
  useEffect(() => {
    if (inside && onAuthorized) onAuthorized()
  }, [inside, onAuthorized])
  const failed = !busy && code === null && !inside
  // One that was let in and at once let go has no other reason.
  const why = problem ?? (failed ? account.code('ended') : null)
  const wrong = why && <p className="note" role="alert">{error(why)}</p>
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
    <Sheet title={inside ? copy.accountDone : failed ? copy.accountFailed : words.title} onClose={close} onEnter={inside ? close : failed ? again : waiting && unopened ? () => void open() : undefined}>
      {picture(inside ? 'glad' : failed ? 'asleep' : waiting ? 'waiting' : 'calm')}
      <div ref={place} className={className}>
        {inside
          ? (
              <>
                {holder(known)}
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
                  <p className="hint">{words.how}</p>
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
                  <Button main={unopened} wide disabled={!waiting} onClick={() => void open()}>{copy.accountReopen}</Button>
                  <p className="account-wait" role="status">{waiting && <span aria-hidden><i /><i /><i /></span>}{waiting ? copy.accountWaiting : copy.accountLasts}</p>
                </>
              )}
      </div>
    </Sheet>
  )
}
