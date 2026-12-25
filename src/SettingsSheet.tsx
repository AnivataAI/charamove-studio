// The settings: the language, the site connected to, and what the studio is.

import type { Language } from './copy'
import type { SiteLink } from './site'
import { useEffect, useState } from 'react'
import { Badge } from './Brand'
import { Button, Caps, Field, Link, Segments } from './controls'
import { chooseLanguage, copy, language, languageChosen } from './copy'
import { Sheet } from './Sheet'
import { exposed, placeOf } from './site'

/** Each in its own words: found by whoever reads no other. */
const LANGUAGES: readonly { value: Language, name: string }[] = [{ value: 'zh', name: '中文' }, { value: 'ja', name: '日本語' }, { value: 'en', name: 'English' }]

export function SettingsSheet({ link, busy, version, onClose }: {
  link: SiteLink
  /** Something else is being done: the site is not changed meanwhile. */
  busy: boolean
  version: () => Promise<string>
  onClose: () => void
}) {
  /** Connecting or leaving. */
  const [held, setHeld] = useState(false)
  return (
    <Sheet title={copy.settings} aside={<Caps command="settings" />} held={held} onClose={onClose}>
      <div className="settings">
        <section>
          <h3>{copy.settingsGeneral}</h3>
          <Field name={copy.language}>
            <Segments
              name={copy.language}
              value={languageChosen ?? 'system'}
              choices={[{ value: 'system' as const, name: copy.languageOfSystem }, ...LANGUAGES]}
              onPick={value => chooseLanguage(value === 'system' ? null : value)}
            />
          </Field>
        </section>
        <section>
          <h3>{copy.settingsLinks}</h3>
          <SiteSettings link={link} busy={busy} held={held} onHeld={setHeld} />
        </section>
        <section>
          <h3>{copy.settingsAbout}</h3>
          <About version={version} />
        </section>
      </div>
    </Sheet>
  )
}

/** Connecting to the site, by the code it gives; and, once connected, leaving it. */
function SiteSettings({ link: { address, problem, connect: onConnect, disconnect }, busy, held, onHeld }: { link: SiteLink, busy: boolean, held: boolean, onHeld: (held: boolean) => void }) {
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  // What was said in the language before is not left standing.
  useEffect(() => setWrong(null), [language])
  const during = async (work: () => Promise<string | null>) => {
    onHeld(true)
    try {
      setWrong(await work())
    } finally {
      onHeld(false)
    }
  }
  const connect = () => {
    if (busy || held || !code.trim()) return
    void during(async () => {
      const wrong = await onConnect(code)
      if (wrong === null) setCode('')
      return wrong
    })
  }
  const leave = <Button quiet={problem !== null} busy={held && problem === null} disabled={busy || held} onClick={() => void during(disconnect)}>{copy.siteLeave}</Button>
  // A connection that ended is made again by another code.
  if (address !== null && problem === null) {
    return (
      <Field name={copy.site}>
        <div className="agent-now"><span className="agent-there">{copy.siteConnected(placeOf(address))}</span>{leave}</div>
        {exposed(address) && <p className="note">{copy.siteExposed}</p>}
        <p className="hint">{copy.siteLeaveHow}</p>
        {wrong && <p className="note" role="alert">{wrong}</p>}
      </Field>
    )
  }
  return (
    <Field name={copy.site}>
      {problem && <p className="note">{problem}</p>}
      {address === null && <p className="hint">{copy.siteNone}</p>}
      <p className="hint">{copy.siteHow}</p>
      <input
        className="input"
        aria-label={copy.siteCode}
        value={code}
        placeholder="https://…#mfs_…"
        spellCheck={false}
        autoComplete="off"
        onChange={event => { setCode(event.target.value); setWrong(null) }}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) connect() }}
      />
      {exposed(code) && <p className="note">{copy.siteExposed}</p>}
      {wrong && <p className="note" role="alert">{wrong}</p>}
      <div className="actions">
        {address !== null && leave}
        <Button main busy={held} disabled={busy || !code.trim()} onClick={connect}>{copy.siteConnectNow}</Button>
      </div>
    </Field>
  )
}

function About({ version: ask }: { version: () => Promise<string> }) {
  const [version, setVersion] = useState('')
  const [shown, setShown] = useState(false)
  const [licences, setLicences] = useState<string | null>(null)
  useEffect(() => { ask().then(setVersion, console.error) }, [ask])
  useEffect(() => {
    if (!shown || licences !== null) return
    fetch('/licences.txt').then(async answer => {
      if (!answer.ok) throw new Error(`licences.txt: ${answer.status}`)
      setLicences(await answer.text())
    }).catch(console.error)
  }, [shown, licences])
  return (
    <>
      <div className="about-studio">
        <Badge />
        <span className="hint">{version && copy.version(version)}</span>
        <Link expanded={shown} onClick={() => setShown(!shown)}>{copy.licences}</Link>
      </div>
      {shown && licences !== null && <pre className="licences" tabIndex={0} aria-label={copy.licences}>{licences}</pre>}
    </>
  )
}
