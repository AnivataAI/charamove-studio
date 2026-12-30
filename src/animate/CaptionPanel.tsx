// The words that are seen: how they all look, and each of them to go to; and what one says.

import type { Bench, BenchState } from './bench'
import type { Captions, Film, Lettering, Look, Segment } from './document'
import type { Act } from './Inspector'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, IconButton, Link, Segments, Select, Slider, Tip } from '../controls'
import { copy, language } from '../copy'
import { seenAt } from './adding'
import { edgeOf, lookOf } from './captions'
import { clock, words } from './copy'
import { ARRANGES, COMINGS, DIRECTIONS, LETTERED, usualBelow } from './document'
import { letteringFor, stylesThere, styleOf } from './lettering'
import { LAYOUT_NAMES, STYLE_NAMES } from './letteringNames'
import { usualLook } from './texts'
import { Rows } from '../motion'

export function CaptionList({ bench, state, film, act, onChoose, onMake, onAdd, onText }: { bench: Bench, state: BenchState, film: Film, act: Act, onChoose: (id: string) => void, onMake: () => void, onAdd: () => void, onText: () => void }) {
  const captions = useMemo(() => film.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start), [film.segments])
  const said = film.words !== undefined
  const look = film.captions
  const text = <Field name={words.text} aside={<Link onClick={onText}>{words.addText}</Link>}><p className="hint">{words.textHow}</p></Field>
  if (captions.length === 0 || !look) {
    return (
      <>
        <p className="hint">{said ? words.captionsHow : words.captionsNone}</p>
        {said && <Button main busy={state.hearing} disabled={state.hearing} onClick={onMake}>{state.hearing ? words.fitting : words.makeCaptions}</Button>}
        <Button onClick={onAdd}>{words.addCaption}</Button>
        {text}
      </>
    )
  }
  const set = (change: Partial<Captions>, name: string) => act([{ do: 'film', set: { captions: change } }], 'caption', `captions ${name}`)
  return (
    <>
      <Segments name={words.captionsAs} value={film.lettering ? 'lettering' : 'plain'} choices={(['plain', 'lettering'] as const).map(value => ({ value, name: words.captionsAre[value] }))} onPick={value => act([{ do: 'film', set: { lettering: value === 'plain' ? null : {} } }], 'caption')} />
      {film.lettering && <LetteringLook film={film} look={film.lettering} act={act} />}
      {!film.lettering && <>
      <LookFields look={look} onChange={set} />
      <CaptionPlace look={look} aside={words.captionPlaceHow} onChange={set} />
      <CaptionWays look={look} onChange={set} />
      {captions.some(({ under }) => under?.trim()) && (
        <Field name={words.below} inline={!look.below}>
          <Segments name={words.below} value={look.below ? 'apart' : 'under'} choices={(['under', 'apart'] as const).map(value => ({ value, name: words.belows[value] }))} onPick={value => set({ below: value === 'apart' ? usualBelow : undefined }, 'below')} />
          {look.below && <PlaceSliders place={look.below} onChange={(change, name) => set({ below: { ...look.below!, ...change } }, `below ${name}`)} />}
        </Field>
      )}
      <Field name={words.captionAside} inline>
        <Segments name={words.captionAside} value={look.aside ? 'on' : 'off'} choices={(['on', 'off'] as const).map(value => ({ value, name: value === 'on' ? copy.on : copy.off }))} onPick={value => set({ aside: value === 'on' }, 'aside')} />
      </Field>
      </>}
      <Field name={words.captions} aside={<Link onClick={onAdd}>{words.addCaption}</Link>}>
        <Rows className="captions">
          {captions.map(caption => (
            <li key={caption.id}>
              <button type="button" className="row" onClick={() => { bench.seek(seenAt(caption)); onChoose(caption.id) }}>
                <time>{clock(caption.start)}</time><span className="name">{caption.text}{caption.under && <small>{caption.under}</small>}</span>
              </button>
            </li>
          ))}
        </Rows>
        <div className="pair">
          {said && <Button wide busy={state.hearing} disabled={state.hearing} onClick={onMake}>{words.againCaptions}</Button>}
          <Button wide onClick={() => act(captions.map(({ id }) => ({ do: 'remove', id })), 'remove')}>{words.noCaptions}</Button>
        </div>
      </Field>
      {text}
    </>
  )
}

type SetLook = (change: Partial<Look>, name: string) => void
/** A colour to be picked. */
const Ink = ({ name, value, onPick }: { name: string, value: string, onPick: (colour: string) => void }) => <label className="ground" style={{ background: value }}><input type="color" aria-label={name} value={value.slice(0, 7)} onChange={event => onPick(event.target.value)} /></label>

const WEIGHTS = { thin: 300, regular: 400, heavy: 900 } as const
/** How letters look: of all captions, of one, or of a text. */
export function LookFields({ look, onChange }: { look: Look, onChange: SetLook }) {
  const { font, colour, edge, edgeColour, weight, spacing = 0, back } = look
  const thick = weight === undefined ? 'usual' : weight < 400 ? 'thin' : weight < 600 ? 'regular' : weight > 700 ? 'heavy' : 'usual'
  return (
    <>
      <Field name={words.font} inline>
        <Segments name={words.font} value={font} choices={[...new Set(['sans', 'serif', font])].map(font => ({ value: font, name: words.fonts[font] ?? font }))} onPick={font => onChange({ font }, 'font')} />
        <Ink name={words.captionColour} value={colour} onPick={colour => onChange({ colour }, 'colour')} />
      </Field>
      <Field name={words.weight} inline>
        <Segments name={words.weight} value={thick} choices={(['thin', 'regular', 'usual', 'heavy'] as const).map(value => ({ value, name: words.weights[value] }))} onPick={value => onChange({ weight: value === 'usual' ? undefined : WEIGHTS[value] }, 'weight')} />
      </Field>
      <Field name={words.edge} inline>
        <Segments name={words.edge} value={edge} choices={(['outline', 'shadow', 'none'] as const).map(edge => ({ value: edge, name: words.edges[edge] }))} onPick={edge => onChange({ edge }, 'edge')} />
        {edge !== 'none' && <Ink name={copy.setTo(words.edge, words.captionColour)} value={edgeColour ?? edgeOf(colour)} onPick={edgeColour => onChange({ edgeColour }, 'edgeColour')} />}
      </Field>
      <Field name={words.back} inline>
        <Segments name={words.back} value={back ? 'on' : 'off'} choices={(['off', 'on'] as const).map(value => ({ value, name: words.sceneToggle[value] }))} onPick={value => onChange({ back: value === 'on' ? '#000000' : undefined }, 'back')} />
        {back && <Ink name={copy.setTo(words.back, words.captionColour)} value={back} onPick={colour => onChange({ back: colour + back.slice(7) }, 'back')} />}
      </Field>
      <Slider name={words.spacing} value={Math.round(spacing * 100)} min={-20} max={200} onChange={value => onChange({ spacing: value === 0 ? undefined : value / 100 }, 'spacing')} />
    </>
  )
}

function CaptionPlace({ look, aside, onChange }: { look: Captions, aside?: string, onChange: (change: Partial<Captions>, name: string) => void }) {
  return <Field name={words.captionPlace} aside={aside}><PlaceSliders place={look} onChange={onChange} /></Field>
}

function PlaceSliders({ place, onChange }: { place: Pick<Captions, 'x' | 'y' | 'size'>, onChange: (change: Partial<Pick<Captions, 'x' | 'y' | 'size'>>, name: string) => void }) {
  const share = (value: number) => Math.round(value * 100)
  return (
    <>
      <Slider name={words.large} value={Math.round(place.size * 1000) / 10} min={2} max={40} onChange={value => onChange({ size: value / 100 }, 'size')} />
      <Slider name={words.across} value={share(place.x)} min={0} max={100} onChange={value => onChange({ x: value / 100 }, 'x')} />
      <Slider name={words.high} value={share(place.y)} min={0} max={100} onChange={value => onChange({ y: value / 100 }, 'y')} />
    </>
  )
}

/** How a caption's phrases lie, which way they are written, how they come, and whether they are behind whoever is there. */
function CaptionWays({ look, onChange }: { look: Captions, onChange: (change: Partial<Captions>, name: string) => void }) {
  return (
    <>
      <Field name={words.arrange}><Segments name={words.arrange} value={look.arrange ?? 'block'} choices={ARRANGES.map(value => ({ value, name: words.arranges[value] }))} onPick={value => onChange({ arrange: value === 'block' ? undefined : value }, 'arrange')} /></Field>
      <Field name={words.runs} inline><Segments name={words.runs} value={look.vertical ? 'down' : 'across'} choices={(['across', 'down'] as const).map(value => ({ value, name: words.runsAs[value] }))} onPick={value => onChange({ vertical: value === 'down' || undefined }, 'vertical')} /></Field>
      <Field name={words.comes} inline><Segments name={words.comes} value={look.comes ?? 'whole'} choices={COMINGS.map(value => ({ value, name: words.comings[value] }))} onPick={value => onChange({ comes: value === 'whole' ? undefined : value }, 'comes')} /></Field>
      <Field name={words.over} inline><Segments name={words.over} value={look.behind ? 'behind' : 'front'} choices={(['front', 'behind'] as const).map(value => ({ value, name: words.overs[value] }))} onPick={value => onChange({ behind: value === 'behind' || undefined }, 'behind')} /></Field>
    </>
  )
}

/** Whether a caption looks as all of them do, or otherwise, and how. */
export function OwnLook({ film, segment, onChange }: { film: Film, segment: Segment, onChange: (change: Partial<Segment>, name: string) => void }) {
  const { look } = segment
  if (!film.captions) return null
  const now = lookOf(film, segment)
  // Where they are and how large stays as of all of them until that is set.
  const { font, colour, edge, edgeColour, weight, spacing, back } = now
  const all = { font, colour, edge, edgeColour, weight, spacing, back }
  /** What all of them have and this one is not to have is said to be nothing. */
  const { arrange, vertical, comes, behind } = film.captions
  const none = { weight: font === 'serif' ? 700 : 600, spacing: 0, back: '', ...(arrange && { arrange: 'block' }), ...(vertical && { vertical: false }), ...(comes && { comes: 'whole' }), ...(behind && { behind: false }) }
  const set = (change: Partial<Captions>, name: string) => onChange({ look: { ...look, ...Object.fromEntries(Object.entries(change).map(([name, value]) => [name, value ?? (none as Partial<Record<string, unknown>>)[name]])) } }, `look ${name}`)
  return (
    <>
      <Field name={words.captionLook} inline><Segments name={words.captionLook} value={look ? 'own' : 'all'} choices={(['all', 'own'] as const).map(value => ({ value, name: words.captionLooks[value] }))} onPick={value => { if ((value === 'own') !== (look !== undefined)) onChange({ look: value === 'own' ? all : undefined }, 'look') }} /></Field>
      {look && <LookFields look={now} onChange={set} />}
      {look && <CaptionPlace look={now} onChange={set} />}
      {look && <CaptionWays look={now} onChange={set} />}
    </>
  )
}

/** What a text in the picture says, and how it looks. */
export function TextSettings({ segment, onSee, onChange }: { segment: Segment, onSee: () => void, onChange: (change: Partial<Segment>, name: string) => void }) {
  const look = { ...usualLook, ...segment.look }
  const set: SetLook = (change, name) => onChange({ look: { ...segment.look, ...change } }, `look ${name}`)
  const names = look.vertical ? words.alignsDown : words.aligns
  return (
    <>
      <Field name={words.captionText}><Typed name={words.captionText} value={segment.text ?? ''} needed focus={segment.text === words.newText} onFocus={onSee} onType={text => onChange({ text }, 'text')} /></Field>
      <LookFields look={look} onChange={set} />
      <Field name={words.runs} inline><Segments name={words.runs} value={look.vertical ? 'down' : 'across'} choices={(['across', 'down'] as const).map(value => ({ value, name: words.runsAs[value] }))} onPick={value => set({ vertical: value === 'down' || undefined }, 'vertical')} /></Field>
      {segment.text?.trim().includes('\n') && <Field name={words.align} inline><Segments name={words.align} value={look.align ?? (look.vertical ? 'left' : 'middle')} choices={(['left', 'middle', 'right'] as const).map(align => ({ value: align, name: names[align] }))} onPick={align => set({ align }, 'align')} /></Field>}
    </>
  )
}

/** Which of a style's or layout's names is of the page's language. */
const languageAt = () => ['zh', 'ja', 'en', 'ko'].indexOf(language)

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
