// What only an action has (document.ts): the ready ones to begin from, at the left, and how it ends,
// how long and how large it is, at the right.

import type { Bench } from './bench'
import type { Step } from './commands'
import type { Film } from './document'
import type { ReadyAction } from './readyActions'
import { useRef, useState } from 'react'
import { Field, Segments, Slider } from '../controls'
import { Icon } from '../Icon'
import { kindName, words } from './copy'
import { BREATH, inBreaths, isClip, LONGEST_ACTION } from './document'
import { framesOf } from './exportFrames'
import { MoveIcon } from './MoveIcon'
import { frameOf, GROUPS, READY_ACTIONS, WIDTHS } from './readyActions'
import { Seconds } from './Seconds'

/** The ways she looks as they lie, her face in the middle. */
const AROUND = ['nw', 'n', 'ne', 'w', '', 'e', 'sw', 's', 'se']

const labelOf = ({ group, kind }: ReadyAction): string => (kind === undefined ? (group === 'talk' ? words.talking : words.calm) : kind === 'rest' ? words.still : kindName(kind))
/** What an action begun from it is called. */
export const readyNameOf = (action: ReadyAction): string => words.readyName[action.group](action.kind === undefined ? null : labelOf(action))

export function ReadyActions({ chosen, disabled, onPick }: { chosen: string | undefined, disabled: boolean, onPick: (action: ReadyAction) => void }) {
  const one = (action: ReadyAction) => (
    <button key={action.clip} type="button" aria-pressed={action.clip === chosen} disabled={disabled} onClick={() => onPick(action)}>
      {action.group !== 'mouth' && (action.kind === undefined ? <Icon name={action.group === 'talk' ? 'mouth' : 'body'} size={18} /> : <MoveIcon part={undefined} kind={action.kind} />)}
      <em>{labelOf(action)}</em>
    </button>
  )
  return (
    <Field name={words.ready} aside={words.readyHow}>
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
    </Field>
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

export function ActionSettings({ bench, film, act }: { bench: Bench, film: Film, act: (steps: readonly Step[], label: string, key?: string) => string[] }) {
  const { frame, stand } = film
  const action = film.action!
  const set = (change: Extract<Step, { do: 'film' }>['set'], name: string) => act([{ do: 'film', set: change }], 'film', `film ${name}`)
  const lengths = [...new Set([...BREATHS.map(count => inBreaths(count * BREATH)), ...(action.loop ? [film.seconds] : [])])].sort((a, b) => a - b)
  const widths = [...new Set([...WIDTHS, frame.width])].sort((a, b) => a - b)
  const share = (value: number) => Math.round(value * 100)
  /** Her canvas's own shape: at any width all of her is in it. */
  const canvas = bench.state.her?.run.size ?? frame
  return (
    <>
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
      <Field name={words.fps} icon="rate" aside={words.frames(framesOf(film))}>
        <Segments name={words.fps} value={String(frame.fps)} choices={RATES.map(each => ({ value: String(each), name: String(each) }))} onPick={each => set({ frame: { ...frame, fps: Number(each) } }, 'fps')} />
      </Field>
      <Field name={words.width} icon="frame" aside={`${frame.width} × ${frame.height}`}>
        <Segments name={words.width} value={String(frame.width)} choices={widths.map(each => ({ value: String(each), name: String(each) }))} onPick={each => set({ frame: { ...frame, ...frameOf(canvas, Number(each)) } }, 'frame')} />
      </Field>
      <ClipName key={film.id} value={action.clip} onTake={clip => set({ action: { ...action, clip } }, 'clip')} />
      <Field name={words.stands} icon="place">
        <Slider name={words.large} value={share(stand.size)} min={30} max={300} onChange={value => set({ stand: { ...stand, size: value / 100 } }, 'size')} />
        <Slider name={words.across} value={share(stand.x)} min={-20} max={120} onChange={value => set({ stand: { ...stand, x: value / 100 } }, 'x')} />
        <Slider name={words.high} value={share(stand.y)} min={50} max={250} onChange={value => set({ stand: { ...stand, y: value / 100 } }, 'y')} />
      </Field>
    </>
  )
}
