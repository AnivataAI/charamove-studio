// Lines of dialogue: their voices and what is said in each, or of the one chosen; both at the right.

import type { ReactNode } from 'react'
import type { Bench, BenchState } from './bench'
import type { Film, Segment } from './document'
import { useEffect, useRef, useState } from 'react'
import { Button, Field, IconButton, Link, Segments } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { Sheet } from '../Sheet'
import { clock, words } from './copy'
import { readLines, unreadIn } from './hearing'
import { endOf, LANGUAGES } from './document'
import { linesIn, withoutLine } from './lines'
import { sayLine } from './lineWork'
import { readText } from './readText'
import { Rows } from '../motion'

export function LinesField({ bench, state, film, last, onChoose, onVoices, onTable, onFit, onError, children }: {
  bench: Bench
  state: BenchState
  film: Film
  /** The line looked at last: the list comes back to it. */
  last: string | null
  onChoose: (id: string) => void
  onVoices: (folder: boolean) => void
  onTable: (table: string) => boolean
  onFit: () => void
  onError: (error: unknown) => void
  /** What she is drafted by. */
  children: ReactNode
}) {
  const [table, setTable] = useState(false)
  const lines = linesIn(film)
  const own = film.action!.lines!
  const busy = state.going !== null
  const list = useRef<HTMLUListElement>(null)
  // While a line is chosen it is shown in place of the list, which begins anew after it.
  useEffect(() => {
    const all = list.current, row = all?.querySelector('[data-last]')
    // Only the list is moved, not the panel it is in.
    if (all && row) all.scrollTop += row.getBoundingClientRect().top - all.getBoundingClientRect().top - all.clientHeight / 2
  }, [])
  return (
    <>
      <Field name={words.lineVoices} aside={lines.length > 0 ? words.linesCount(lines.length, clock(lines.reduce((sum, { duration }) => sum + duration, 0))) : undefined}>
        {lines.length === 0
          ? <p className="hint">{words.linesHow}</p>
          : (
              <Rows className="captions lines" ref={list}>
                {lines.map(line => (
                  <li key={line.id}>
                    <button type="button" className={state.missing.includes(line.media!) ? 'row bad' : 'row'} data-last={line.id === last || undefined} onClick={() => { bench.seek(line.start); onChoose(line.id) }}>
                      <span className="name">{line.name}<small>{line.text ?? words.noText}</small></span>
                      <time>{line.duration.toFixed(1)}</time>
                    </button>
                  </li>
                ))}
              </Rows>
            )}
        <div className="pair">
          <Button wide main={lines.length === 0 && film.figure !== null} busy={busy} disabled={busy} onClick={() => onVoices(false)}>{state.going ? words.goingOn(state.going.at, state.going.of) : words.putFiles}</Button>
          <Button wide disabled={busy} onClick={() => onVoices(true)}>{words.putFolder}</Button>
        </div>
      </Field>
      {lines.length > 0 && (
        <Field name={words.lineTexts} aside={<Link disabled={busy} onClick={() => setTable(true)}>{words.pasteTable}</Link>}>
          <Segments
            name={words.wordsLanguage}
            value={own.language}
            choices={LANGUAGES.map(language => ({ value: language, name: words.languages[language] }))}
            onPick={language => {
              if (language === own.language) return
              try {
                bench.perform([{ do: 'film', set: { action: { ...film.action!, lines: { ...own, language } } } }], 'words')
                if (lines.some(({ text }) => text)) onFit()
              } catch (error) {
                onError(error)
              }
            }}
          />
        </Field>
      )}
      {children}
      {table && <TableSheet onTake={text => { if (onTable(text)) setTable(false) }} onClose={() => setTable(false)} onError={onError} />}
    </>
  )
}

function TableSheet({ onTake, onClose, onError }: { onTake: (text: string) => void, onClose: () => void, onError: (error: unknown) => void }) {
  const [text, setText] = useState('')
  const file = useRef<HTMLInputElement>(null)
  return (
    <Sheet title={words.table} aside={<Link onClick={() => file.current?.click()}>{words.fromFile}</Link>} onClose={onClose}>
      <div className="along">
        <p className="hint">{words.tableHow}</p>
        <input ref={file} type="file" accept=".txt,.csv,.tsv" hidden onChange={event => {
          const [chosen] = event.currentTarget.files ?? []
          event.currentTarget.value = ''
          if (chosen) void readText(chosen).then(setText, onError)
        }} />
        <textarea data-first className="input words table" rows={12} placeholder={words.tableExample} aria-label={words.table} value={text} onChange={event => setText(event.target.value)} />
        <Button main disabled={text.trim() === ''} onClick={() => onTake(text)}>{words.takeTable}</Button>
      </div>
    </Sheet>
  )
}

/** The line that is chosen: what is said in it and how that is read. `onFit`: has its mouth go by that. */
export function LineChosen({ bench, state, film, line, onFit, onChoose, onError }: { bench: Bench, state: BenchState, film: Film, line: Segment, onFit: (id: string) => void, onChoose: (id: string | null) => void, onError: (error: unknown) => void }) {
  const [text, setText] = useState(line.text ?? '')
  const [read, setRead] = useState<string | null>(null)
  const own = film.action!.lines!
  // Said otherwise elsewhere: from a table, by undoing, or by an agent.
  useEffect(() => setText(line.text ?? ''), [line.text])
  const readable = line.text !== undefined && own.language !== 'en'
  useEffect(() => {
    if (!readable) return setRead(null)
    let stale = false
    readLines(bench.host, [line.text!], own).then(([one]) => { if (!stale) setRead(one) }, onError)
    return () => { stale = true }
  }, [bench, line.text, own, readable, onError])
  const say = (said: string) => {
    if (bench.film?.id !== film.id) return
    try {
      if (sayLine(bench, line.id, said)) onFit(line.id)
    } catch (error) {
      onError(error)
    }
  }
  const latest = useRef({ text, say })
  latest.current = { text, say }
  // Closed while it was typed in: it is taken all the same.
  useEffect(() => () => latest.current.say(latest.current.text), [])
  const readAs = (said: string) => {
    if (said === read) return
    const { [line.text!]: _, ...others } = own.readings ?? {}
    bench.perform([{ do: 'film', set: { action: { ...film.action!, lines: { ...own, readings: said === '' ? others : { ...others, [line.text!]: said } } } } }], 'words')
    onFit(line.id)
  }
  const lines = linesIn(film)
  const index = lines.findIndex(({ id }) => id === line.id)
  const go = (by: number) => {
    const next = lines[index + by]
    bench.seek(next.start)
    onChoose(next.id)
  }
  return (
    <>
      <header>
        <div>
          <Icon name="voice" size={18} />
          <h2 title={film.media[line.media!]?.name}>{line.name}</h2>
          <IconButton icon={state.playing ? 'pause' : 'play'} name={state.playing ? words.pause : words.playLine} onClick={() => {
            if (state.playing) return bench.pause()
            bench.seek(line.start)
            bench.play(endOf(line)).catch(onError)
          }} />
          <IconButton icon="close" name={copy.close} command="leave" onClick={() => onChoose(null)} />
        </div>
      </header>
      <div className="panel-body">
        {state.missing.includes(line.media!) && <p className="hint bad">{words.missing}</p>}
        <Field name={words.lineText} aside={words.lineTextHow}>
          <textarea className="input words" rows={3} aria-label={words.lineText} value={text} onChange={event => setText(event.target.value)} onBlur={() => say(text)} />
        </Field>
        {readable && read !== null && (
          <Field name={words.reading} aside={words.readingHow}>
            {unreadIn([line.text!], [read], own).map(text => <p key={text} className="hint" role="status">{words.unread(1, text)}</p>)}
            <textarea className="input words short" rows={2} aria-label={words.reading} key={read} defaultValue={read} onBlur={event => readAs(event.currentTarget.value.replace(/\s*\n\s*/g, ' ').trim())} />
          </Field>
        )}
        <p className="hint">{words.lineAgain}</p>
      </div>
      <footer>
        <Button wide disabled={index <= 0} onClick={() => go(-1)}>{words.lineBefore}</Button>
        <Button wide disabled={index >= lines.length - 1} onClick={() => go(1)}>{words.lineAfter}</Button>
        <Button wide command="remove" tipAt="above" tip={words.remove} onClick={() => {
          onChoose(null)
          try {
            bench.perform(withoutLine(film, line), 'remove')
          } catch (error) {
            onError(error)
          }
        }}>{words.remove}</Button>
      </footer>
    </>
  )
}
