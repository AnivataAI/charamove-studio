// Connecting to the site, by the code it gives; and, once connected, leaving it.

import { useState } from 'react'
import { Button, Field } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'
import { exposed, placeOf } from './site'

export function SiteSheet({ address, problem, onConnect, onDisconnect, onClose }: {
  /** The site connected to; null when none is. */
  address: string | null
  /** Why the site connected to cannot be read. */
  problem: string | null
  /** Connects by a code; what went wrong, or null. */
  onConnect: (code: string) => Promise<string | null>
  onDisconnect: () => Promise<void>
  onClose: () => void
}) {
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const during = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }
  const connect = () => {
    if (busy || !code.trim()) return
    void during(async () => {
      const wrong = await onConnect(code)
      if (wrong === null) onClose()
      else setWrong(wrong)
    })
  }
  // A connection that ended is made again by another code.
  if (address !== null && problem === null) {
    return (
      <Sheet title={copy.site} held={busy} onClose={onClose}>
        <p>{copy.siteConnected(placeOf(address))}</p>
        {exposed(address) && <p className="note">{copy.siteExposed}</p>}
        <p className="hint">{copy.siteLeaveHow}</p>
        <div className="actions">
          <Button busy={busy} onClick={() => void during(async () => { await onDisconnect(); onClose() })}>{copy.siteLeave}</Button>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={copy.siteConnect} held={busy} onClose={onClose}>
      {problem && <p className="note">{problem}</p>}
      <p className="hint">{copy.siteHow}</p>
      <Field name={copy.siteCode}>
        <input
          className="input"
          aria-label={copy.siteCode}
          value={code}
          placeholder="https://…#mfs_…"
          spellCheck={false}
          autoComplete="off"
          data-first
          onChange={event => { setCode(event.target.value); setWrong(null) }}
          onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) connect() }}
        />
      </Field>
      {exposed(code) && <p className="note">{copy.siteExposed}</p>}
      {wrong && <p className="note" role="alert">{wrong}</p>}
      <div className="actions">
        {address !== null && <Button quiet disabled={busy} onClick={() => void during(async () => { await onDisconnect(); onClose() })}>{copy.siteLeave}</Button>}
        <Button main busy={busy} disabled={!code.trim()} onClick={connect}>{copy.siteConnectNow}</Button>
      </div>
    </Sheet>
  )
}
