// What she does control by control (motion.ts), at the right: which controls a segment has, and each at the moment
// looked at.

import type { Act } from './Inspector'
import type { Bench } from './bench'
import type { Film, Segment } from './document'
import type { ControlName } from './motion'
import type { Key, KeyEase } from '../scenes/keys'
import { Fragment } from 'react'
import { Field, Select } from '../controls'
import { copy } from '../copy'
import { keyNear, ownAt, setAt, withKey, withoutKey } from '../scenes/keyed'
import { EASES, isKeyed, keyedAt } from '../scenes/keys'
import { usual } from './adding'
import { words } from './copy'
import { endOf, MOST_SEGMENTS } from './document'
import { CONTROL_NAMES, CONTROLS, GROUPS } from './motion'
import { KeyButton, useNow } from './Keyed'
import { NumberParam } from './ScenePanel'

/** Every control by the part it is of. `on`: those there are; a click has one, or has it no more. `can`: those that move something of her; not known, all do. */
export function Controls({ on, can, disabled, onPick }: { on: readonly string[], can?: readonly string[], disabled?: boolean, onPick: (name: ControlName) => void }) {
  return (
    <div className="controls-of">
      {GROUPS.map(group => (
        <Fragment key={group}>
          <span className="hint">{words.controlGroups[group]}</span>
          <div className="moves plain" role="toolbar" aria-label={words.controlGroups[group]}>
            {CONTROL_NAMES.filter(name => CONTROLS[name].group === group).map(name => <button key={name} type="button" aria-pressed={on.includes(name)} disabled={disabled || (can?.includes(name) === false && !on.includes(name))} title={can?.includes(name) === false ? words.controlNot : undefined} onClick={() => onPick(name)}><em>{words.controls[name]}</em></button>)}
          </div>
        </Fragment>
      ))}
    </div>
  )
}

/** Has her do `name` from the playhead on, or in what she does so there already; the segment it is in then. */
export function putControl(bench: Bench, film: Film, name: ControlName, act: Act): string | undefined {
  const { time } = bench
  const there = film.segments.find(({ kind, start, duration }) => kind === 'curves' && start <= time && start + duration > time)
  if (there) {
    if (there.values?.[name] === undefined) act([{ do: 'change', id: there.id, set: { values: { [name]: CONTROLS[name].rest } } }], 'change')
    return there.id
  }
  if (film.segments.length >= MOST_SEGMENTS) return undefined
  const asked = usual('motion', 'curves', Math.min(time, Math.max(0, film.seconds - 0.3)))
  const next = Math.min(film.seconds, ...film.segments.filter(({ kind, start }) => kind === 'curves' && start > asked.start).map(({ start }) => start))
  act([{ do: 'add', segment: { ...asked, duration: Math.max(0.3, Math.min(asked.duration, next - asked.start)), values: { [name]: CONTROLS[name].rest } } }], 'add')
  return bench.view?.segments.find(({ id }) => film.segments.every(had => had.id !== id))?.id
}

export function MotionSettings({ bench, film, segment, act }: { bench: Bench, film: Film, segment: Segment, act: Act }) {
  const { values = {} } = segment
  const time = useNow(bench, Object.values(values).some(isKeyed))
  const [at, within] = [ownAt(segment, time), 0.5 / film.frame.fps]
  /** The moment looked at in the segment's own time; elsewhere in the film its nearest is gone to. */
  const here = () => {
    if (bench.state.playing) bench.pause()
    const there = setAt(segment, bench.time, 1 / film.frame.fps)
    if (there !== bench.time) bench.seek(there)
    return ownAt(segment, there)
  }
  const set = (name: ControlName, value: number | readonly Key[] | null, at?: number) => {
    act([{ do: 'change', id: segment.id, set: { values: { [name]: value } as Segment['values'] } }], 'change', `${segment.id} value ${name} ${at ?? ''}`)
    if (at === undefined && !bench.state.playing && (bench.time < segment.start || bench.time >= endOf(segment))) bench.seek(segment.start + segment.duration / 2)
  }
  return (
    <>
      <div className="controls-set">
      {CONTROL_NAMES.filter(name => name in values).map(name => {
        const { min, max, rest } = CONTROLS[name]
        const given = values[name]
        const keys = isKeyed(given) ? given as readonly Key[] : null
        const now = Math.round(Number(keys ? keyedAt(keys, at) : given) * 100) / 100
        const near = keys ? keyNear(keys, at, within) : -1
        const called = words.controls[name]
        return (
          <Fragment key={name}>
            <div className="keyed">
              <NumberParam param={{ key: name, kind: 'number', name: called, value: rest, min, max, step: 0.01 }} name={called} value={now} onChange={value => {
                if (!keys) return set(name, value)
                const at = here()
                set(name, withKey(keys, at, value, within), at)
              }} />
              <KeyButton name={called} on={near >= 0} any={keys !== null} onClick={() => {
                const at = here()
                set(name, (keys && keyNear(keys, at, within) >= 0 ? withoutKey(keys, at, within) : withKey(keys ?? [], at, keys ? keyedAt(keys, at) : now, within)) as number | readonly Key[], at)
              }} />
            </div>
            {keys && near >= 0 && near < keys.length - 1 && <Field name={words.ease} inline><Select name={copy.setTo(called, words.ease)} value={keys[near].ease ?? 'soft'} onChange={ease => set(name, keys.map((each, index) => (index === near ? { ...each, ease: ease as KeyEase } : each)), at)}>{EASES.map(ease => <option key={ease} value={ease}>{ease === 'hold' ? words.thens.hold : words.eases[ease]}</option>)}</Select></Field>}
          </Fragment>
        )
      })}
      </div>
      <Field name={words.motionOf}><Controls on={Object.keys(values)} can={bench.member(segment.who)?.controls} onPick={name => set(name, name in values ? null : CONTROLS[name].rest)} /></Field>
    </>
  )
}
