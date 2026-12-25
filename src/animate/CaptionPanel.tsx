// The words that are seen: how they all look, and each of them to go to; and what one says.

import type { Bench, BenchState } from './bench'
import type { Captions, Film, Segment } from './document'
import type { Act } from './Inspector'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, Link, Segments, Slider } from '../controls'
import { seenAt } from './adding'
import { words } from './copy'

const clock = (time: number) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`

export function CaptionList({ bench, state, film, act, onChoose, onMake, onAdd }: { bench: Bench, state: BenchState, film: Film, act: Act, onChoose: (id: string) => void, onMake: () => void, onAdd: () => void }) {
  const captions = useMemo(() => film.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start), [film.segments])
  const said = film.words !== undefined
  const look = film.captions
  if (captions.length === 0 || !look) {
    return (
      <>
        <p className="hint">{said ? words.captionsHow : words.captionsNone}</p>
        {said && <Button main busy={state.hearing} disabled={state.hearing} onClick={onMake}>{state.hearing ? words.fitting : words.makeCaptions}</Button>}
        <Button onClick={onAdd}>{words.addCaption}</Button>
      </>
    )
  }
  const set = (change: Partial<Captions>, name: string) => act([{ do: 'film', set: { captions: change } }], 'caption', `captions ${name}`)
  const share = (value: number) => Math.round(value * 100)
  return (
    <>
      <Field name={words.font} inline>
        <Segments name={words.font} value={look.font} choices={(['sans', 'serif'] as const).map(font => ({ value: font, name: words.fonts[font] }))} onPick={font => set({ font }, 'font')} />
        <label className="ground" style={{ background: look.colour }}><input type="color" aria-label={words.captionColour} value={look.colour} onChange={event => set({ colour: event.target.value }, 'colour')} /></label>
      </Field>
      <Field name={words.edge} inline>
        <Segments name={words.edge} value={look.edge} choices={(['outline', 'shadow', 'none'] as const).map(edge => ({ value: edge, name: words.edges[edge] }))} onPick={edge => set({ edge }, 'edge')} />
      </Field>
      <Field name={words.captionPlace} aside={words.captionPlaceHow}>
        <Slider name={words.large} value={Math.round(look.size * 1000) / 10} min={2} max={20} onChange={value => set({ size: value / 100 }, 'size')} />
        <Slider name={words.across} value={share(look.x)} min={0} max={100} onChange={value => set({ x: value / 100 }, 'x')} />
        <Slider name={words.high} value={share(look.y)} min={0} max={100} onChange={value => set({ y: value / 100 }, 'y')} />
      </Field>
      <Field name={words.captions} aside={<Link onClick={onAdd}>{words.addCaption}</Link>}>
        <ul className="captions">
          {captions.map(caption => (
            <li key={caption.id}>
              <button type="button" className="row" onClick={() => { bench.seek(seenAt(caption)); onChoose(caption.id) }}>
                <time>{clock(caption.start)}</time><span className="name">{caption.text}{caption.under && <small>{caption.under}</small>}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="pair">
          {said && <Button wide busy={state.hearing} disabled={state.hearing} onClick={onMake}>{words.againCaptions}</Button>}
          <Button wide onClick={() => act(captions.map(({ id }) => ({ do: 'remove', id })), 'remove')}>{words.noCaptions}</Button>
        </div>
      </Field>
    </>
  )
}

/** What a caption says, and what it means in another language. `onSee`: it is about to be typed in, and is to be seen. */
export function CaptionText({ segment, onSee, onChange }: { segment: Segment, onSee: () => void, onChange: (change: Partial<Pick<Segment, 'text' | 'under'>>, name: string) => void }) {
  return (
    <>
      <Field name={words.captionText}><Typed name={words.captionText} value={segment.text ?? ''} needed focus={segment.text === words.newCaption} onFocus={onSee} onType={text => onChange({ text }, 'text')} /></Field>
      <Field name={words.captionUnder} aside={words.captionUnderHow}><Typed name={words.captionUnder} value={segment.under ?? ''} onFocus={onSee} onType={under => onChange({ under: under === '' ? undefined : under }, 'under')} /></Field>
    </>
  )
}

/** Taken as it is typed. `needed`: it is not taken empty, and is as it was once it is left so. */
function Typed({ name, value, needed, focus, onFocus, onType }: { name: string, value: string, needed?: boolean, focus?: boolean, onFocus: () => void, onType: (text: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const before = useRef(value)
  useEffect(() => {
    if (!focus) return
    field.current?.focus()
    field.current?.select()
  }, [])
  return (
    <textarea
      ref={field}
      className="input words short"
      rows={2}
      maxLength={500}
      aria-label={name}
      value={typed ?? value}
      onFocus={() => { before.current = value; onFocus() }}
      onChange={event => {
        const text = event.target.value
        setTyped(text)
        if (text.trim() !== '' || !needed) onType(text.trim() === '' ? '' : text)
      }}
      onBlur={() => {
        if (needed && typed?.trim() === '' && before.current !== value) onType(before.current)
        setTyped(null)
      }}
    />
  )
}
