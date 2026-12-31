// Makes a figure that can be changed of a LivLiv character: which one, who made it and on what terms, and then what of
// it the figure has not.

import type { Figure, StudioHost } from './host'
import type { Character } from './livliv/about'
import type { Lost } from './livliv/made'
import type { Read, Taken, Whence } from './livliv/take'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { useAlive } from './alive'
import { CharacterTerms } from './CharacterTerms'
import { Button, Field } from './controls'
import { copy, language } from './copy'
import { Icon } from './Icon'
import { readCharacter } from './livliv/about'
import { alikeIn, faceName, termsOf } from './livliv/made'
import { readFrom, takeAsFigure } from './livliv/take'
import { ToggleChoices } from './livliv/ToggleChoices'
import { nextToggles, statesOf, togglesOf } from './livliv/toggles'
import { PlayerMark } from './PlayerMark'
import { Sheet } from './Sheet'

/** What the figure has not of the character, a line each. */
export function lostSaid(lost: Lost): string[] {
  const { laugh, smile, toggles, parts, chains } = lost
  const { alike, gone } = alikeIn(lost)
  const names = (faces: Lost['faces']) => faces.map(face => faceName(face, language))
  const said = copy.livliv
  return [
    ...(alike.length > 0 ? [said.lostFaces(names(alike))] : []),
    ...(gone.length > 0 ? [said.goneFaces(names(gone))] : []),
    ...(laugh ? [] : [said.lostLaugh]),
    ...(smile ? [said.lostSmile] : []),
    ...(toggles > 0 ? [said.lostToggles(toggles)] : []),
    ...(parts > 0 ? [said.lostParts(parts)] : []),
    ...(chains > 0 ? [said.lostChains(chains)] : []),
    said.lostHair,
    said.lostClothes,
    said.lostHands,
    said.lostEdges,
  ]
}

type Now = { at: 'choose' } | { at: 'busy', what: string, stop?: () => void } | { at: 'read', read: Read } | { at: 'made', taken: Taken }

export function ConvertSheet({ host, path, onMade, onOpen, onClose }: {
  host: StudioHost
  /** The file to begin with, one dropped on the window; null: it is still to be chosen. */
  path: string | null
  /** There is one figure more. */
  onMade: () => Promise<void>
  onOpen: (figure: Figure) => void
  onClose: () => void
}) {
  const [now, setNow] = useState<Now>({ at: 'choose' })
  const [wrong, setWrong] = useState<string | null>(null)
  const [characters, setCharacters] = useState<readonly Character[]>([])
  const [chosenToggles, setChosenToggles] = useState<Record<string, boolean> | undefined>(undefined)
  const alive = useAlive()
  useEffect(() => { host.characters().then(found => { if (alive.current) setCharacters(found.flatMap(each => readCharacter(each) ?? []).filter(({ kind }) => kind === undefined)) }, console.error) }, [host, alive])

  const making = useRef<AbortController>(undefined)
  useEffect(() => () => making.current?.abort(), [])

  const during = async (what: string, back: Now, work: () => Promise<Now>, stop?: () => void) => {
    setWrong(null)
    setNow({ at: 'busy', what, stop })
    try {
      const next = await work()
      if (alive.current) setNow(next)
    } catch (error) {
      const said = String(error instanceof Error ? error.message : error)
      if (!alive.current) return
      if (!making.current?.signal.aborted) setWrong(copy.livliv.errors[said] ?? copy.failed(said))
      setNow(back)
    }
  }
  const read = (whence: Whence) => during(copy.livliv.reading, { at: 'choose' }, async () => {
    const read = await readFrom(host, whence)
    setChosenToggles(undefined)
    return { at: 'read', read }
  })
  const make = (from: Read) => {
    const { signal } = making.current = new AbortController()
    return during(copy.livliv.making, { at: 'read', read: from }, async () => {
      const taken = await takeAsFigure(host, from, signal, chosenToggles)
      await onMade()
      return { at: 'made', taken }
    }, () => making.current?.abort())
  }
  const choose = async () => {
    const chosen = await open({ title: copy.livliv.file, filters: [{ name: copy.livliv.file, extensions: ['livliv'] }] }).catch(error => setWrong(copy.failed(String(error))))
    if (typeof chosen === 'string' && alive.current) await read({ path: chosen })
  }
  const begun = useRef(false)
  useEffect(() => {
    if (path === null || begun.current) return
    begun.current = true
    void read({ path })
  })

  const said = copy.livliv
  if (now.at === 'busy') {
    return (
      <Sheet title={said.title} held onClose={onClose}>
        <div className="field" aria-live="polite">
          <div className="title"><span>{now.what}</span></div>
          <div className="progress"><i /></div>
        </div>
        {now.stop && <div className="actions"><Button quiet onClick={now.stop}>{copy.cancel}</Button></div>}
      </Sheet>
    )
  }
  if (now.at === 'choose') {
    return (
      <Sheet title={said.title} onClose={onClose}>
        <p className="hint">{said.how}</p>
        <p className="convertible"><PlayerMark of="livliv" />{said.takes}</p>
        {wrong && <p className="note" role="alert">{wrong}</p>}
        {characters.length > 0 && (
          <ul className="characters">
            {characters.map(({ hash, about, portrait }) => (
              <li key={hash}>
                <button type="button" className="row" onClick={() => void read({ hash })}>
                  <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden>{!portrait && <Icon name="body" />}</span>
                  <span className="name">{about.name}{about.author && <small>{about.author.name}</small>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="actions">
          <Button quiet onClick={onClose}>{copy.cancel}</Button>
          <Button main onClick={() => void choose()}>{said.choose}</Button>
        </div>
      </Sheet>
    )
  }
  if (now.at === 'read') {
    const { read: from } = now
    const slots = togglesOf(from.file.model)
    const states = statesOf(slots, chosenToggles)
    return (
      <Sheet title={said.titleOf(from.file.about.name)} onClose={onClose} onEnter={() => void make(from)}>
        <p className="hint">{said.what}</p>
        {slots.length > 0 && (
          <Field name={said.chooseToggles}>
            <ToggleChoices slots={slots} states={states} onSet={patch => setChosenToggles(current => nextToggles(slots, current, patch))} />
            <p className="hint">{said.chooseTogglesHint}</p>
          </Field>
        )}
        {wrong && <p className="note" role="alert">{wrong}</p>}
        <CharacterTerms about={from.file.about} whole={termsOf(from.file.model.meta?.license?.text, from.file.about)} />
        <div className="actions">
          <Button quiet onClick={onClose}>{copy.cancel}</Button>
          <Button main enter onClick={() => void make(from)}>{said.go}</Button>
        </div>
      </Sheet>
    )
  }
  const { taken: { figure, about, lost, terms, again } } = now
  return (
    <Sheet title={again ? said.already(about.name) : said.done(about.name)} onClose={onClose} onEnter={() => onOpen(figure)}>
      <p>{said.kept}</p>
      <h3>{said.lost}</h3>
      <ul className="lost">{lostSaid(lost).map(line => <li key={line}>{line}</li>)}</ul>
      <CharacterTerms about={about} whole={terms} />
      <div className="actions">
        <Button quiet onClick={onClose}>{copy.close}</Button>
        <Button main enter onClick={() => onOpen(figure)}>{said.open}</Button>
      </div>
    </Sheet>
  )
}
