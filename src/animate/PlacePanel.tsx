// Where a picture or a video lies, at the right: behind everyone or before them, filling the frame or somewhere in it.

import type { Act } from './Inspector'
import type { Bench } from './bench'
import type { Film, Segment } from './document'
import type { Set } from './Keyed'
import type { ReactNode } from 'react'
import { Field, Segments } from '../controls'
import { ChangingSlider, KeyButton, nearestSeen, nearIn, seenHere, useNow } from './Keyed'
import { firstPlace, momentOf, setOf, sizeTo, turnedAt } from './changing'
import { words } from './copy'
import { sceneTo } from './sceneSteps'

const ALL = ['x', 'y', 'size', 'angle'] as const

/** Seen as it is, or as in a mirror. */
export function Flip({ on, onPick }: { on: boolean, onPick: (on: boolean) => void }) {
  return <Field name={words.flip} inline><Segments name={words.flip} value={on ? 'on' : 'off'} choices={(['off', 'on'] as const).map(value => ({ value, name: words.sceneToggle[value] }))} onPick={value => onPick(value === 'on')} /></Field>
}

/** Where a picture lies, or a figure stands, how large and how turned: each all along or set at moments. `high`: how far down it may be set, in hundredths. */
export function Placing({ bench, film, segment, name, high: [top, foot], largest, onChange, children }: { bench: Bench, film: Film, segment: Segment, name: string, high: readonly [number, number], largest: readonly [number, number], onChange: Set, children?: ReactNode }) {
  const { keys } = segment
  const time = nearestSeen(film, segment, useNow(bench, ALL.some(name => keys?.[name])))
  const near = nearIn(film)
  const each = { bench, film, segment, onChange }
  return (
    <Field name={name} icon="place" aside={<KeyButton name={name} on={ALL.every(name => setOf(segment, name, time, near).on)} any={ALL.some(name => keys?.[name])} onClick={() => { const time = seenHere(bench, film, segment); onChange(turnedAt(segment, ALL, time, near), `key place ${momentOf(segment, time)}`) }} />}>
      <ChangingSlider {...each} of="size" name={words.large} min={largest[0]} max={largest[1]} />
      <ChangingSlider {...each} of="x" name={words.across} min={-50} max={150} />
      <ChangingSlider {...each} of="y" name={words.high} min={top} max={foot} />
      <ChangingSlider {...each} of="angle" name={words.angle} min={-180} max={180} per={1} />
      {children}
    </Field>
  )
}

export function PictureSettings({ bench, film, segment, act, onChange }: { bench: Bench, film: Film, segment: Segment, act: Act, onChange: Set }) {
  const { place } = segment
  const { width = 1, height = 1 } = film.media[segment.media!] ?? {}
  // Behind everyone it goes on filling the frame, and is moved from there; before them it would hide them all.
  const free = () => ({ ...firstPlace(film, segment.media), ...(segment.row === 'backdrop' ? { size: sizeTo({ width, height }, film.frame) } : {}) })
  const isText = segment.kind === 'text'
  return (
    <>
      <Field name={words.scenePlace} inline><Segments name={words.scenePlace} value={segment.row as 'backdrop' | 'front'} choices={(['backdrop', 'front'] as const).map(row => ({ value: row, name: words.rows[row] }))} onPick={row => { if (row !== segment.row) act(sceneTo(bench.film!, segment, row), 'change') }} /></Field>
      {!isText && <Field name={words.lies} inline><Segments name={words.lies} value={place ? 'free' : 'fill'} choices={(['fill', 'free'] as const).map(value => ({ value, name: words.liesAs[value] }))} onPick={value => { if ((value === 'free') !== (place !== undefined)) onChange({ place: value === 'free' ? free() : undefined }, 'place') }} /></Field>}
      {place && (
        <Placing bench={bench} film={film} segment={segment} name={words.placing} high={[-50, 150]} largest={[1, isText ? 100 : 300]} onChange={onChange}>
          <Flip on={place.flip === true} onPick={flip => onChange({ place: { ...place, flip } }, 'flip')} />
        </Placing>
      )}
    </>
  )
}
