// What only an action has (document.ts): the ready ones to begin from, at the left, and how it ends,
// how long and how large it is, at the right.

import type { Bench } from './bench'
import type { Step } from './commands'
import type { Film } from './document'
import type { FilmKept } from '../host'
import type { ReadyAction } from './readyActions'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Field, Segments, Slider } from '../controls'
import { Icon } from '../Icon'
import { Sheet } from '../Sheet'
import { kindName, words } from './copy'
import { BREATH, inBreaths, isClip, LONGEST_ACTION, WRITTEN, wrongAction } from './document'
import { framesOf } from './exportFrames'
import { MoveIcon } from './MoveIcon'
import { frameOf, GROUPS, READY_ACTIONS, readyAction, WIDTHS } from './readyActions'
import { Seconds } from './Seconds'
import { fitting, rateFor } from './sheet'

/** The ways she looks as they lie, her face in the middle. */
const AROUND = ['nw', 'n', 'ne', 'w', '', 'e', 'sw', 's', 'se']

const labelOf = ({ group, kind }: ReadyAction): string => (kind === undefined ? (group === 'talk' ? words.talking : words.calm) : kind === 'rest' ? words.still : kindName(kind))
/** What an action begun from it is called. */
export const readyNameOf = (action: ReadyAction): string => words.readyName[action.group](action.kind === undefined ? null : labelOf(action))

export function ReadyActions({ chosen, disabled, onPick }: { chosen: string | undefined, disabled: boolean, onPick: (action: ReadyAction) => void }) {
  return (
    <Field name={words.ready} aside={words.readyHow}>
      <Ready pressed={clip => clip === chosen} disabled={() => disabled} onPick={onPick} />
    </Field>
  )
}

function Ready({ pressed, disabled, onPick }: { pressed: (clip: string) => boolean, disabled: (clip: string) => boolean, onPick: (action: ReadyAction) => void }) {
  const one = (action: ReadyAction) => (
    <button key={action.clip} type="button" aria-pressed={pressed(action.clip)} disabled={disabled(action.clip)} onClick={() => onPick(action)}>
      {action.group !== 'mouth' && (action.kind === undefined ? <Icon name={action.group === 'talk' ? 'mouth' : 'body'} size={18} /> : <MoveIcon part={undefined} kind={action.kind} />)}
      <em>{labelOf(action)}</em>
    </button>
  )
  return (
    <>
      {GROUPS.map(group => {
        const all = READY_ACTIONS.filter(action => action.group === group)
        return (
          <div key={group} className="ready" role="group" aria-label={words.groups[group]}>
            <span>{words.groups[group]}</span>
            {group === 'look'
              ? <div className="moves"><div className="around">{AROUND.map(way => (way ? one(all.find(({ clip }) => clip === `look-${way}`)!) : <i key="middle" />))}</div></div>
              : <div className={group === 'mouth' ? 'moves plain' : 'moves'}>{all.map(one)}</div>}
          </div>
        )
      })}
    </>
  )
}

/** Which others go to the game with this one. */
function Along({ bench, film, onSet, onClose }: { bench: Bench, film: Film, onSet: (names: readonly string[]) => void, onClose: () => void }) {
  const [own, setOwn] = useState<readonly FilmKept[] | null>(null)
  useEffect(() => { bench.others().then(setOwn, error => console.error(error)) }, [bench, film.id])
  const names = film.action!.with ?? []
  const turn = (name: string) => {
    // What is gone goes with the first change, for there is nothing here to take it out by.
    const kept = names.filter(each => own === null || readyAction(each) || own.some(({ id }) => id === each))
    onSet(names.includes(name) ? kept.filter(each => each !== name) : [...kept, name])
  }
  return (
    <Sheet title={words.along} onClose={onClose}>
      <div className="along">
        <p className="hint">{words.alongHow}</p>
        {own !== null && own.length > 0 && (
          <div className="ready">
            <span>{words.ownActions}</span>
            <div className="moves plain">{own.map(({ id, name }) => <button key={id} type="button" aria-pressed={names.includes(id)} onClick={() => turn(id)}><em>{name}</em></button>)}</div>
          </div>
        )}
        <Ready pressed={clip => names.includes(clip)} disabled={clip => clip === film.action!.clip && !names.includes(clip)} onPick={({ clip }) => turn(clip)} />
      </div>
    </Sheet>
  )
}

/** What a game calls it: taken once it is left, when a game can. */
function ClipName({ value, onTake }: { value: string, onTake: (clip: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const wrong = typed !== null && !isClip(typed)
  const givenUp = useRef(false)
  return (
    <Field name={words.clip} aside={words.clipHow}>
      <input
        className="input"
        aria-label={words.clip}
        aria-invalid={wrong}
        spellCheck={false}
        maxLength={64}
        value={typed ?? value}
        onChange={event => setTyped(event.target.value.toLowerCase().replaceAll(/[\s_]+/g, '-'))}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
          event.nativeEvent.stopPropagation()
          givenUp.current = event.key === 'Escape'
          event.currentTarget.blur()
        }}
        onBlur={() => {
          if (typed !== null && !wrong && !givenUp.current && typed !== value) onTake(typed)
          givenUp.current = false
          setTyped(null)
        }}
      />
      {wrong && <p className="hint bad" role="alert">{words.clipWrong}</p>}
    </Field>
  )
}

/** Frames a second it is offered at: in a loop these always come out whole. */
const RATES = [10, 20, 30, 60]
/** How many breaths a loop is offered as. */
const BREATHS = [1, 2, 3, 4]

/** All her mouth does, earlier or later. */
export function MouthShift({ film, onChange }: { film: Film, onChange: (seconds: number) => void }) {
  return (
    <Field name={words.mouthShift} icon="mouth" aside={words.mouthShiftHow}>
      <div className="slider bare">
        <Slider name={words.mouthShift} value={Math.round((film.mouthShift ?? 0) * 1000)} min={-120} max={120} middle onChange={value => onChange(value / 1000)} />
      </div>
    </Field>
  )
}

export function ActionSettings({ bench, film, act }: { bench: Bench, film: Film, act: (steps: readonly Step[], label: string, key?: string) => string[] }) {
  const { frame, stand } = film
  const action = film.action!
  const set = (change: Extract<Step, { do: 'film' }>['set'], name: string) => act([{ do: 'film', set: change }], 'film', `film ${name}`)
  const lengths = [...new Set([...BREATHS.map(count => inBreaths(count * BREATH)), ...(action.loop ? [film.seconds] : [])])].sort((a, b) => a - b)
  const widths = [...new Set([...WIDTHS, frame.width])].sort((a, b) => a - b)
  const share = (value: number) => Math.round(value * 100)
  /** Her canvas's own shape: at any width all of her is in it. */
  const canvas = bench.state.her?.run.size ?? frame
  const [picking, setPicking] = useState(false)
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
    [bench, film, longest, bench.state.her],
  )
  const writeAs = (sheet: boolean) => {
    if (sheet === (action.sheet ?? false)) return
    const was = bench.wasFrames
    const back = was?.id === film.id && was.made === frame.fps && !wrongAction({ ...film, frame: { ...frame, fps: was.fps } }) ? was.fps : frame.fps
    const fps = sheet ? rateFor(bench.room(film), film.seconds, RATES, frame.fps) : back
    bench.wasFrames = sheet ? { id: film.id, fps: frame.fps, made: fps } : null
    set({ action: { ...action, sheet }, ...(fps === frame.fps ? {} : { frame: { ...frame, fps } }) }, 'sheet')
  }
  const { lines } = action
  const rates = (
    <Field name={words.fps} icon="rate" aside={lines ? undefined : words.frames(framesOf(film))}>
      <Segments name={words.fps} value={String(frame.fps)} choices={RATES.map(each => ({ value: String(each), name: String(each) }))} onPick={each => set({ frame: { ...frame, fps: Number(each) } }, 'fps')} />
    </Field>
  )
  const sizes = (
    <Field name={words.width} icon="frame" aside={`${frame.width} × ${frame.height}`}>
      <Segments name={words.width} value={String(frame.width)} choices={widths.map(each => ({ value: String(each), name: String(each) }))} onPick={each => set({ frame: { ...frame, ...frameOf(canvas, Number(each)) } }, 'frame')} />
    </Field>
  )
  const stands = (
    <Field name={words.stands} icon="place">
      <Slider name={words.large} value={share(stand.size)} min={30} max={300} onChange={value => set({ stand: { ...stand, size: value / 100 } }, 'size')} />
      <Slider name={words.across} value={share(stand.x)} min={-20} max={120} onChange={value => set({ stand: { ...stand, x: value / 100 } }, 'x')} />
      <Slider name={words.high} value={share(stand.y)} min={50} max={250} onChange={value => set({ stand: { ...stand, y: value / 100 } }, 'y')} />
    </Field>
  )
  if (lines) {
    return (
      <>
        <Field name={words.linesWrite}>
          <Segments name={words.linesWrite} value={lines.writes} choices={WRITTEN.map(each => ({ value: each, name: words.lineWritings[each] }))} onPick={writes => { if (writes !== lines.writes) set({ action: { ...action, lines: { ...lines, writes } } }, 'writes') }} />
          <p className="hint">{words.lineWritingsHow[lines.writes]}</p>
        </Field>
        {lines.writes !== 'cues' && rates}
        {sizes}
        {stands}
        <MouthShift film={film} onChange={mouthShift => set({ mouthShift }, 'mouth')} />
      </>
    )
  }
  return (
    <>
      <Field name={words.writes}>
        <Segments name={words.writes} value={action.sheet ? 'sheet' : 'frames'} choices={(['frames', 'sheet'] as const).map(each => ({ value: each, name: words.writings[each], tip: words.writingsHow[each] }))} onPick={each => writeAs(each === 'sheet')} />
        {wide < frame.width && <p className="hint">{words.willShrink(wide)}</p>}
      </Field>
      {action.sheet && (
        <Field name={words.along} aside={<button type="button" className="link" onClick={() => setPicking(true)}>{words.pickActions}</button>}>
          <p className="hint">{names.length === 0 ? words.alone : names.map(name => { const ready = readyAction(name); return ready ? readyNameOf(ready) : bench.state.films.find(({ id }) => id === name)?.name ?? words.gone }).join(words.comma)}</p>
          {picking && <Along bench={bench} film={film} onSet={names => set({ action: { ...action, with: names } }, 'with')} onClose={() => setPicking(false)} />}
        </Field>
      )}
      <Field name={words.goes}>
        <Segments name={words.goes} value={action.loop ? 'loop' : 'once'} choices={(['loop', 'once'] as const).map(each => ({ value: each, name: words.goings[each] }))} onPick={each => { const loop = each === 'loop'; if (loop !== action.loop) set({ action: { ...action, loop }, ...(loop ? { seconds: inBreaths(film.seconds), frame: { ...frame, fps: RATES.includes(frame.fps) ? frame.fps : 30 } } : {}) }, 'loop') }} />
      </Field>
      {action.loop
        ? (
            <Field name={words.length} icon="length">
              <Segments name={words.length} value={String(film.seconds)} choices={lengths.map(each => ({ value: String(each), name: each.toFixed(1), tip: words.breaths }))} onPick={each => set({ seconds: Number(each) }, 'seconds')} />
            </Field>
          )
        : <Seconds name={words.length} value={film.seconds} min={0.1} max={LONGEST_ACTION} onChange={seconds => set({ seconds }, 'seconds')} />}
      {rates}
      {sizes}
      <ClipName key={film.id} value={action.clip} onTake={clip => set({ action: { ...action, clip } }, 'clip')} />
      {stands}
    </>
  )
}
