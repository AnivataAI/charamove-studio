// The bar at the stage's foot: how she is held and lit while she is looked over. Nothing here changes
// the figure. Each word opens a strip of choices above the bar; what is not as she stands has a dot.

import type { PointerEvent, ReactNode } from 'react'
import type { IconName } from './Icon'
import type { Anime25DDriver } from '@charamove/player'
import type { Fine, FineName, Gestures, Head, Held } from './looking'
import type { Look } from './looks'
import { useEffect, useRef, useState } from 'react'
import { kindName, words } from './animate/copy'
import { CONTROLS } from './animate/motion'
import { Button, IconButton, Segments, Tip, Track } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { AT_REST, canGesture, FACE_GROUPS, FINE_NAMES, fineIn, fineWith, GESTURES, HABITS, handFor, HANDS, isAtRest, isFine, LIGHTS, MOUTHS, SLANTED, TRIALS, withinReach } from './looking'
import { isLook, SIGNS } from './looks'
import type { Move, Tried } from './moves'
import type { Via, Way } from './shifts'
import { TRIED, triedMove } from './moves'
import { faceSaid, handsSaid, headSaid, heldSaid, viaSaid } from './names'
import { SHIFTS, VIAS_SHOWN } from './shifts'
import { Passing } from './motion'

/** What of her a strip is open for. */
export type Looked = 'head' | 'hand' | 'moves' | 'face' | 'mouth' | 'fine' | 'light'

/** A slider dragged this near its middle is at it. */
const MIDDLE = 0.04

export function LookBar({ held, gestures, looks, stops, touring, open: asked, lightOnly, quiet, lifts, controls, driver, way, onOpen, onHold, onWay, onDo, onShake, onTour, onStop }: {
  held: Held
  /** What her hands were drawn doing. */
  gestures: Gestures
  /** The looks and signs she was drawn for. */
  looks: readonly Look[]
  /** All there is to go through. */
  stops: readonly Held[]
  /** Which of them is shown, while they are gone through (./useTour.ts). */
  touring: number | null
  open: Looked | null
  /** A tool holds her as it needs her: only the light on her is for the user to set. */
  lightOnly: boolean
  /** She is held still, out of the wind too. */
  quiet: boolean
  /** The arms that come up by themselves. */
  lifts: readonly ('L' | 'R')[]
  /** What of her is set by itself. */
  controls: readonly string[]
  /** What she is set to as she is held. */
  driver: Partial<Anime25DDriver>
  /** How she gets from one face to the next. */
  way: Way
  onOpen: (looked: Looked | null) => void
  onHold: (held: Held) => void
  onWay: (way: Way) => void
  /** Has her do it once. */
  onDo: (move: Move) => void
  onShake: () => void
  onTour: () => void
  onStop: () => void
}) {
  const open = lightOnly && asked !== 'light' ? null : asked
  const foot = useRef<HTMLDivElement>(null)
  const told = useRef(onOpen)
  told.current = onOpen
  /** Whether a pointer is down: known before the strip closes for it. */
  const pressed = useRef(false)
  useEffect(() => {
    const down = () => { pressed.current = true }
    const up = () => { pressed.current = false }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [])
  // Pressed anywhere else, the strip is done with.
  useEffect(() => {
    if (!open) return
    const press = (event: Event) => { if (event.target instanceof Node && !foot.current?.contains(event.target)) told.current(null) }
    window.addEventListener('pointerdown', press, true)
    return () => window.removeEventListener('pointerdown', press, true)
  }, [open])

  const hold = (next: Partial<Held>) => onHold({ ...held, ...next })
  if (touring !== null) {
    const at = Math.min(touring, stops.length - 1)
    return (
      <div className="looks">
        <div className="float look-bar touring">
          <Button onClick={onStop}>{copy.tourStop}</Button>
          <span className="tour-way"><i style={{ width: `${100 * (at + 1) / stops.length}%` }} /></span>
          <b>{heldSaid({ ...stops[at], wind: false, light: 'off' })}</b>
          <span className="hint">{at + 1} / {stops.length}</span>
        </div>
      </div>
    )
  }

  const made = GESTURES.filter(gesture => handFor(gestures, gesture, 'both'))
  const chips: { looked: Looked, name: string, tip?: string, value: string | null }[] = [
    // One drawn with no gestures has no hands to raise.
    ...(made.length > 1 ? [{ looked: 'hand' as const, name: copy.gestureName, value: handsSaid(held) }] : []),
    { looked: 'moves', name: copy.movesName, value: null },
    { looked: 'face', name: copy.faceName, value: faceSaid(held) },
    { looked: 'mouth', name: copy.mouthName, value: held.mouth === 'rest' ? null : kindName(held.mouth) },
    { looked: 'fine', name: copy.fineName, value: isFine(held) || [...HABITS, ...TRIALS].some(name => held[name] !== undefined) ? copy.on : null },
    { looked: 'light', name: copy.lightName, value: held.light === 'off' ? null : copy.lights[held.light] },
  ]
  const chip = ({ looked, name, tip, value }: typeof chips[number]) => (
    <Act key={looked} icon={looked} name={name} tip={value === null ? tip : undefined} value={value} open={open === looked} onClick={() => onOpen(open === looked ? null : looked)} />
  )
  return (
    <div className="looks" ref={foot}>
      {open === 'head' && (
        <Passing className="float look-pop head" role="group" aria-label={copy.turn}>
          <HeadPad head={held} onTurn={hold} />
          <div className="slider ends"><span>{copy.tilt}</span><Track name={copy.tilt} min={-1} max={1} step={0.01} middle value={held.headRoll} snap={MIDDLE} onChange={headRoll => hold({ headRoll })} /></div>
        </Passing>
      )}
      {open === 'hand' && (
        <Passing className="float look-pop">
          {/* One the chosen hand was not drawn with is made with the hand that was. */}
          <Segments name={copy.gestureName} value={held.gesture} choices={made.map(value => ({ value, name: copy.gestures[value] }))} onPick={gesture => hold({ gesture, hand: handFor(gestures, gesture, held.hand) ?? held.hand })} />
          {held.gesture !== 'rest' && <Segments name={copy.handName} value={held.hand} choices={HANDS.map(value => ({ value, name: copy.hands[value], disabled: !canGesture(gestures, held.gesture, value) }))} onPick={hand => hold({ hand })} />}
        </Passing>
      )}
      {open === 'moves' && (
        <Passing className="float look-pop moves-once" role="group" aria-label={copy.movesName}>
          {(Object.keys(TRIED) as Tried[]).map(kind => {
            const can = kind !== 'beat' || lifts.length > 0
            return <button key={kind} type="button" disabled={!can} title={can ? undefined : copy.armsHang} onClick={() => onDo({ ...triedMove(kind), ...(kind === 'beat' && !lifts.includes('R') ? { side: 'left' as const } : {}) })}>{copy.moves[kind]}</button>
          })}
        </Passing>
      )}
      {open === 'face' && (
        <Passing className="float look-pop faces" role="group" aria-label={copy.faceName}>
          {/* Pressed again, she is as before. */}
          {(['living', 'still'] as const).map(group => (
            <Row key={group} name={copy.faceGroups[group]}>
              {FACE_GROUPS[group].map(face => <Pick key={face} kind={face} on={held.face === face} can={!isLook(face) || looks.includes(face)} onPick={() => hold({ face: held.face === face ? 'rest' : face })} />)}
            </Row>
          ))}
          <Row name={copy.faceGroups.signs}>
            {SIGNS.map(sign => <Pick key={sign} kind={sign} on={held.sign === sign} can={looks.includes(sign)} onPick={() => hold({ sign: held.sign === sign ? undefined : sign })} />)}
          </Row>
          {/* Picked, the face she makes is gone to that way once more. */}
          <div className="face-ways">
            <span>{copy.shiftName}</span>
            <Segments name={copy.shiftName} value={way.shift} choices={SHIFTS.map(value => ({ value, name: copy.shifts[value] }))} onPick={shift => onWay({ ...way, shift })} />
            <span>{copy.viaName}</span>
            <Segments<Via | 'none'> name={copy.viaName} value={way.via ?? 'none'} choices={(['none', ...VIAS_SHOWN] as const).map(value => ({ value, name: viaSaid(value) }))} onPick={via => onWay({ ...way, via: via === 'none' ? undefined : via })} />
          </div>
        </Passing>
      )}
      {open === 'mouth' && <Passing className="float look-pop"><Segments name={copy.mouthName} value={held.mouth} choices={MOUTHS.map(value => ({ value, name: value === 'rest' ? copy.mouthRest : kindName(value) }))} onPick={mouth => hold({ mouth })} /></Passing>}
      {open === 'fine' && <FinePanel held={held} pressed={pressed} driver={driver} controls={controls} quiet={quiet} onHold={onHold} />}
      {open === 'light' && <Passing className="float look-pop"><Segments name={copy.lightName} value={held.light} choices={LIGHTS.map(value => ({ value, name: copy.lights[value] }))} onPick={light => hold({ light })} /></Passing>}
      <div className="float look-bar" role="toolbar" aria-label={copy.looking}>
        {!lightOnly && (
          <>
            {chip({ looked: 'head', name: copy.turn, tip: copy.headPad, value: headSaid(held) })}
            <Track name={copy.turn} min={-1} max={1} step={0.01} middle value={held.headYaw} snap={MIDDLE} onChange={headYaw => onHold(withinReach({ ...held, headYaw }, 'headYaw'))} />
          </>
        )}
        {chips.filter(({ looked }) => !lightOnly || looked === 'light').map(chip)}
        {!lightOnly && (
          <>
            <Act icon="wind" name={copy.wind} value={held.wind ? copy.on : null} pressed={held.wind} disabled={quiet} onClick={() => hold({ wind: !held.wind })} />
            <hr />
            <Act icon="shake" name={copy.shake} tip={copy.shakeTip} onClick={onShake} />
            <Act icon="tour" name={copy.tour} tip={copy.tourTip} onClick={onTour} />
            <Act icon="rest" name={copy.benchRest} disabled={isAtRest(held)} onClick={() => onHold(AT_REST)} />
          </>
        )}
      </div>
    </div>
  )
}

const FINE_GROUPS = ['gaze', 'face', 'mouth', 'body', 'arms', 'hair'] as const

/** What she does by herself, and each thing of her by itself: a tab for each part. The tabs stay where they are as what is over them grows. */
function FinePanel({ held, pressed, driver, controls, quiet, onHold }: { held: Held, pressed: { readonly current: boolean }, driver: Partial<Anime25DDriver>, controls: readonly string[], quiet: boolean, onHold: (held: Held) => void }) {
  const [group, setGroup] = useState<(typeof FINE_GROUPS)[number]>('gaze')
  const names = FINE_NAMES.filter(name => CONTROLS[name].group === group)
  const panel = useRef<HTMLDivElement>(null)
  // What is pressed on her as this closes is where it is pressed: she goes back only once it is let go.
  const raised = group === 'body' || group === 'arms'
  useEffect(() => {
    const stage = panel.current?.closest<HTMLElement>('.stage')
    if (!raised || !stage) return
    stage.dataset.raised = ''
    return () => {
      if (!pressed.current) return void delete stage.dataset.raised
      const lower = () => {
        window.removeEventListener('pointerup', lower, true)
        window.removeEventListener('pointercancel', lower, true)
        // What the press was for is done by then; opened anew, she stays.
        setTimeout(() => { if (!stage.querySelector('.look-pop.fine:not(.leaving):is([data-group="body"], [data-group="arms"])')) delete stage.dataset.raised }, 50)
      }
      window.addEventListener('pointerup', lower, true)
      window.addEventListener('pointercancel', lower, true)
    }
  }, [raised, pressed])
  return (
    <Passing ref={panel} className="float look-pop fine" data-group={group} role="group" aria-label={copy.fineName}>
      <div className="fines">
        {names.map(name => <FineRow key={name} name={name} fine={held.fine} driver={driver} can={controls.includes(name)} onSet={value => onHold(fineWith(held, name, value))} />)}
      </div>
      <Segments name={copy.fineName} value={group} choices={FINE_GROUPS.map(value => ({ value, name: words.controlGroups[value] }))} onPick={setGroup} />
      <div className="habits">
        {HABITS.map(name => <button key={name} type="button" aria-pressed={held[name] !== false} disabled={quiet} onClick={() => onHold({ ...held, [name]: held[name] === false ? undefined : false })}>{copy.habits[name]}</button>)}
        {TRIALS.map(name => <button key={name} type="button" aria-pressed={held[name] === true} disabled={quiet} onClick={() => onHold({ ...held, [name]: held[name] ? undefined : true })}>{copy.habits[name]}</button>)}
      </div>
    </Passing>
  )
}

/** One of them: as it is set, or as the rest has it, and what gives it back to that. */
function FineRow({ name, fine, driver, can, onSet }: { name: FineName, fine: Fine | undefined, driver: Partial<Anime25DDriver>, can: boolean, onSet: (value: number | null) => void }) {
  const { min, max } = CONTROLS[name]
  const [set, said] = [fine?.[name], words.controls[name]]
  const value = Math.round(Math.max(min, Math.min(max, set ?? fineIn(name, driver))) * 100) / 100
  return (
    <div className="slider fine-row" title={can ? undefined : words.controlNot}>
      <span>{said}</span>
      <Track name={said} min={min} max={max} step={0.01} middle={min === -max} snap={min === -max ? MIDDLE : 0} value={value} disabled={!can} onChange={onSet} />
      <b>{value}</b>
      <IconButton icon="rest" name={copy.fineReset(said)} disabled={set === undefined} onClick={() => onSet(null)} />
    </div>
  )
}

/** One group of faces: its name, and the words to pick from. */
const Row = ({ name, children }: { name: string, children: ReactNode }) => <div className="face-row" role="group" aria-label={name}><span>{name}</span><div>{children}</div></div>
const Pick = ({ kind, on, can, onPick }: { kind: string, on: boolean, can: boolean, onPick: () => void }) => <button type="button" aria-pressed={on} disabled={!can} title={can ? undefined : copy.notDrawn} onClick={onPick}>{copy.faces[kind]}</button>

/** A word under its icon; `value`: what it is set to, when that is not how she stands. */
function Act({ icon, name, tip, value = null, open, pressed, disabled, onClick }: { icon: IconName, name: string, tip?: string, value?: string | null, open?: boolean, pressed?: boolean, disabled?: boolean, onClick: () => void }) {
  const said = value === null ? name : copy.setTo(name, value)
  return (
    <button type="button" className="look" aria-label={said} aria-expanded={open} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      <em>{name}</em>
      {value !== null && <i className="dot" />}
      <Tip text={tip ?? said} at="above" />
    </button>
  )
}

/** Turned this near one of the pad's dots, the head is at it. */
const NEAR = 0.14
/** The pad's dots: straight, and as far as the head goes each way (looking.ts, withinReach). */
const STOPS = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => (x && y ? [x * SLANTED, y * SLANTED] : [x, y]) as [number, number]))

/** The head where the pad is pressed: at the dot there, or level where it is all but level. */
function pressed(x: number, y: number): Pick<Head, 'headYaw' | 'headPitch'> {
  const { headYaw, headPitch } = withinReach({ headYaw: x, headPitch: y })
  const stop = STOPS.find(([a, b]) => Math.hypot(headYaw - a, headPitch - b) < NEAR)
  if (stop) return { headYaw: stop[0], headPitch: stop[1] }
  const near = (value: number) => (Math.abs(value) < NEAR ? 0 : Math.round(value * 100) / 100)
  return { headYaw: near(headYaw), headPitch: near(headPitch) }
}
/** How far of the pad's half the head goes, across and down. */
const ACROSS = 0.84
const DOWN = 0.8

/** The head turned and lifted at once: a point dragged on a pad, or moved with the arrow keys. */
function HeadPad({ head, onTurn }: { head: Head, onTurn: (head: Partial<Head>) => void }) {
  const turn = (event: PointerEvent<HTMLElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    onTurn(pressed(((event.clientX - left) / width * 2 - 1) / ACROSS, (1 - (event.clientY - top) / height * 2) / DOWN))
  }
  const at = (x: number, y: number) => ({ left: `${50 + 50 * ACROSS * x}%`, top: `${50 - 50 * DOWN * y}%` })
  return (
    <div
      className="head-pad"
      role="slider"
      tabIndex={0}
      aria-label={copy.headPad}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={head.headYaw}
      aria-valuetext={headSaid(head) ?? copy.mouthRest}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        turn(event)
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) turn(event) }}
      onKeyDown={event => {
        const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[event.key]
        if (!by || event.metaKey || event.ctrlKey || event.altKey) return
        event.preventDefault()
        // Not the studio's: there they choose a piece.
        event.stopPropagation()
        const step = (value: number, way: number) => Math.max(-1, Math.min(1, Math.round((value + way * 0.2) * 100) / 100))
        onTurn(withinReach({ headYaw: step(head.headYaw, by[0]), headPitch: step(head.headPitch, by[1]) }, by[0] ? 'headYaw' : 'headPitch'))
      }}
    >
      {STOPS.map(([x, y]) => <s key={`${x} ${y}`} style={at(x, y)} />)}
      <span className="up">{copy.poses['pitch-up']}</span>
      <span className="down">{copy.poses['pitch-down']}</span>
      <span className="left">{copy.leftward}</span>
      <span className="right">{copy.rightward}</span>
      <i style={at(head.headYaw, head.headPitch)} />
    </div>
  )
}
