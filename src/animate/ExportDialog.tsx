// What the film is written as, asked for before it is: a film's size, frames, bits and sound for this once; of an
// action what a game gets of it, which stays with the action. Where to is asked for last.

import type { Bench, BenchState } from './bench'
import type { Step } from './commands'
import type { Film } from './document'
import type { Act } from './Inspector'
import type { Pictures, Quality, Stretch, Written } from './written'
import { useEffect, useMemo, useState } from 'react'
import { Button, Field, Segments } from '../controls'
import { copy } from '../copy'
import { Sheet } from '../Sheet'
import { Along, readyNameOf, widthsFor } from './ActionPanel'
import { words } from './copy'
import { WRITTEN } from './document'
import { framesOf } from './exportFrames'
import { BESIDE, cellsOf, sheetsOf } from './exportPictures'
import { frameOf, readyAction } from './readyActions'
import { Seconds } from './Seconds'
import { fitting, RATES } from './sheet'
import { EVERY, megabytesOf, QUALITIES, ratesFor, sidesFor, sizedTo } from './written'

const choicesOf = (all: readonly number[], name: (each: number) => string = String) => all.map(each => ({ value: String(each), name: name(each) }))
const sideName = (side: number) => (side === 2160 ? '4K' : `${side}p`)

export function ExportDialog({ bench, state, film, act, as, span, onAs, onExport, onSave, onClose }: {
  bench: Bench
  state: BenchState
  film: Film
  act: Act
  as: Written
  /** What is chosen of its time: it is that which is written, until it is said otherwise. */
  span: Stretch | null
  onAs: (change: Partial<Written>) => void
  onExport: (name: string, of: { pictures?: Pictures, part?: Stretch, alone?: boolean }) => void
  /** Writes the film itself as a file, to be opened again. */
  onSave: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(film.name)
  const [picking, setPicking] = useState(false)
  const { action } = film
  const [chosen, setWhat] = useState<What>('film')
  // Its sounds may be taken out while this is open.
  const what = chosen === 'sound' && !hasSound(film) ? 'film' : chosen
  const [asked, setAsked] = useState<{ from: number, to: number | null, every: number }>({ from: span?.from ?? 0, to: span?.to ?? null, every: 3 })
  // To the end, however long the film gets meanwhile, until it is said otherwise.
  const sheet = { ...asked, to: Math.min(film.seconds, asked.to ?? film.seconds) }
  const cells = what === 'sheet' || what === 'cuts' ? cellsOf(film, { what, ...sheet }, as.fps).length : null
  const pictures: Pictures | undefined = what === 'picture' ? { what, at: bench.time } : what === 'sheet' ? { what, ...sheet } : what === 'cuts' ? { what } : undefined
  const alone = what === 'sound'
  const part = (what === 'film' || alone) && !action && (sheet.from > 0 || sheet.to < film.seconds) ? { from: sheet.from, to: sheet.to } : undefined
  const empty = cells === 0 || (part !== undefined && part.to <= part.from)
  const go = () => { if (what === 'file') onSave(); else if (!empty) onExport(name.trim() || film.name, action ? {} : { pictures, part, alone }) }
  const set = (change: Extract<Step, { do: 'film' }>['set'], what: string) => act([{ do: 'film', set: change }], 'film', `film ${what}`)
  return (
    <>
      <Sheet title={copy.exportTitle(film.name)} onClose={onClose} onEnter={go}>
        <div className="export-film">
          {what !== 'file' && <Field name={action ? words.folderName : words.fileName}>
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
          </Field>}
          {action
            ? <ForAGame bench={bench} state={state} film={film} set={set} onPick={() => setPicking(true)} />
            : (
                <>
                  <Field name={words.writes}>
                    <Segments<What> name={words.writes} value={what} choices={WHATS.filter(each => each !== 'sound' || hasSound(film)).map(each => ({ value: each, name: words.exportWhats[each] }))} onPick={setWhat} />
                  </Field>
                  {(what === 'film' || alone || what === 'sheet') && (
                    <div className="pair">
                      <Seconds name={words.from} value={sheet.from} min={0} max={sheet.to} onChange={from => setAsked({ ...asked, from })} />
                      <Seconds name={words.until} value={sheet.to} min={sheet.from} max={film.seconds} onChange={to => setAsked({ ...asked, to })} />
                    </div>
                  )}
                  {(what === 'film' || what === 'picture') && <AsAFilm film={part ? { ...film, seconds: Math.max(0, part.to - part.from) } : film} as={as} still={what === 'picture'} onAs={onAs} />}
                  {what === 'sheet' && (
                    <Field name={words.everyFrames} aside={words.sheetsAre(cells!, sheetsOf(cells!))}>
                      <Segments name={words.everyFrames} value={String(sheet.every)} choices={choicesOf(EVERY)} onPick={every => setAsked({ ...asked, every: Number(every) })} />
                    </Field>
                  )}
                  {what === 'file' && <p className="hint">{words.filmFile}</p>}
                  {what === 'cuts' && <p className="hint">{cells === 0 ? words.noCuts : words.cutsAre(cells! / (2 * BESIDE), BESIDE)}</p>}
                </>
              )}
        </div>
        <div className="actions">
          <Button quiet onClick={onClose}>{copy.cancel}</Button>
          <Button main enter disabled={empty} onClick={go}>{copy.exportChoose}</Button>
        </div>
      </Sheet>
      {/* Beside it, not in it: what is pressed there is no answer here. */}
      {picking && action && <Along bench={bench} film={film} onSet={names => set({ action: { ...action, with: names } }, 'with')} onClose={() => setPicking(false)} />}
    </>
  )
}

/** What of a film is written. */
const WHATS = ['film', 'sound', 'picture', 'sheet', 'cuts', 'file'] as const
type What = (typeof WHATS)[number]

const hasSound = (film: Film) => film.segments.some(({ row }) => row === 'sound')

function AsAFilm({ film, as, still, onAs }: { film: Film, as: Written, still: boolean, onAs: (change: Partial<Written>) => void }) {
  const size = sizedTo(film.frame, as.side)
  const heard = hasSound(film)
  return (
    <>
      <Field name={words.clarity} aside={`${size.width} × ${size.height}`}>
        <Segments name={words.clarity} value={String(as.side)} choices={choicesOf(sidesFor(film.frame), sideName)} onPick={side => onAs({ side: Number(side) })} />
      </Field>
      {!still && <Field name={words.fps} aside={as.fps === film.frame.fps ? undefined : words.filmFps(film.frame.fps)}>
        <Segments name={words.fps} value={String(as.fps)} choices={choicesOf(ratesFor(film.frame))} onPick={fps => onAs({ fps: Number(fps) })} />
      </Field>}
      {!still && <Field name={words.quality} aside={words.atMost(Math.max(1, Math.ceil(megabytesOf(film, { ...as, sound: as.sound && heard }))))}>
        <Segments<Quality> name={words.quality} value={as.quality} choices={QUALITIES.map(each => ({ value: each, name: words.qualities[each] }))} onPick={quality => onAs({ quality })} />
      </Field>}
      {heard && !still && (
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
    const fps = bench.rateAs(film, sheet)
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
