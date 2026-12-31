// The settings: the language, light or dark, the account and the image service connected to, and what the studio is.

import type { Account } from './account'
import type { Language } from './copy'
import type { ImageLink, ImageServiceName, ImageServiceOwn } from './imageService'
import type { LivLivAccount } from './livlivAccount'
import type { Updates } from './updates'
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AccountField } from './AccountField'
import { AccountSheet } from './AccountSheet'
import { StudioMark, TheTwo } from './Brand'
import { Button, Caps, Link, Segments, Select } from './controls'
import { appearanceChosen, chooseAppearance, onAppearance } from './appearance'
import { chooseLanguage, copy, language, languageChosen } from './copy'
import { IMAGE_SERVICES, serviceName } from './imageService'
import { LivLivAccountField } from './LivLivAccountField'
import { Players } from './PlayerMark'
import { ServiceMark } from './ServiceMark'
import { Sheet } from './Sheet'
import { UpdateField } from './UpdateField'
import { useUpdates } from './updates'

/** Each in its own words: found by whoever reads no other. */
const LANGUAGES: readonly { value: Language, name: string }[] = [{ value: 'zh', name: '中文' }, { value: 'ja', name: '日本語' }, { value: 'en', name: 'English' }, { value: 'ko', name: '한국어' }]

export function SettingsSheet({ account, livlivAccount, onConnectLivLiv, image, busy, version, updates, onClose, onLibrary }: {
  account: Account
  livlivAccount: LivLivAccount | null
  onConnectLivLiv: () => void
  image: ImageLink
  /** Something else is being done: the account is not changed meanwhile. */
  busy: boolean
  version: () => Promise<string>
  updates: Updates
  onClose: () => void
  onLibrary: () => void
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
            <div className="rows">
              <Row name={copy.language}>
                <Segments
                  name={copy.language}
                  value={languageChosen ?? 'system'}
                  choices={[{ value: 'system' as const, name: copy.languageOfSystem }, ...LANGUAGES]}
                  onPick={value => chooseLanguage(value === 'system' ? null : value)}
                />
              </Row>
              <Row name={copy.appearance}>
                <Segments
                  name={copy.appearance}
                  value={look ?? 'system'}
                  choices={[{ value: 'system' as const, name: copy.languageOfSystem, icon: 'either' as const }, { value: 'light' as const, name: copy.appearanceLight, icon: 'light' as const }, { value: 'dark' as const, name: copy.appearanceDark, icon: 'dark' as const }]}
                  onPick={value => chooseAppearance(value === 'system' ? null : value)}
                />
              </Row>
            </div>
          </section>
          <section>
            <h3>{copy.settingsLinks}</h3>
            <div className="rows">
              <AccountField
                account={account}
                disabled={busy || held || opening}
                onLibrary={onLibrary}
                onSignIn={() => {
                  void account.signIn('sync')
                  setEntering(true)
                }}
              />
              {livlivAccount && <LivLivAccountField account={livlivAccount} onConnect={onConnectLivLiv} />}
              <ImageSettings link={image} held={held} onHeld={setHeld} />
            </div>
          </section>
          <section>
            <div>
              <h3>{copy.settingsAbout}</h3>
              <TheTwo width={112} />
            </div>
            <About version={version} updates={updates} />
          </section>
        </div>
      </Sheet>
      {entering && <AccountSheet account={account} access="sync" onAuthorized={onLibrary} onClose={() => setEntering(false)} />}
    </>
  )
}

/** One setting: its name, and at the right what changes it. */
function Row({ name, about, wide, children }: { name: string, /** What it is for. */ about?: string, /** Under the name, across the whole row. */ wide?: boolean, children: ReactNode }) {
  return <div className={`row-set${wide ? ' wide' : ''}`}><div><b>{name}</b>{about && <span className="hint">{about}</span>}</div>{children}</div>
}

/** Choosing the service that redraws, with a key of the user's own; and, once connected, its model. */
function ImageSettings({ link: { chosen, connect: onConnect, model: onModel, disconnect }, held, onHeld }: { link: ImageLink, held: boolean, onHeld: (held: boolean) => void }) {
  /** The one a key is asked for; none until the user picks it. */
  const [service, setService] = useState<ImageServiceName | null>(null)
  const [model, setModel] = useState('')
  const [address, setAddress] = useState('')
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
  const at = chosen?.service ?? service
  const own = at === 'compatible'
  const known = at && at !== 'compatible' ? IMAGE_SERVICES[at] : null
  const using = known && (known.models.find(({ id }) => id === (chosen?.model ?? model)) ?? known.models[0])
  /** Holds nothing: a click that leaves the field is still taken. */
  const named = async (model: string) => {
    const wrong = await onModel(model)
    setWrong(wrong)
    return wrong
  }
  const ready = own ? !!address.trim() && !!model.trim() : !!key.trim()
  const connect = () => {
    if (!service || !ready) return
    void during(async () => {
      const wrong = await onConnect(own ? { service, model, address } : { service, model }, key)
      if (wrong === null) {
        setKey('')
        setAddress('')
        setService(null)
      }
      return wrong
    })
  }
  const pick = (next: ImageServiceName) => {
    if (next === service) return
    setService(next)
    setModel(next === 'compatible' ? '' : IMAGE_SERVICES[next].models[0].id)
    setAddress('')
    setKey('')
    setWrong(null)
  }
  const writing = (set: (value: string) => void) => ({
    className: 'input',
    spellCheck: false,
    autoComplete: 'off',
    autoCapitalize: 'off',
    onChange: (event: ChangeEvent<HTMLInputElement>) => { set(event.target.value); setWrong(null) },
    onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) connect() },
  })
  return (
    <div className="rows">
      <Row name={copy.imageService} about={copy.imageServiceFor} wide={!chosen}>
        {chosen
          ? <div className="linked"><span className="agent-there">{chosen.service !== 'compatible' && <ServiceMark of={chosen.service} />}<span>{copy.imageServiceOn(serviceName(chosen))}</span></span><Button busy={doing} disabled={held} onClick={() => void during(disconnect)}>{copy.disconnect}</Button></div>
          : (
              <Segments
                name={copy.imageService}
                value={service ?? ''}
                choices={[
                  ...(Object.keys(IMAGE_SERVICES) as ImageServiceOwn[]).map(value => ({ value, name: IMAGE_SERVICES[value].name, mark: <ServiceMark of={value} /> })),
                  { value: 'compatible' as const, name: copy.imageCompatible, mark: <ServiceMark of="openai" /> },
                ]}
                onPick={value => pick(value as ImageServiceName)}
              />
            )}
      </Row>
      {known && using && (
        <Row name={copy.imageModel}>
          <div className="model">
            <ServiceMark of={using.by} />
            {known.models.length > 1
              ? <Select name={copy.imageModel} value={chosen?.model ?? model} onChange={next => (chosen ? void during(() => onModel(next)) : setModel(next))}>{known.models.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select>
              : <span>{using.name}</span>}
          </div>
        </Row>
      )}
      {own && !chosen && <Row name={copy.imageAddress}><input {...writing(setAddress)} aria-label={copy.imageAddress} value={address} placeholder="https://example.com/v1" autoFocus /></Row>}
      {own && !chosen && <Row name={copy.imageModel}><input {...writing(setModel)} aria-label={copy.imageModel} value={model} /></Row>}
      {own && chosen && <Row name={copy.imageModel}><OwnModel model={chosen.model} onModel={named} /></Row>}
      {at && !chosen && (
        <Row name={copy.imageKey}>
          <div className="linked">
            <input key={service} {...writing(setKey)} type="password" aria-label={copy.imageKey} value={key} placeholder={own ? copy.imageOptional : undefined} autoFocus={!own} />
            <Button main busy={doing} disabled={held || !ready} onClick={connect}>{copy.connect}</Button>
          </div>
        </Row>
      )}
      {wrong && <p className="note" role="alert">{wrong}</p>}
      {at && <p className="hint">{!chosen && <>{known ? copy.imageServiceHow(known.keys) : copy.imageCompatibleHow}<br /></>}{copy.imageServiceSends}</p>}
    </div>
  )
}

/** The model of a service of the user's, by the name it has there: taken when the field is left, or the window with it. */
function OwnModel({ model, onModel }: { model: string, onModel: (model: string) => Promise<string | null> }) {
  const [written, setWritten] = useState(model)
  const taken = useRef(model)
  const take = () => {
    const next = written.trim()
    if (!next) setWritten(taken.current)
    else if (next !== taken.current) {
      const before = taken.current
      taken.current = next
      void onModel(next).then(wrong => { if (wrong !== null) taken.current = before })
    }
  }
  const leave = useRef(take)
  useEffect(() => { leave.current = take })
  useEffect(() => () => leave.current(), [])
  return (
    <input
      className="input"
      aria-label={copy.imageModel}
      value={written}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="off"
      onChange={event => setWritten(event.target.value)}
      onBlur={take}
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }}
    />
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
    <div className="rows">
      <StudioMark width={300} />
      <UpdateField updates={updates} lead={<span>{version && copy.version(version)}</span>} />
      <Players />
      <Link expanded={shown} onClick={() => setShown(!shown)}>{copy.licences}</Link>
      {shown && licences !== null && <pre className="licences" tabIndex={0} aria-label={copy.licences}>{licences}</pre>}
    </div>
  )
}
