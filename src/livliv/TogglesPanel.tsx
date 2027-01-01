// The accessories of a LivLiv character in the film, each on or off, and how it moves: for the whole film, and kept with it.

import type { KeyboardEvent, SyntheticEvent } from 'react'
import type { Bench } from '../animate/bench'
import type { Film } from '../animate/document'
import type { Feel, TogglesAndFeel } from './toggles'
import { useEffect, useRef, useState } from 'react'
import { words } from '../animate/copy'
import { Link, NumberInput, Track } from '../controls'
import { copy } from '../copy'
import { ToggleChoices } from './ToggleChoices'
import { FEEL_MOST, FEELS, nextToggles, statesOf, tidyLivLiv } from './toggles'

const isRange = (event: SyntheticEvent) => (event.target as HTMLInputElement).type === 'range'

/** A slider that is kept once it is let go of: the character is made anew each time. */
function FeelSlider({ name, value, most, disabled, onChange }: { name: string, value: number, most: number, disabled: boolean, onChange: (value: number) => void }) {
  const kept = Math.round(Math.min(value, most) * 100)
  const [draft, setDraft] = useState<number | null>(null)
  const draftRef = useRef<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const set = (next: number | null) => {
    draftRef.current = next
    setDraft(next)
  }
  const keep = () => {
    const next = draftRef.current
    set(null)
    if (next !== null && next !== kept) onChange(next / 100)
  }
  const keepRef = useRef(keep)
  keepRef.current = keep
  // Native DOM `change` on `<input type="range">` fires on release even outside the window (including WKWebView/Safari) and after keyboard moves.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onNativeChange = (event: Event) => {
      if ((event.target as HTMLInputElement).type === 'range') keepRef.current()
    }
    el.addEventListener('change', onNativeChange)
    return () => el.removeEventListener('change', onNativeChange)
  }, [])
  const shown = { value: draft ?? kept, min: 0, max: Math.round(most * 100), disabled, onChange: set }
  return (
    <div
      ref={box}
      className="slider"
      onPointerCancel={() => set(null)}
      onKeyDown={(event: KeyboardEvent) => {
        if (!isRange(event) && event.key === 'Enter') (event.target as HTMLInputElement).blur()
      }}
      // Nothing typed is nothing changed.
      onBlur={event => ((event.target as HTMLInputElement).value === '' ? set(null) : keep())}
    >
      <span>{name}</span>
      <Track name={name} step={5} middle={100} {...shown} />
      <NumberInput name={copy.numberOf(name)} className="number" {...shown} />
    </div>
  )
}

export function TogglesPanel({ bench, film, disabled }: { bench: Bench, film: Film, disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const figure = film.figure!
  const can = bench.abilities.get(figure.key)
  const toggles = can?.toggles
  if (!toggles) return null

  // She is made anew at each change; one who could not be is changed again.
  const off = disabled || (bench.member(bench.who)?.package !== figure.package && (bench.state.loading || bench.state.joining))
  const chosen = figure.livliv
  const feel = chosen?.feel ?? {}
  const isOwn = (name: Feel) => feel[name] !== undefined && feel[name] !== 1
  const states = statesOf(toggles, chosen?.toggles)

  const set = (next: TogglesAndFeel) => {
    const { livliv: _, ...rest } = figure
    const livliv = tidyLivLiv({ ...chosen, ...next })
    const made = livliv ? { ...rest, livliv } : rest
    bench.perform([bench.who === undefined ? { do: 'film', set: { figure: made } } : { do: 'cast', who: bench.who, set: { figure: made } }], 'figure', { said: true })
  }
  const setFeel = (name: Feel, value: number) => {
    const { [name]: _, ...others } = feel
    // As its file has it is not said.
    set({ feel: value === 1 ? others : { ...others, [name]: value } })
  }
  const toggle = (patch: Readonly<Record<string, boolean>>) => set({ toggles: nextToggles(toggles, chosen?.toggles, patch) })
  const slider = (name: Feel) => (
    can?.felt?.[name] !== 0 && <FeelSlider key={name} name={words.livlivFeels[name]} most={can?.felt?.[name] ?? FEEL_MOST} value={feel[name] ?? 1} disabled={off} onChange={value => setFeel(name, value)} />
  )
  return (
    <div className="livliv-own">
      {toggles.length > 0 && (
        <div className="livliv-own-section">
          <div className="livliv-own-head"><b>{words.rows.toggle}</b></div>
          <ToggleChoices slots={toggles} states={states} disabled={off} onSet={toggle} />
          {film.segments.some(({ part }) => part === 'toggle') && <p className="hint">{words.livlivAccessoriesTimed}</p>}
        </div>
      )}
      <div className="livliv-own-section">
        <div className="livliv-own-head">
          <b>{words.livlivFeel}{!open && FEELS.some(isOwn) && <i className="livliv-feel-dot" aria-hidden />}</b>
          <span className="livliv-own-links">
            {open && FEELS.some(isOwn) && <Link disabled={off} onClick={() => set({ feel: undefined })}>{words.livlivFeelReset}</Link>}
            <Link expanded={open} onClick={() => setOpen(!open)}>{open ? words.livlivFeelClose : words.livlivFeelOpen}</Link>
          </span>
        </div>
        {open && <div className="livliv-feel-sliders">{FEELS.map(slider)}</div>}
      </div>
    </div>
  )
}
