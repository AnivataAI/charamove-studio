// What the film that is open is made of: her, what is heard, what is said, and what stands behind her;
// and the button that makes the first draft of it. A page of the panel at the right (Inspector.tsx).

import type { ReactNode } from 'react'
import type { Kind } from '../characters'
import type { Figure, StudioHost } from '../host'
import type { Character } from '../livliv/about'
import type { LivLivSource } from '../livliv/useLivLiv'
import type { Items } from '../menuItems'
import type { Bench, BenchState } from './bench'
import type { Film, Segment, Words } from './document'
import type { Known } from './MediaPanel'
import type { Who } from './cast'
import { useEffect, useRef, useState } from 'react'
import { CharacterTerms, Terms } from '../CharacterTerms'
import { Button, Field, IconButton, Link, Segments } from '../controls'
import { copy } from '../copy'
import { current } from '../host'
import { Icon } from '../Icon'
import { KINDS, MAKERS } from '../characters'
import { menuUnder } from '../Menu'
import { LINE } from '../menuItems'
import { characterKey } from '../livliv/about'
import { MissingMarket, ReplaceNotice } from '../livliv/MissingMarket'
import { GoneNote, LivLivNotes, localChoices, Shelves, UpdateButton } from '../livliv/Shelves'
import { TogglesPanel } from '../livliv/TogglesPanel'
import { PlayerMark } from '../PlayerMark'
import { portraitOf } from '../portraits'
import { callOf, everyone, figureOf, filmOf, idOf, wholeFilm } from './cast'
import { words } from './copy'
import { LANGUAGES, MOST_CAST } from './document'
import { readingsOf, unreadIn } from './hearing'
import { LinesField } from './LinesPanel'
import { perMinute, pulseOf, usualGap } from './pulse'
import { readText } from './readText'
import { SceneField } from './ScenePanel'
import { languageOf, linesOf } from './speech'

/** The figures a film can be made with. */
const figuresOf = ({ figures }: Known) => figures.filter(({ aside }) => !aside)

/** What can be done with others' characters: put one in, open the file of another, take one off this computer. */
export interface Characters {
  all: readonly Character[]
  /** `add`: beside those who are in it. */
  onCharacter: (character: Character, add?: boolean) => void
  /** Opens a file of `kind`. */
  onOpen: (kind: Kind, add?: boolean) => void
  /** Shows where our own are opened. */
  onOurs: () => void
  onRemove: (character: Character) => void
  livliv: LivLivSource
}

/** Asked once one is to be opened: whose, as each is in a file of its own, and ours are opened elsewhere. */
const whose = ({ onOpen, onOurs }: Characters): Items => [
  ...KINDS.map(kind => ({ name: words.characterHere(MAKERS[kind].ending), mark: <PlayerMark of={kind} />, run: () => onOpen(kind) })),
  LINE,
  { name: words.packageThere, mark: <PlayerMark of="ours" />, run: onOurs },
]

/** The figures there are to choose from; `characters` too, where one can be used. By whose player draws them, ours first. */
export function Figures({ known, characters, chosen, disabled, onFigure }: { known: Known, characters: Characters | null, chosen: string | undefined, disabled: boolean, onFigure: (figure: Figure) => void }) {
  const all = figuresOf(known)
  return (
    <>
    {all.length === 0 && !characters?.all.length && <p className="hint">{words.noFigures}</p>}
    <div className="by-player">
      {all.length > 0 && (
        <section>
          <h3><PlayerMark of="ours" /></h3>
          <ul className="choices" aria-label="Charamove">
            {all.map(figure => {
              const picture = portraitOf(current(figure))
              return (
                <li key={figure.key}>
                  <button type="button" className="row" aria-pressed={figure.key === chosen} disabled={disabled} onClick={() => onFigure(figure)}>
                    <span className="portrait" style={picture ? { backgroundImage: `url(${picture})` } : undefined} aria-hidden>{!picture && <Icon name="body" />}</span>
                    <span className="name">{figure.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {characters && KINDS.map(kind => {
        const theirs = characters.all.filter(character => (character.kind ?? 'livliv') === kind)
        const isLivLiv = kind === 'livliv'
        const shown = isLivLiv ? localChoices(theirs, chosen) : theirs
        if (shown.length === 0 && !isLivLiv) return null
        const list = shown.length > 0 && (
          <ul className="choices" aria-label={isLivLiv ? words.livlivLocal : MAKERS[kind].name}>
            {shown.map(character => {
              const { hash, about: { name }, portrait, from } = character
              const key = characterKey(character)
              return (
                <li key={hash} className="with-remove">
                  <button type="button" className="row" aria-pressed={key === chosen} disabled={disabled} onClick={() => characters.onCharacter(character)}>
                    <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden>{!portrait && <Icon name="body" />}</span>
                    <span className="name">{name}<GoneNote livliv={characters.livliv} from={from} /></span>
                  </button>
                  {key !== chosen && <IconButton icon="close" name={words.removeCharacter(name)} disabled={disabled} onClick={() => characters.onRemove(character)} />}
                </li>
              )
            })}
          </ul>
        )
        return (
          <section key={kind} className={isLivLiv ? 'shelves' : undefined}>
            <h3><PlayerMark of={kind} /></h3>
            {isLivLiv ? <Shelves livliv={characters.livliv} here={list} local={theirs} chosen={chosen} disabled={disabled} onCharacter={characters.onCharacter} /> : list}
          </section>
        )
      })}
    </div>
    {characters && <Button disabled={disabled} onClick={event => menuUnder(event, whose(characters))}>{words.openCharacter}</Button>}
    </>
  )
}

/** How much she moves: a little, as usual, a lot. */
const LIVELY = [0.3, 1, 1.8] as const

/** What the film that is open is made of. `last`: the line of dialogue that was looked at last. */
export function Source({ last, onChoose, onVoices, onTable, host, bench, state, film, known, characters, taking, onPut, onFigure, onJoin, onLeave, onDraft, onFit, onError }: { last: string | null, onChoose: (id: string) => void, onVoices: (folder: boolean) => void, onTable: (table: string) => boolean, host: StudioHost, bench: Bench, state: BenchState, film: Film, known: Known, characters: Characters | null, taking: boolean, onPut: (role: 'voice' | 'backing' | 'effect' | 'picture' | 'performance') => void, onFigure: (figure: Figure) => void, /** Puts one more in the film. */ onJoin: (figure: Figure) => void, onLeave: (who: Who) => void, onDraft: (settings: Film['draft']) => void, onFit: (who: Who) => void, onError: (error: unknown) => void }) {
  const [picking, setPicking] = useState<'swap' | 'add' | null>(null)
  const all = figuresOf(known)
  const { who } = bench
  const cast = everyone(wholeFilm(film))
  const own = film.figure && all.find(({ key }) => key === film.figure!.key)
  const newer = own && current(own) !== film.figure!.package
  const character = film.figure?.kind ? state.characters.find(({ hash }) => hash === film.figure!.package) : undefined
  const made = film.figure && state.her?.package === film.figure.package ? state.her.made : null
  const pictureOf = (figure: Film['figure']) => figure && (state.characters.find(({ hash }) => figure.kind && hash === figure.package)?.portrait ?? portraitOf(figure.package))
  const portrait = pictureOf(film.figure)
  const choosing = picking !== null || film.figure === null
  const drafted = film.segments.some(({ row, source }) => row === 'her' && source === 'auto')
  const voice = film.segments.find(({ kind }) => kind === 'voice')
  const pulse = pulseOf(film)
  const settings = film.draft ?? { lively: 1, take: 0 }
  /** An AI may have asked for something between. */
  const level = String(LIVELY.reduce((near, each) => (Math.abs(each - settings.lively) < Math.abs(near - settings.lively) ? each : near)))
  /** Nothing to move her by, or it is being listened to. */
  const waits = state.hearing || (!voice && !film.words && !pulse)
  const missing = (segment: Segment | undefined) => segment?.media !== undefined && state.missing.includes(segment.media)
  /** Whether another put in goes in its place: a voice that is another's stays. */
  const owned = (segment: Segment | undefined) => segment !== undefined && (segment.kind !== 'voice' || segment.who === who)
  const sound = (role: 'voice' | 'backing'): ReactNode => {
    const segment = film.segments.find(({ kind }) => kind === role)
    const media = segment && film.media[segment.media!]
    return (
      <Field name={words[role]} aside={<Link name={copy.setTo(words[role], owned(segment) ? words.swap : words.put)} onClick={() => onPut(role)}>{owned(segment) ? words.swap : words.put}</Link>}>
        {segment && media
          ? (
              <div className={missing(segment) ? 'file bad' : 'file'}>
                <Icon name={role === 'voice' ? 'voice' : 'music'} size={16} />
                <span title={media.name}>{media.name}</span>
                {(role === 'backing' || segment.who === who) && <IconButton icon="close" name={words.takeOff} onClick={() => bench.perform([{ do: 'remove', id: segment.id }], 'remove')} />}
              </div>
            )
          : <p className="hint">{words[`${role}How`]}</p>}
        {role === 'voice' && segment && segment.who !== who && <p className="hint">{words.sharedVoice}</p>}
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
      <Button main={!drafted && film.figure !== null && (voice !== undefined || pulse !== null)} busy={state.hearing} disabled={waits} tip={film.action?.lines ? undefined : words.draftHow} tipAt="above" onClick={() => onDraft(drafted ? { ...settings, take: settings.take + 1 } : settings)}>{state.going ? words.goingOn(state.going.at, state.going.of) : state.hearing ? words.fitting : drafted ? words.another : words.draft}</Button>
    </div>
  )
  /** What a face did in a video. */
  const performance = film.figure !== null && (
    <Field name={words.rows.performance} aside={<Link name={words.addPerformance} disabled={state.reading !== null} onClick={() => onPut('performance')}>{words.put}</Link>}>
      {state.reading ? (
        <div className="file">
          <Icon name="performance" size={16} />
          <span role="status">{words.readingFace(Math.floor(state.reading.share * 100))}</span>
          <IconButton icon="close" name={words.stop} onClick={state.reading.stop} />
        </div>
      ) : <p className="hint">{words.performanceHow}</p>}
    </Field>
  )
  return (
    <div className="made">
      {/* With nothing in the film yet she is chosen on the stage. */}
      {(film.figure !== null || film.segments.length > 0) && <Field name={cast.length > 1 ? words.cast : words.her} aside={picking ? <Link onClick={() => setPicking(null)}>{copy.close}</Link> : film.figure && !choosing ? <Link onClick={() => setPicking('swap')}>{words.swap}</Link> : undefined}>
        {!choosing && cast.length > 1 && (
          <>
            <ul className="cast">
              {cast.map(each => {
                const figure = figureOf(wholeFilm(film), each)!
                const picture = pictureOf(figure)
                const name = callOf(wholeFilm(film), each)
                return (
                  <li key={idOf(each)} className="with-remove">
                    <button type="button" className="row" aria-pressed={each === who} onClick={() => bench.workOn(each)}>
                      <span className="portrait" style={picture ? { backgroundImage: `url(${picture})` } : undefined} aria-hidden>{!picture && <Icon name="body" />}</span>
                      <span className="name">
                        {name}
                        {each === who && newer && <small>{words.newer}</small>}
                        {characters && <LivLivNotes livliv={characters.livliv} bench={bench} figure={figure} />}
                      </span>
                    </button>
                    <IconButton icon="close" name={words.leaveCast(name)} onClick={() => onLeave(each)} />
                  </li>
                )
              })}
            </ul>
            <p className="hint">{words.castHow}</p>
          </>
        )}
        {!choosing && cast.length < 2 && (
          <div className="row still">
            <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
            <span className="name">
              {(own ?? film.figure!).name}
              {newer && <small>{words.newer}</small>}
              {characters && <LivLivNotes livliv={characters.livliv} bench={bench} figure={film.figure} />}
            </span>
          </div>
        )}
        {!choosing && character && <Terms about={character.about} compact />}
        {!choosing && made && <CharacterTerms about={made.about} whole={made.terms} />}
        {!choosing && film.figure && <TogglesPanel key={`${film.id} ${idOf(who)} ${film.figure.package}`} bench={bench} film={film} disabled={taking} />}
        {!choosing && newer && <Button disabled={taking} onClick={() => onFigure(own)}>{words.takeNewer}</Button>}
        {!choosing && characters && <UpdateButton livliv={characters.livliv} bench={bench} figure={film.figure} disabled={taking} onCharacter={characters.onCharacter} />}
        {characters && <ReplaceNotice livliv={characters.livliv} disabled={taking} onReplaced={() => setPicking(null)} />}
        {!choosing && characters && <MissingMarket livliv={characters.livliv} bench={bench} film={film} disabled={taking} />}
        {!choosing && film.action === undefined && cast.length < MOST_CAST && <Button disabled={taking} onClick={() => setPicking('add')}>{words.addCast}</Button>}
        {choosing && <Figures known={known} characters={characters && { ...characters, onCharacter: character => { setPicking(null); characters.onCharacter(character, picking === 'add') }, onOpen: kind => characters.onOpen(kind, picking === 'add'), livliv: { ...characters.livliv, onImport: req => { if (!req.update) setPicking(null); characters.livliv.onImport(req, picking === 'add') } } }} chosen={picking === 'add' ? undefined : film.figure?.key} disabled={taking} onFigure={figure => { setPicking(null); if (picking === 'add') onJoin(figure); else onFigure(figure) }} />}
      </Field>}
      {film.action === undefined && <>
      {sound('voice')}
      <SaidField key={`${film.id} ${idOf(who)}`} host={host} film={film} onError={onError} onWords={next => { if (bench.film?.id === film.id && (who === undefined || everyone(bench.film).includes(who))) bench.perform([{ do: 'film', set: { words: next } }], 'words', { key: `words ${idOf(who)}`, who }) }} onDone={() => {
        if (bench.film?.id !== film.id || !everyone(bench.film).includes(who)) return
        const { words } = filmOf(bench.film, who)
        // Shaped by the words at once, where there is a voice to shape by them, or they have times.
        if (film.segments.some(({ kind }) => kind === 'voice') || (words && linesOf(words.text).some(({ at }) => at !== undefined))) onFit(who)
      }} />
      {making}
      {performance}
      {sound('backing')}
      <Field name={words.effect} aside={<Link name={copy.setTo(words.effect, words.put)} onClick={() => onPut('effect')}>{words.put}</Link>}><p className="hint">{words.effectHow}</p></Field>
      <Field name={words.picture} aside={<Link name={words.addPicture} onClick={() => onPut('picture')}>{words.put}</Link>}><p className="hint">{words.pictureHow}</p></Field>
      <SceneField bench={bench} onChoose={onChoose} onError={onError} />
      </>}
      {film.action?.lines && <LinesField bench={bench} state={state} film={film} last={last} onChoose={onChoose} onVoices={onVoices} onTable={onTable} onFit={() => onFit(who)} onError={onError}>{voice && making}{voice && performance}</LinesField>}
      {film.action && !film.action.lines && performance}
    </div>
  )
}

/** How long (ms) after the last letter the words are kept. */
const TYPED_AFTER = 400

/** The words, and how they are read: kept as they are typed, the mouth fitted to them (`onDone`) once they are left. */
function SaidField({ host, film, onWords, onDone, onError }: { host: StudioHost, film: Film, onWords: (words: Words | null) => void, onDone: () => void, onError: (error: unknown) => void }) {
  const [text, setText] = useState(film.words?.text ?? '')
  const [known, setKnown] = useState<{ words: Words, lines: string[] } | null>(null)
  /** Until others are read, what was read before is still shown; nothing is said of it. */
  const read = known?.lines ?? null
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
    // Not looked at, they are read all the same: what has no reading is said.
    if (!film.words || !(reading || ['ja', 'ko'].includes(film.words.language))) return setKnown(null)
    let stale = false
    readingsOf(host, film.words).then(lines => { if (!stale) setKnown({ words: film.words!, lines }) }, error => { if (reading) onError(error) })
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
  /** It is typed in: gone meanwhile, for another is worked on, what was typed is done with as when it is left. */
  const typing = useRef(false)
  const left = useRef(onDone)
  left.current = onDone
  useEffect(() => () => {
    if (pending.current !== null) latest.current(pending.current)
    if (typing.current && kept.current !== before.current) left.current()
  }, [])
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
  const unread = known && known.words === film.words ? unreadIn(linesOf(known.words.text).map(({ text }) => text), known.lines, known.words) : []
  return (
    <Field name={words.words} aside={readable ? <Link expanded={reading} onClick={() => setReading(!reading)}>{words.reading}</Link> : text === '' ? <Link onClick={() => file.current?.click()}>{words.fromFile}</Link> : undefined}>
      <input ref={file} type="file" accept=".txt,.lrc,.srt,.vtt" hidden onChange={event => {
        const [chosen] = event.currentTarget.files ?? []
        event.currentTarget.value = ''
        if (chosen) void readText(chosen).then(read => { keep(read); setText(read); onDone() }, onError)
      }} />
      <textarea className="input words" rows={text === '' ? 3 : 4} placeholder={words.wordsPlace} aria-label={words.words} value={text} onChange={event => type(event.target.value)} onFocus={() => { before.current = text; typing.current = true }} onBlur={() => { typing.current = false; keep(text); if (text !== before.current) onDone() }} />
      {film.words && (
        <Segments name={words.wordsLanguage} value={film.words.language} choices={LANGUAGES.map(language => ({ value: language, name: words.languages[language] }))} onPick={language => change({ ...film.words!, language })} />
      )}
      {unread.length > 0 && <p className="hint" role="status">{words.unread(unread.length, unread[0])}</p>}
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
