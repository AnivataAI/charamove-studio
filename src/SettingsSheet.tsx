// The settings: the language, light or dark, the account, the site and the image service connected to, and what the studio is.

import type { Account } from './account'
import type { Language } from './copy'
import type { Figure } from './host'
import type { ImageLink, ImageServiceName } from './imageService'
import type { SiteLink } from './site'
import type { Updates } from './updates'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AccountField } from './AccountField'
import { AccountSheet } from './AccountSheet'
import { Badge } from './Brand'
import { Button, Caps, Field, Link, Segments, Select } from './controls'
import { appearanceChosen, chooseAppearance, onAppearance } from './appearance'
import { chooseLanguage, copy, language, languageChosen } from './copy'
import { IMAGE_SERVICES } from './imageService'
import { Players } from './PlayerMark'
import { Sheet } from './Sheet'
import { UpdateField } from './UpdateField'
import { useUpdates } from './updates'
import { exposed, placeOf } from './site'

/** Each in its own words: found by whoever reads no other. */
const LANGUAGES: readonly { value: Language, name: string }[] = [{ value: 'zh', name: '中文' }, { value: 'ja', name: '日本語' }, { value: 'en', name: 'English' }]

export function SettingsSheet({ account, link, image, busy, version, updates, onClose, onReceived }: {
  account: Account
  link: SiteLink
  image: ImageLink
  /** Something else is being done: the site is not changed meanwhile. */
  busy: boolean
  version: () => Promise<string>
  updates: Updates
  onClose: () => void
  onReceived: (figure: Figure) => void
}) {
  /** Connecting or leaving. */
  const [held, setHeld] = useState(false)
  const opening = useUpdates(updates).state === 'opening'
  const look = useSyncExternalStore(onAppearance, appearanceChosen)
  /** Signing in to the account, in a window over this one. */
  const [entering, setEntering] = useState(false)
  const all = useRef<HTMLDivElement>(null)
  const over = useRef(false)
  useEffect(() => {
    // That window took the focus with it.
    if (over.current && !entering) all.current?.closest('dialog')?.focus()
    over.current = entering
  }, [entering])
  return (
    <>
      <Sheet title={copy.settings} aside={<Caps command="settings" />} held={held || opening} onClose={onClose}>
        <div ref={all} className="settings">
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
            <Field name={copy.appearance}>
              <Segments
                name={copy.appearance}
                value={look ?? 'system'}
                choices={[{ value: 'system' as const, name: copy.languageOfSystem }, { value: 'light' as const, name: copy.appearanceLight }, { value: 'dark' as const, name: copy.appearanceDark }]}
                onPick={value => chooseAppearance(value === 'system' ? null : value)}
              />
            </Field>
          </section>
          <section>
            <h3>{copy.settingsLinks}</h3>
            <AccountField
              account={account}
              disabled={busy || held || opening}
              onHeld={setHeld}
              onReceived={onReceived}
              onNewer={() => void updates.look(true)}
              onSignIn={() => {
                void account.signIn()
                setEntering(true)
              }}
            />
            <SiteSettings link={link} busy={busy} held={held} onHeld={setHeld} />
            <ImageSettings link={image} held={held} onHeld={setHeld} />
          </section>
          <section>
            <h3>{copy.settingsAbout}</h3>
            <About version={version} updates={updates} />
          </section>
        </div>
      </Sheet>
      {entering && <AccountSheet account={account} onClose={() => setEntering(false)} />}
    </>
  )
}

/** Connecting to the site, by the code it gives; and, once connected, leaving it. */
function SiteSettings({ link: { address, problem, connect: onConnect, disconnect }, busy, held, onHeld }: { link: SiteLink, busy: boolean, held: boolean, onHeld: (held: boolean) => void }) {
  const [code, setCode] = useState('')
  const [doing, setDoing] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  // What was said in the language before is not left standing.
  useEffect(() => setWrong(null), [language])
  const during = async (work: () => Promise<string | null>) => {
    onHeld(true)
    setDoing(true)
    try {
      setWrong(await work())
    } finally {
      onHeld(false)
      setDoing(false)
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
  const leave = <Button quiet={problem !== null} busy={doing && problem === null} disabled={busy || held} onClick={() => void during(disconnect)}>{copy.siteLeave}</Button>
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
        <Button main busy={doing} disabled={busy || held || !code.trim()} onClick={connect}>{copy.siteConnectNow}</Button>
      </div>
    </Field>
  )
}

/** Choosing the service that redraws, with a key of the user's own; and, once connected, its model. */
function ImageSettings({ link: { chosen, connect: onConnect, model: onModel, disconnect }, held, onHeld }: { link: ImageLink, held: boolean, onHeld: (held: boolean) => void }) {
  const [service, setService] = useState<ImageServiceName>(chosen?.service ?? 'google')
  const [model, setModel] = useState(IMAGE_SERVICES[service].models[0].id)
  const [key, setKey] = useState('')
  const [doing, setDoing] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  useEffect(() => setWrong(null), [language])
  const during = async (work: () => Promise<string | null>) => {
    if (held) return
    onHeld(true)
    setDoing(true)
    try {
      setWrong(await work())
    } finally {
      onHeld(false)
      setDoing(false)
    }
  }
  const known = IMAGE_SERVICES[chosen?.service ?? service]
  const models = (value: string, pick: (model: string) => void) => (
    <Field name={copy.imageModel} inline>
      {known.models.length > 1
        ? <Select name={copy.imageModel} value={value} onChange={pick}>{known.models.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select>
        : <span className="only">{known.models[0].name}</span>}
    </Field>
  )
  const connect = () => {
    if (!key.trim()) return
    void during(async () => {
      const wrong = await onConnect({ service, model }, key)
      if (wrong === null) setKey('')
      return wrong
    })
  }
  if (chosen) {
    return (
      <Field name={copy.imageService}>
        <div className="agent-now"><span className="agent-there">{copy.imageServiceOn(known.name)}</span><Button busy={doing} disabled={held} onClick={() => void during(disconnect)}>{copy.siteLeave}</Button></div>
        {models(chosen.model, model => void during(() => onModel(model)))}
        <p className="hint">{copy.imageServiceSends}</p>
        {wrong && <p className="note" role="alert">{wrong}</p>}
      </Field>
    )
  }
  return (
    <Field name={copy.imageService}>
      <Segments
        name={copy.imageService}
        value={service}
        choices={(Object.keys(IMAGE_SERVICES) as ImageServiceName[]).map(value => ({ value, name: IMAGE_SERVICES[value].name }))}
        onPick={next => {
          setService(next)
          setModel(IMAGE_SERVICES[next].models[0].id)
          setKey('')
          setWrong(null)
        }}
      />
      {models(model, setModel)}
      <p className="hint">{copy.imageServiceHow(known.keys)}</p>
      <input
        className="input"
        type="password"
        aria-label={copy.imageKey}
        placeholder={copy.imageKey}
        value={key}
        spellCheck={false}
        autoComplete="off"
        onChange={event => { setKey(event.target.value); setWrong(null) }}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) connect() }}
      />
      <p className="hint">{copy.imageServiceSends}</p>
      {wrong && <p className="note" role="alert">{wrong}</p>}
      <div className="actions"><Button main busy={doing} disabled={held || !key.trim()} onClick={connect}>{copy.siteConnectNow}</Button></div>
    </Field>
  )
}

function About({ version: ask, updates }: { version: () => Promise<string>, updates: Updates }) {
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
      <UpdateField updates={updates} />
      <Players />
      {shown && licences !== null && <pre className="licences" tabIndex={0} aria-label={copy.licences}>{licences}</pre>}
    </>
  )
}
