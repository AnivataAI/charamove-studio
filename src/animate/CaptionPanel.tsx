// The words that are seen: how they all look, and each of them to go to; and what one says.

import type { Bench, BenchState } from './bench'
import type { Captions, Film, Lettering, Segment } from './document'
import type { Act } from './Inspector'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, IconButton, Link, Segments, Select, Slider, Tip } from '../controls'
import { copy, language } from '../copy'
import { seenAt } from './adding'
import { clock, words } from './copy'
import { DIRECTIONS, LETTERED } from './document'
import { letteringFor, stylesThere, styleOf } from './lettering'
import { LAYOUT_NAMES, STYLE_NAMES } from './letteringNames'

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
      <Segments name={words.captionsAs} value={film.lettering ? 'lettering' : 'plain'} choices={(['plain', 'lettering'] as const).map(value => ({ value, name: words.captionsAre[value] }))} onPick={value => act([{ do: 'film', set: { lettering: value === 'plain' ? null : {} } }], 'caption')} />
      {film.lettering && <LetteringLook film={film} look={film.lettering} act={act} />}
      {!film.lettering && <>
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
      <Field name={words.captionAside} inline>
        <Segments name={words.captionAside} value={look.aside ? 'on' : 'off'} choices={(['on', 'off'] as const).map(value => ({ value, name: value === 'on' ? copy.on : copy.off }))} onPick={value => set({ aside: value === 'on' }, 'aside')} />
      </Field>
      </>}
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

/** Which of a style's or layout's three names is of the page's language. */
const languageAt = () => (language === 'zh' ? 0 : language === 'ja' ? 1 : 2)

/** How the captions go as lettering: which way, which design of those, where, how much, and in what colours. */
function LetteringLook({ film, look, act }: { film: Film, look: Lettering, act: Act }) {
  const [there, setThere] = useState(() => stylesThere().length > 0)
  useEffect(() => {
    let here = true
    letteringFor(film).then(() => { if (here) setThere(true) }, () => {})
    return () => { here = false }
  }, [])
  const set = (lettering: Partial<Lettering>, name: string) => act([{ do: 'film', set: { lettering } }], 'caption', `lettering ${name}`)
  const own = there ? styleOf(film) : null
  const named = (key: string) => STYLE_NAMES[key]?.[languageAt()] ?? key
  const colours = look.colours ?? (own ? { ground: own.colours.bg.toLowerCase(), text: own.colours.fg.toLowerCase(), accent: own.colours.accent.toLowerCase() } : null)
  return (
    <>
      <Field name={words.direction} aside={<Takes name={words.design} value={look.take} onPick={take => set({ take }, 'take')} />}>
        <Segments name={words.direction} value={look.direction} choices={DIRECTIONS.map(value => ({ value, name: words.directions[value] }))} onPick={direction => set({ direction }, 'direction')} />
      </Field>
      <Field name={words.letteringPlace}>
        <Segments name={words.letteringPlace} value={look.place} choices={LETTERED.map(value => ({ value, name: words.letteringPlaces[value] }))} onPick={place => set({ place }, 'place')} />
        <Slider name={words.letteringMuch} value={Math.round(look.much * 100)} min={0} max={100} middle onChange={value => set({ much: value / 100 }, 'much')} />
      </Field>
      <Field name={words.letteringStyle} aside={own ? named(own.key) : undefined}>
        <div className="styles" role="group" aria-label={words.letteringStyle}>
          <button type="button" aria-pressed={look.style === undefined} aria-label={words.asDesigned} onClick={() => set({ style: undefined }, 'style')}><b>{words.asDesigned}</b></button>
          {(there ? stylesThere() : []).map(({ key, colours }) => (
            <button key={key} type="button" aria-pressed={look.style === key} aria-label={named(key)} style={{ background: colours.bg }} onClick={() => set({ style: key }, 'style')}>
              <i style={{ background: colours.fg }} /><i style={{ background: colours.accent }} />
              <Tip text={named(key)} at="middle" />
            </button>
          ))}
        </div>
      </Field>
      {colours && (
        <Field name={words.letteringColours} aside={look.colours && <Link onClick={() => set({ colours: undefined }, 'colours')}>{words.asStyled}</Link>}>
          <div className="inks">
            {(['ground', 'text', 'accent'] as const).map(name => (
              <label key={name}>
                <span className="ground" style={{ background: colours[name] }}><input type="color" aria-label={words.inks[name]} value={colours[name]} onChange={event => set({ colours: { ...colours, [name]: event.target.value } }, 'colours')} /></span>
                {words.inks[name]}
              </label>
            ))}
          </div>
        </Field>
      )}
    </>
  )
}

/** One of many designs, by its number: the one before, the next. */
function Takes({ name, value, none, onPick }: { name: string, value: number, /** What it is called when it is none of its own. */ none?: string, onPick: (value: number) => void }) {
  return (
    <span className="takes">
      <IconButton icon="before" name={words.takeBefore} disabled={value <= (none ? 0 : 1)} onClick={() => onPick(value - 1)} />
      <output aria-label={name}>{value === 0 ? none : words.takeOf(value)}</output>
      <IconButton icon="after" name={words.takeNext} onClick={() => onPick(value + 1)} />
    </span>
  )
}

/** What of one caption is its own when they go as lettering. */
export function CaptionLettering({ segment, look, onChange }: { segment: Segment, look: Lettering, onChange: (change: Partial<Pick<Segment, 'take' | 'layout' | 'strong'>>, name: string) => void }) {
  return (
    <>
      <Field name={words.lineTake} aside={<Takes name={words.lineTake} value={segment.take ?? 0} none={words.asDesigned} onPick={take => onChange({ take: take || undefined }, 'take')} />}>
        <Segments name={words.strong} value={segment.strong ? 'strong' : 'usual'} choices={(['usual', 'strong'] as const).map(value => ({ value, name: words.strongs[value] }))} onPick={value => onChange({ strong: value === 'strong' || undefined }, 'strong')} />
      </Field>
      <Field name={words.lineLayout}>
        <Select name={words.lineLayout} value={segment.layout ?? ''} onChange={layout => onChange({ layout: layout || undefined }, 'layout')}>
          <option value="">{words.asDesigned}</option>
          {segment.layout && !LAYOUT_NAMES[segment.layout] && <option value={segment.layout}>{segment.layout}</option>}
          {Object.entries(LAYOUT_NAMES).filter(([key]) => key !== 'huge' || look.place !== 'sides' || segment.layout === key).map(([key, names]) => <option key={key} value={key}>{names[languageAt()]}</option>)}
        </Select>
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
