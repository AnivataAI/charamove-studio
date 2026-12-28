// What sets a number at the moment looked at, beside its slider: the scene's own (ScenePanel.tsx), and what changes of a
// segment itself (changing.ts).

import type { KeyEase } from '../scenes/keys'
import type { Bench } from './bench'
import type { Changing } from './changing'
import type { Film, Segment } from './document'
import { useEffect, useState } from 'react'
import { Field, IconButton, Select, Slider } from '../controls'
import { copy } from '../copy'
import { setAt } from '../scenes/keyed'
import { EASES } from '../scenes/keys'
import { easedAt, momentOf, setOf, setTo, turnedAt, valueAt } from './changing'
import { words } from './copy'

/** The time looked at, told anew as it goes only where that is `needed`. */
export function useNow(bench: Bench, needed: boolean): number {
  const [now, setNow] = useState(bench.time)
  const { playing } = bench.state
  useEffect(() => {
    if (!needed) return
    let frame = 0
    const see = () => setNow(bench.time)
    const go = () => { see(); if (playing) frame = requestAnimationFrame(go) }
    go()
    const off = bench.onMove(see)
    return () => { cancelAnimationFrame(frame); off() }
  }, [bench, needed, playing])
  return needed ? now : bench.time
}

/** Beside what may change as it goes on: sets it at the moment that is looked at, or no more. */
export function KeyButton({ name, on, any, onClick }: { name: string, on: boolean, any: boolean, onClick: () => void }) {
  const what = on ? words.keyOff : words.key
  return <span className={any ? 'key-set any' : 'key-set'}><IconButton icon={on ? 'keySet' : 'key'} name={copy.setTo(name, what)} tip={what} pressed={on} onClick={onClick} /></span>
}

export function EaseOn({ name, ease, onPick }: { name: string, ease: KeyEase, onPick: (ease: KeyEase) => void }) {
  return <Field name={words.ease} inline><Select name={copy.setTo(name, words.ease)} value={ease} onChange={ease => onPick(ease as KeyEase)}>{EASES.map(ease => <option key={ease} value={ease}>{ease === 'hold' ? words.thens.hold : words.eases[ease]}</option>)}</Select></Field>
}

/** `time`, or before and after `segment` its first and last that are seen. */
export const nearestSeen = (film: Film, segment: Segment, time: number): number => setAt(segment, time, 1 / film.frame.fps)
/** The moment looked at where `segment` is seen; elsewhere in the film its nearest is gone to. */
export function seenHere(bench: Bench, film: Film, segment: Segment): number {
  if (bench.state.playing) bench.pause()
  const there = nearestSeen(film, segment, bench.time)
  if (there !== bench.time) bench.seek(there)
  return there
}
/** So near (s) two moments are one: no other frame is between. */
export const nearIn = (film: Film): number => 0.5 / film.frame.fps

export type Set = (change: Partial<Segment>, key: string) => void

/** A number of `segment` that may change as it goes on, `per` of what is shown for one of it. */
export function ChangingSlider({ bench, film, segment, of, name, min, max, per = 100, onChange }: { bench: Bench, film: Film, segment: Segment, of: Changing, name: string, min: number, max: number, per?: number, onChange: Set }) {
  const changes = segment.keys?.[of] !== undefined
  const time = nearestSeen(film, segment, useNow(bench, changes))
  const near = nearIn(film)
  const { any, on, last, ease } = setOf(segment, of, time, near)
  /** At each moment it is a step of its own. */
  const at = (time: number) => (changes ? `${of} ${momentOf(segment, time)}` : of)
  return (
    <>
      <div className="keyed">
        <Slider name={name} value={Math.round(valueAt(segment, of, Math.max(segment.start, Math.min(segment.start + segment.duration, time))) * per)} min={min} max={max} onChange={value => { const time = changes ? seenHere(bench, film, segment) : bench.time; onChange(setTo(segment, { [of]: value / per }, time, near), at(time)) }} />
        <KeyButton name={name} on={on} any={any} onClick={() => { const time = seenHere(bench, film, segment); onChange(turnedAt(segment, [of], time, near), `key ${of} ${momentOf(segment, time)}`) }} />
      </div>
      {on && !last && <EaseOn name={name} ease={ease} onPick={picked => onChange(easedAt(segment, of, time, picked, near), `ease ${of} ${momentOf(segment, time)}`)} />}
    </>
  )
}
