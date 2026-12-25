// What the film is written as, asked for before it is: a film's size, frames, bits and sound for this once; of an
// action what a game gets of it, which stays with the action. Where to is asked for last.

import type { Bench, BenchState } from './bench'
import type { Step } from './commands'
import type { Film } from './document'
import type { Act } from './Inspector'
import type { Quality, Written } from './written'
import { useEffect, useMemo, useState } from 'react'
import { Button, Field, Segments } from '../controls'
import { copy } from '../copy'
import { Sheet } from '../Sheet'
import { Along, RATES, readyNameOf, widthsFor } from './ActionPanel'
import { words } from './copy'
import { WRITTEN, wrongAction } from './document'
import { framesOf } from './exportFrames'
import { frameOf, readyAction } from './readyActions'
import { fitting, rateFor } from './sheet'
import { megabytesOf, QUALITIES, ratesFor, sidesFor, sizedTo } from './written'

const choicesOf = (all: readonly number[], name: (each: number) => string = String) => all.map(each => ({ value: String(each), name: name(each) }))
const sideName = (side: number) => (side === 2160 ? '4K' : `${side}p`)

export function ExportDialog({ bench, state, film, act, as, onAs, onExport, onClose }: {
  bench: Bench
  state: BenchState
  film: Film
  act: Act
  as: Written
  onAs: (change: Partial<Written>) => void
  onExport: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState(film.name)
  const [picking, setPicking] = useState(false)
  const { action } = film
  const go = () => onExport(name.trim() || film.name)
  const set = (change: Extract<Step, { do: 'film' }>['set'], what: string) => act([{ do: 'film', set: change }], 'film', `film ${what}`)
  return (
    <>
      <Sheet title={copy.exportTitle(film.name)} onClose={onClose} onEnter={go}>
        <div className="export-film">
          <Field name={action ? words.folderName : words.fileName}>
            <input
              className="input"
              aria-label={action ? words.folderName : words.fileName}
              spellCheck={false}
              maxLength={100}
              value={name}
              onChange={event => setName(event.target.value)}
              // Return while a word is being chosen in an input method is the input method's.
              onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) go() }}
            />
          </Field>
          {action
            ? <ForAGame bench={bench} state={state} film={film} set={set} onPick={() => setPicking(true)} />
            : <AsAFilm film={film} as={as} onAs={onAs} />}
        </div>
        <div className="actions">
          <Button quiet onClick={onClose}>{copy.cancel}</Button>
          <Button main enter onClick={go}>{copy.exportChoose}</Button>
        </div>
      </Sheet>
      {/* Beside it, not in it: what is pressed there is no answer here. */}
      {picking && action && <Along bench={bench} film={film} onSet={names => set({ action: { ...action, with: names } }, 'with')} onClose={() => setPicking(false)} />}
    </>
  )
}

function AsAFilm({ film, as, onAs }: { film: Film, as: Written, onAs: (change: Partial<Written>) => void }) {
  const size = sizedTo(film.frame, as.side)
  const heard = film.segments.some(({ row }) => row === 'sound')
  return (
    <>
      <Field name={words.clarity} aside={`${size.width} × ${size.height}`}>
        <Segments name={words.clarity} value={String(as.side)} choices={choicesOf(sidesFor(film.frame), sideName)} onPick={side => onAs({ side: Number(side) })} />
      </Field>
      <Field name={words.fps}>
        <Segments name={words.fps} value={String(as.fps)} choices={choicesOf(ratesFor(film.frame))} onPick={fps => onAs({ fps: Number(fps) })} />
      </Field>
      <Field name={words.quality} aside={words.atMost(Math.max(1, Math.ceil(megabytesOf(film, { ...as, sound: as.sound && heard }))))}>
        <Segments<Quality> name={words.quality} value={as.quality} choices={QUALITIES.map(each => ({ value: each, name: words.qualities[each] }))} onPick={quality => onAs({ quality })} />
      </Field>
      {heard && (
        <label className="labelled">
          <input type="checkbox" className="check" checked={as.sound} onChange={event => onAs({ sound: event.target.checked })} />
          <span>{words.withSound}</span>
        </label>
      )}
    </>
  )
}

function ForAGame({ bench, state, film, set, onPick }: { bench: Bench, state: BenchState, film: Film, set: (change: Extract<Step, { do: 'film' }>['set'], what: string) => void, onPick: () => void }) {
  const { frame } = film
  const action = film.action!
  const { lines } = action
  const names = action.with ?? []
  /** The most frames that one of those to go with it has. */
  const [longest, setLongest] = useState(0)
  useEffect(() => {
    let here = true
    // One that is gone is told of by the export.
    void bench.besides(film).then(all => { if (here) setLongest(Math.max(0, ...all.map(framesOf))) }, () => { if (here) setLongest(0) })
    return () => { here = false }
  }, [bench, film.id, film.action!.with, film.frame.fps])
  /** About how wide they would be on a sheet. */
  const wide = useMemo(
    () => (film.action!.sheet ? fitting(film.frame, [{ count: Math.max(framesOf(film), longest), box: bench.room(film) }]).width : film.frame.width),
    [bench, film, longest, state.her],
  )
  const writeAs = (sheet: boolean) => {
    if (sheet === (action.sheet ?? false)) return
    const was = bench.wasFrames
    const back = was?.id === film.id && was.made === frame.fps && !wrongAction({ ...film, frame: { ...frame, fps: was.fps } }) ? was.fps : frame.fps
    const fps = sheet ? rateFor(bench.room(film), film.seconds, RATES, frame.fps) : back
    bench.wasFrames = sheet ? { id: film.id, fps: frame.fps, made: fps } : null
    set({ action: { ...action, sheet }, ...(fps === frame.fps ? {} : { frame: { ...frame, fps } }) }, 'sheet')
  }
  return (
    <>
      {lines
        ? (
            <Field name={words.writes}>
              <Segments name={words.writes} value={lines.writes} choices={WRITTEN.map(each => ({ value: each, name: words.lineWritings[each] }))} onPick={writes => { if (writes !== lines.writes) set({ action: { ...action, lines: { ...lines, writes } } }, 'writes') }} />
              <p className="hint">{words.lineWritingsHow[lines.writes]}</p>
            </Field>
          )
        : (
            <Field name={words.writes}>
              <Segments name={words.writes} value={action.sheet ? 'sheet' : 'frames'} choices={(['frames', 'sheet'] as const).map(each => ({ value: each, name: words.writings[each] }))} onPick={each => writeAs(each === 'sheet')} />
              <p className="hint">{words.writingsHow[action.sheet ? 'sheet' : 'frames']}</p>
            </Field>
          )}
      {action.sheet && !lines && (
        <Field name={words.along} aside={<button type="button" className="link" onClick={onPick}>{words.pickActions}</button>}>
          <p className="hint">{names.length === 0 ? words.alone : names.map(name => { const ready = readyAction(name); return ready ? readyNameOf(ready) : state.films.find(({ id }) => id === name)?.name ?? words.gone }).join(words.comma)}</p>
        </Field>
      )}
      <Field name={words.width} aside={`${frame.width} × ${frame.height}`}>
        <Segments name={words.width} value={String(frame.width)} choices={choicesOf(widthsFor(frame.width))} onPick={width => set({ frame: { ...frame, ...frameOf(state.her?.run.size ?? frame, Number(width)) } }, 'frame')} />
        {wide < frame.width && <p className="hint">{words.willShrink(wide)}</p>}
      </Field>
      {lines?.writes !== 'cues' && (
        <Field name={words.fps} aside={lines ? undefined : words.frames(framesOf(film))}>
          <Segments name={words.fps} value={String(frame.fps)} choices={choicesOf(RATES)} onPick={fps => set({ frame: { ...frame, fps: Number(fps) } }, 'fps')} />
        </Field>
      )}
    </>
  )
}
