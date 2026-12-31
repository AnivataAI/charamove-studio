// The controls every screen is made of. Their looks are in studio.css; nothing here knows figures.

import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { Rgb } from './colour'
import type { IconName } from './Icon'
import type { Command } from './keys'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { css, hueRamp, turned } from './colour'
import { copy } from './copy'
import { Icon } from './Icon'
import { useGround } from './motion'
import { keyCaps } from './keys'
import { mac } from './system'

type Named = Exclude<Command, 'nudge'>

/** A command's keys, each a key cap. */
export function Caps({ command }: { command: Named }) {
  return <span className="caps">{keyCaps(command, mac).map(cap => <kbd key={cap}>{cap}</kbd>)}</span>
}

/** Shown when the pointer rests on what it is in, or the keyboard comes to it. */
export function Tip({ text, command, at = 'end' }: { text: string, command?: Named, at?: 'end' | 'start' | 'middle' | 'above' }) {
  const own = useRef<HTMLSpanElement>(null)
  // Pressed, it has been read: out of the way until the pointer comes back.
  useEffect(() => {
    const button = own.current?.parentElement
    if (!button) return
    const press = () => { button.dataset.told = '' }
    const leave = () => { delete button.dataset.told }
    button.addEventListener('pointerdown', press)
    button.addEventListener('pointerleave', leave)
    return () => {
      button.removeEventListener('pointerdown', press)
      button.removeEventListener('pointerleave', leave)
    }
  }, [])
  return <span ref={own} className={`tip ${at}`} role="tooltip">{text}{command && <Caps command={command} />}</span>
}

export function Button({ children, name, main, quiet, busy, wide, disabled, tip, command, enter, tipAt, onClick }: {
  children: ReactNode
  /** What it is called, when its words alone do not say what it is for. */
  name?: string
  /** The screen's one main action. */
  main?: boolean
  quiet?: boolean
  busy?: boolean
  wide?: boolean
  disabled?: boolean
  tip?: string
  command?: Named
  /** Return does it too: said on the button itself. */
  enter?: boolean
  tipAt?: 'end' | 'start' | 'middle' | 'above'
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button type="button" className={`button${main ? ' main' : ''}${quiet ? ' quiet' : ''}${wide ? ' wide' : ''}`} aria-label={name} disabled={disabled || busy} aria-busy={busy} onClick={onClick}>
      {busy && <span className="spin" aria-hidden />}
      {children}
      {enter && !busy && <span className="return" aria-hidden>{keyCaps('done', mac)}</span>}
      {tip && <Tip text={tip} command={command} at={tipAt} />}
    </button>
  )
}

/** On for as long as it is held down, by the pointer or with Space or Return. */
export function HoldButton({ children, held, disabled, tip, onHold }: { children: ReactNode, held: boolean, disabled: boolean, tip: string, onHold: (held: boolean) => void }) {
  const told = useRef(onHold)
  told.current = onHold
  // Taken away or put out of use under the finger, it is let go of.
  useEffect(() => () => told.current(false), [disabled])
  const isKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter'
  return (
    <button
      type="button"
      className="button quiet hold"
      aria-pressed={held}
      disabled={disabled}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        onHold(true)
      }}
      onPointerUp={() => onHold(false)}
      onLostPointerCapture={() => onHold(false)}
      onKeyDown={event => {
        // Another key with it is a shortcut: its letting go may not be told.
        if (!isKey(event)) return onHold(false)
        event.preventDefault()
        if (!event.repeat) onHold(true)
      }}
      onKeyUp={event => { if (isKey(event)) onHold(false) }}
      onBlur={() => onHold(false)}
    >
      {children}
      <Tip text={tip} />
    </button>
  )
}

export function IconButton({ icon, name, tip = name, command, disabled, pressed, tipAt, onClick }: {
  icon: IconName
  name: string
  /** What it does, when that is more than its name. */
  tip?: string
  command?: Named
  disabled?: boolean
  pressed?: boolean
  tipAt?: 'end' | 'start' | 'above'
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button type="button" className="button quiet icon" aria-label={name} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      <Tip text={tip} command={command} at={tipAt} />
    </button>
  )
}

export function Link({ children, name, expanded, disabled, onClick }: { children: ReactNode, name?: string, expanded?: boolean, disabled?: boolean, onClick: () => void }) {
  return <button type="button" className="link" aria-label={name} aria-expanded={expanded} disabled={disabled} onClick={onClick}>{children}</button>
}

export interface Choice<T extends string> {
  value: T
  name: string
  icon?: IconName
  /** A mark of its own before its name, in place of an icon. */
  mark?: ReactNode
  tip?: string
  command?: Named
  disabled?: boolean
  busy?: boolean
  /** Something is changed in it: a dot, and this said. */
  changed?: string
}

/** A segment's padding, both sides, as studio.css gives it. */
const SEGMENT_PADDING = 16

/** A few to choose one of, in a strip: on one line when they fit, else in even rows. */
export function Segments<T extends string>({ name, value, choices, onPick }: { name: string, value: T, choices: readonly Choice<T>[], onPick: (value: T) => void }) {
  const strip = useRef<HTMLDivElement>(null)
  useGround(strip, value)
  /** How many a row when they do not go in one: half of them, or as many as the longest word lets. 0 is one row. */
  const [across, setAcross] = useState(0)
  // Measured by the words, which folding does not change: the strip and each word are watched, as
  // a word grows when it is chosen (heavier, in most fonts) or busy. A pixel to spare for widths that are not whole.
  useLayoutEffect(() => {
    const element = strip.current
    if (!element) return
    const labels = [...element.querySelectorAll<HTMLElement>(':scope > button > .label')]
    const measure = () => {
      const gap = 2
      const words = labels.map(label => label.getBoundingClientRect().width)
      const needed = words.reduce((sum, word) => sum + word + SEGMENT_PADDING, 0) + gap * (words.length - 1) + 4
      const width = element.getBoundingClientRect().width
      const longest = Math.floor((width - 4) / (Math.max(...words) + gap))
      setAcross(needed <= width + 1 ? 0 : words.length === 3 ? 1 : Math.max(1, Math.min(Math.ceil(words.length / 2), longest)))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    for (const label of labels) watch.observe(label)
    return () => watch.disconnect()
  }, [choices.length])
  return (
    <div ref={strip} className={across ? 'segments folded' : 'segments'} role="group" aria-label={name} style={{ '--across': across || 1 } as CSSProperties}>
      {choices.map(choice => (
        <button key={choice.value} type="button" aria-pressed={choice.value === value} disabled={choice.disabled || choice.busy} onClick={() => onPick(choice.value)}>
          <span className="label">
            {choice.busy && <span className="spin" aria-hidden />}
            {choice.icon && <Icon name={choice.icon} size={16} />}
            {choice.mark}
            {choice.name}
          </span>
          {choice.changed && <i className="dot change" role="img" aria-label={choice.changed} />}
          {choice.tip && <Tip text={choice.tip} command={choice.command} at="middle" />}
        </button>
      ))}
    </div>
  )
}

/** Where a share (0…1) of a 16 px thumb's way is on its track. */
const at = (share: number) => `calc(8px + (100% - 16px) * ${share.toFixed(4)})`

/** A slider's track alone. `middle`: it goes both ways from its middle, or from the value given, which is marked. */
/** `snap`: dragged this near 0, it is at 0; the arrow keys go on from there. */
export function Track({ name, value, min, max, step = 1, middle, snap = 0, disabled, onChange }: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  middle?: boolean | number
  snap?: number
  disabled?: boolean
  onChange: (value: number) => void
}) {
  const byKey = useRef(false)
  const share = Math.min(1, Math.max(0, (value - min) / (max - min)))
  const home = typeof middle === 'number' ? (middle - min) / (max - min) : 0.5
  const [from, to] = middle ? [Math.min(share, home), Math.max(share, home)] : [0, share]
  return (
    <span className="track">
      <i className="fill" style={middle ? { left: at(from), width: `calc((100% - 16px) * ${(to - from).toFixed(4)})` } : { left: 0, width: at(to) }} />
      {middle && <i className="middle" style={{ left: at(home) }} />}
      <input type="range" aria-label={name} min={min} max={max} step={step} value={value} disabled={disabled}
        onKeyDown={() => { byKey.current = true }}
        onPointerDown={() => { byKey.current = false }}
        onChange={event => {
          const read = Number(event.target.value)
          onChange(!byKey.current && Math.abs(read) < snap ? 0 : read)
        }}
      />
    </span>
  )
}

/** A whole number typed in: taken as soon as it reads as one, put right when left. */
export function NumberInput({ name, value, min, max, className, disabled, onChange }: { name: string, value: number, min: number, max: number, className: string, disabled?: boolean, onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <input
      type="number"
      className={className}
      aria-label={name}
      value={typed ?? value}
      min={min}
      max={max}
      disabled={disabled}
      onChange={event => {
        setTyped(event.target.value)
        const read = Math.round(event.target.valueAsNumber)
        if (Number.isFinite(read)) onChange(Math.min(max, Math.max(min, read)))
      }}
      onBlur={() => setTyped(null)}
    />
  )
}

export function Slider({ name, value, min, max, middle, onChange }: { name: string, value: number, min: number, max: number, middle?: boolean | number, onChange: (value: number) => void }) {
  return (
    <div className="slider">
      <span>{name}</span>
      <Track name={name} value={value} min={min} max={max} middle={middle} onChange={onChange} />
      <NumberInput name={copy.numberOf(name)} className="number" value={value} min={min} max={max} onChange={onChange} />
    </div>
  )
}

/** A hue slider whose track is what `colour` becomes at each hue. */
export function HueSlider({ name, value, colour, onChange }: { name: string, value: number, colour: Rgb, onChange: (value: number) => void }) {
  return (
    <div className="slider">
      <span>{name}</span>
      <span className="track hue">
        <i className="ramp" style={{ background: hueRamp(colour) }} />
        <i className="middle" />
        <input type="range" aria-label={name} min={-180} max={180} step={1} value={value} onChange={event => onChange(Number(event.target.value))} />
        <i className="dot" style={{ left: at((value + 180) / 360), background: css(turned(colour, value)) }} />
      </span>
      <NumberInput name={copy.numberOf(name)} className="number" value={value} min={-180} max={180} onChange={onChange} />
    </div>
  )
}

export function Select({ name, value, onChange, children }: { name: string, value: string, onChange: (value: string) => void, children: ReactNode }) {
  return (
    <span className="select">
      <select aria-label={name} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 6.5L8 10l3.5-3.5" /></svg>
    </span>
  )
}

/** A labelled part of a panel; `aside`: a word or a link at its right. `inline`: what it holds goes on the line of its name. */
export function Field({ name, icon, inline, aside, children }: { name: string, icon?: IconName, inline?: boolean, aside?: ReactNode, children: ReactNode }) {
  return (
    <div className={inline ? 'field inline' : 'field'}>
      <div className="title">{icon && <Icon name={icon} size={16} />}<b>{name}</b>{typeof aside === 'string' ? <span>{aside}</span> : aside}</div>
      {children}
    </div>
  )
}
