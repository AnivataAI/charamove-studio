// What a film is made of: her, what is heard, what is said, and what stands behind her; and the
// button that makes the first draft of it.

import type { ReactNode } from 'react'
import type { Figure, StudioHost } from '../host'
import type { SiteState } from '../site'
import type { Bench, BenchState } from './bench'
import type { Film, Segment, Words } from './document'
import type { ReadyAction } from './readyActions'
import { useEffect, useRef, useState } from 'react'
import { Button, Field, IconButton, Link, Segments } from '../controls'
import { copy } from '../copy'
import { current } from '../host'
import { Icon } from '../Icon'
import { portraitOf } from '../portraits'
import { nameOf } from '../site'
import { ReadyActions } from './ActionPanel'
import { words } from './copy'
import { readingsOf } from './hearing'
import { DIALOGUE } from './lines'
import { LinesField } from './LinesPanel'
import { perMinute, pulseOf, usualGap } from './pulse'
import { readText } from './readText'
import { BLANK } from './readyActions'
import { languageOf, linesOf } from './speech'

export interface Known {
  figures: readonly Figure[]
  site: SiteState
}

/** Films, actions for a game, or lines of dialogue for one. */
export type Kind = 'film' | 'action' | 'lines'
export const kindOf = ({ action }: Film): Kind => (action?.lines ? 'lines' : action ? 'action' : 'film')

/** A name for a new film that none of `films` has. */
export function untitled(films: BenchState['films']): string {
  let number = films.filter(({ action }) => !action).length + 1
  while (films.some(({ name }) => name === words.untitled(number))) number += 1
  return words.untitled(number)
}

export function MediaPanel({ host, bench, state, film, known, taking, kind, onKind, onPut, onFigure, onAct, onDraft, onFit, chosen, onChoose, onVoices, onTable, onError }: {
  host: StudioHost
  bench: Bench
  state: BenchState
  film: Film | null
  /** Which of the three are listed. */
  kind: Kind
  onKind: (kind: Kind) => void
  known: Known
  /** A figure is being got ready for the film. */
  taking: boolean
  onPut: (role: 'voice' | 'backing' | 'picture') => void
  onFigure: (figure: Figure) => void
  /** Begins an action from this one. */
  onAct: (action: ReadyAction) => void
  onDraft: (settings: Film['draft']) => void
  onFit: () => void
  /** The segment that is chosen, a line of dialogue too. */
  chosen: string | null
  onChoose: (id: string) => void
  /** Has voices taken in as lines: files, or a folder of them. */
  onVoices: (folder: boolean) => void
  /** Takes what is said in them from a table; gives whether it could. */
  onTable: (table: string) => boolean
  onError: (error: unknown) => void
}) {
  const [renaming, setRenaming] = useState(false)
  const listed = state.films.filter(({ action, lines }) => (lines ? 'lines' : action ? 'action' : 'film') === kind)
  /** One only looked at is in no list. */
  const kept = state.films.some(({ id }) => id === film?.id)
  const create = () => { if (kind !== 'film') onAct(kind === 'action' ? BLANK : DIALOGUE); else bench.create(untitled(state.films)).catch(onError) }
  return (
    <aside className="library film-media" aria-label={words.films}>
      <header>
        <h2>{words.films}</h2>
        <Button tipAt="start" disabled={state.exporting !== null} onClick={create}>{words.newFilm}</Button>
      </header>
      <div className="lists">
        <Segments name={words.films} value={kind} choices={[{ value: 'film', name: words.filmsOnly }, { value: 'action', name: words.action }, { value: 'lines', name: words.lines }]} onPick={onKind} />
        {listed.length === 0
          ? <p className="hint">{kind === 'action' ? words.actionsEmpty : kind === 'lines' ? words.linesEmpty : words.filmsEmpty}</p>
          : (
              <ul className="films">
                {listed.map(({ id, name }) => (
                  <li key={id}>
                    {id === film?.id && renaming
                      ? <FilmName value={film.name} onDone={name => {
                          setRenaming(false)
                          if (name && name !== film.name) bench.perform([{ do: 'film', set: { name } }], 'name')
                        }} />
                      : (
                          <button
                            type="button"
                            className="row"
                            aria-pressed={id === film?.id}
                            disabled={state.exporting !== null}
                            onClick={() => bench.open(id).then(lost => { if (lost > 0) onError(words.lost(lost)) }, onError)}
                            onDoubleClick={() => { if (id === film?.id) setRenaming(true) }}
                          >
                            <span className="name">{id === film?.id ? film.name : name}</span>
                          </button>
                        )}
                    {id === film?.id && !renaming && <IconButton icon="rename" name={copy.figureRename} onClick={() => setRenaming(true)} />}
                  </li>
                ))}
              </ul>
            )}
        {kind === 'action' && <div className="made"><ReadyActions chosen={film?.action && !kept ? film.action.clip : undefined} disabled={taking || state.exporting !== null} onPick={onAct} /></div>}
        {film && kindOf(film) === kind && <Made chosen={chosen} onChoose={onChoose} onVoices={onVoices} onTable={onTable} host={host} bench={bench} state={state} film={film} known={known} taking={taking} onPut={onPut} onFigure={onFigure} onDraft={onDraft} onFit={onFit} onError={onError} />}
      </div>
    </aside>
  )
}

/** The figures a film can be made with: the site's first. */
const figuresOf = ({ figures, site }: Known) => [...(site.state === 'there' ? site.shown.figures : []), ...figures.filter(({ aside }) => !aside)]

export function Figures({ known, chosen, disabled, onFigure }: { known: Known, chosen: string | undefined, disabled: boolean, onFigure: (figure: Figure) => void }) {
  const all = figuresOf(known)
  if (all.length === 0) return <p className="hint">{words.noFigures}</p>
  return (
    <ul className="choices">
      {all.map(figure => {
        const picture = portraitOf(current(figure))
        return (
          <li key={figure.key}>
            <button type="button" className="row" aria-pressed={figure.key === chosen} disabled={disabled} onClick={() => onFigure(figure)}>
              <span className="portrait" style={picture ? { backgroundImage: `url(${picture})` } : undefined} aria-hidden>{!picture && <Icon name="body" />}</span>
              <span className="name">{nameOf(figure)}{figure.site && <small>{words.siteOf}</small>}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** How much she moves: a little, as usual, a lot. */
const LIVELY = [0.3, 1, 1.8] as const

function FilmName({ value, onDone }: { value: string, onDone: (name: string | null) => void }) {
  const givenUp = useRef(false)
  return (
    <input
      className="input"
      defaultValue={value}
      maxLength={200}
      aria-label={words.filmName}
      autoFocus
      onFocus={event => event.currentTarget.select()}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229 || (event.key !== 'Escape' && event.key !== 'Enter')) return
        event.nativeEvent.stopPropagation()
        givenUp.current = event.key === 'Escape'
        event.currentTarget.blur()
      }}
      onBlur={event => onDone(givenUp.current ? null : event.currentTarget.value.trim() || null)}
    />
  )
}

function Made({ chosen, onChoose, onVoices, onTable, host, bench, state, film, known, taking, onPut, onFigure, onDraft, onFit, onError }: { chosen: string | null, onChoose: (id: string) => void, onVoices: (folder: boolean) => void, onTable: (table: string) => boolean, host: StudioHost, bench: Bench, state: BenchState, film: Film, known: Known, taking: boolean, onPut: (role: 'voice' | 'backing' | 'picture') => void, onFigure: (figure: Figure) => void, onDraft: (settings: Film['draft']) => void, onFit: () => void, onError: (error: unknown) => void }) {
  const [picking, setPicking] = useState(false)
  const all = figuresOf(known)
  const own = film.figure && all.find(({ key }) => key === film.figure!.key)
  const newer = own && current(own) !== film.figure!.package
  const portrait = film.figure && portraitOf(film.figure.package)
  const choosing = picking || film.figure === null
  const drafted = film.segments.some(({ row, source }) => row === 'her' && source === 'auto')
  const voice = film.segments.find(({ kind }) => kind === 'voice')
  const pulse = pulseOf(film)
  const settings = film.draft ?? { lively: 1, take: 0 }
  /** An AI may have asked for something between. */
  const level = String(LIVELY.reduce((near, each) => (Math.abs(each - settings.lively) < Math.abs(near - settings.lively) ? each : near)))
  /** Nothing to move her by, or it is being listened to. */
  const waits = state.hearing || (!voice && !film.words && !pulse)
  const missing = (segment: Segment | undefined) => segment?.media !== undefined && state.missing.includes(segment.media)
  const sound = (role: 'voice' | 'backing'): ReactNode => {
    const segment = film.segments.find(({ kind }) => kind === role)
    const media = segment && film.media[segment.media!]
    return (
      <Field name={words[role]} aside={<Link name={copy.setTo(words[role], media ? words.swap : words.put)} onClick={() => onPut(role)}>{media ? words.swap : words.put}</Link>}>
        {segment && media
          ? (
              <div className={missing(segment) ? 'file bad' : 'file'}>
                <Icon name={role === 'voice' ? 'voice' : 'music'} size={16} />
                <span title={media.name}>{media.name}</span>
                <IconButton icon="close" name={words.takeOff} onClick={() => bench.perform([{ do: 'remove', id: segment.id }], 'remove')} />
              </div>
            )
          : <p className="hint">{words[`${role}How`]}</p>}
        {role === 'backing' && media && !missing(segment) && (media.beats
          ? <p className="hint">{words.perMinute(perMinute(usualGap(media.beats)))}</p>
          : media.beats === null ? <p className="hint">{words.noBeats}</p> : <Button busy={state.hearing} onClick={() => bench.findBeats().catch(onError)}>{words.findBeats}</Button>)}
      </Field>
    )
  }
  /** The draft of what she does: how much of it, and another one. */
  const making = (
    <div className="field">
      {drafted && (
        <>
          <div className="title"><b>{words.lively}</b></div>
          <Segments name={words.lively} value={level} choices={LIVELY.map(each => ({ value: String(each), name: words.livelies[each], disabled: waits }))} onPick={each => { if (Number(each) !== settings.lively) onDraft({ ...settings, lively: Number(each) }) }} />
        </>
      )}
      <Button main={!drafted && film.figure !== null && (voice !== undefined || pulse !== null)} busy={state.hearing} disabled={waits} tip={film.action?.lines ? undefined : words.draftHow} tipAt="start" onClick={() => onDraft(drafted ? { ...settings, take: settings.take + 1 } : settings)}>{state.going ? words.goingOn(state.going.at, state.going.of) : state.hearing ? words.fitting : drafted ? words.another : words.draft}</Button>
    </div>
  )
  return (
    <div className="made">
      {/* With nothing in the film yet she is chosen on the stage. */}
      {(film.figure !== null || film.segments.length > 0) && <Field name={words.her} aside={film.figure && !choosing ? <Link onClick={() => setPicking(true)}>{words.swap}</Link> : picking ? <Link onClick={() => setPicking(false)}>{copy.close}</Link> : undefined}>
        {!choosing && (
          <div className="row still">
            <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
            <span className="name">{own ? nameOf(own) : film.figure!.name}{newer && <small>{words.newer}</small>}</span>
          </div>
        )}
        {!choosing && newer && <Button disabled={taking} onClick={() => onFigure(own)}>{words.takeNewer}</Button>}
        {choosing && <Figures known={known} chosen={film.figure?.key} disabled={taking} onFigure={figure => { setPicking(false); onFigure(figure) }} />}
      </Field>}
      {film.action === undefined && <>
      {sound('voice')}
      <SaidField key={film.id} host={host} film={film} onError={onError} onWords={next => { if (bench.film?.id === film.id) bench.perform([{ do: 'film', set: { words: next } }], 'words', { key: 'words' }) }} onDone={() => {
        const { words } = bench.film!
        // Shaped by the words at once, where there is a voice to shape by them, or they have times.
        if (film.segments.some(({ kind }) => kind === 'voice') || (words && linesOf(words.text).some(({ at }) => at !== undefined))) onFit()
      }} />
      {making}
      {sound('backing')}
      <Field name={words.picture} aside={<Link name={words.addPicture} onClick={() => onPut('picture')}>{words.put}</Link>}><p className="hint">{words.pictureHow}</p></Field>
      </>}
      {film.action?.lines && <LinesField bench={bench} state={state} film={film} chosen={chosen} onChoose={onChoose} onVoices={onVoices} onTable={onTable} onFit={onFit} onError={onError}>{voice && making}</LinesField>}
    </div>
  )
}

/** How long (ms) after the last letter the words are kept. */
const TYPED_AFTER = 400

/** The words, and how they are read: kept as they are typed, the mouth fitted to them (`onDone`) once they are left. */
function SaidField({ host, film, onWords, onDone, onError }: { host: StudioHost, film: Film, onWords: (words: Words | null) => void, onDone: () => void, onError: (error: unknown) => void }) {
  const [text, setText] = useState(film.words?.text ?? '')
  const [read, setRead] = useState<string[] | null>(null)
  const [reading, setReading] = useState(false)
  /** What was typed and is kept already: when it comes back as the film's, more may have been typed. */
  const kept = useRef<string | null>(null)
  // Changed elsewhere, by undoing or by an agent.
  useEffect(() => {
    const now = film.words?.text ?? ''
    if (now === kept.current) return
    kept.current = now
    setText(now)
  }, [film.words?.text])
  useEffect(() => {
    if (!reading || !film.words) return setRead(null)
    let stale = false
    readingsOf(host, film.words).then(lines => { if (!stale) setRead(lines) }, onError)
    return () => { stale = true }
  }, [host, reading, film.words, onError])
  const keeping = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** What is typed and not kept yet. */
  const pending = useRef<string | null>(null)
  const before = useRef('')
  const keep = (typed: string) => {
    if (keeping.current !== null) clearTimeout(keeping.current)
    pending.current = null
    const text = typed.trim() === '' ? '' : typed
    kept.current = text
    if (text !== (film.words?.text ?? '')) onWords(text === '' ? null : { ...film.words, text, language: film.words?.language ?? languageOf(text) })
  }
  const latest = useRef(keep)
  latest.current = keep
  useEffect(() => () => { if (pending.current !== null) latest.current(pending.current) }, [])
  const type = (typed: string) => {
    setText(typed)
    pending.current = typed
    if (keeping.current !== null) clearTimeout(keeping.current)
    keeping.current = setTimeout(() => latest.current(typed), TYPED_AFTER)
  }
  const change = (next: Words) => {
    onWords(next)
    onDone()
  }
  const file = useRef<HTMLInputElement>(null)
  const readable = film.words && film.words.language !== 'en'
  return (
    <Field name={words.words} aside={readable ? <Link expanded={reading} onClick={() => setReading(!reading)}>{words.reading}</Link> : text === '' ? <Link onClick={() => file.current?.click()}>{words.fromFile}</Link> : undefined}>
      <input ref={file} type="file" accept=".txt,.lrc,.srt,.vtt" hidden onChange={event => {
        const [chosen] = event.currentTarget.files ?? []
        event.currentTarget.value = ''
        if (chosen) void readText(chosen).then(read => { keep(read); setText(read); onDone() }, onError)
      }} />
      <textarea className="input words" rows={text === '' ? 3 : 4} placeholder={words.wordsPlace} aria-label={words.words} value={text} onChange={event => type(event.target.value)} onFocus={() => { before.current = text }} onBlur={() => { keep(text); if (text !== before.current) onDone() }} />
      {film.words && (
        <Segments name={words.wordsLanguage} value={film.words.language} choices={(['ja', 'zh', 'en'] as const).map(language => ({ value: language, name: words.languages[language] }))} onPick={language => change({ ...film.words!, language })} />
      )}
      {reading && read && (
        <>
          <p className="hint">{words.readingHow}</p>
          <ul className="readings">
            {linesOf(film.words!.text).map(({ text: line }, index) => (
              <li key={index}>
                <small>{line}</small>
                <input
                  className="input"
                  aria-label={copy.setTo(line, words.reading)}
                  key={read[index]}
                  defaultValue={read[index]}
                  onBlur={event => {
                    const said = event.currentTarget.value.trim()
                    if (said === read[index]) return
                    const { [line]: _, ...others } = film.words!.readings ?? {}
                    change({ ...film.words!, readings: said === '' ? others : { ...others, [line]: said } })
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Field>
  )
}
