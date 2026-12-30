// The shots: how near the picture is, from the playhead on, and each of them to go to; and what there is to
// change of one.

import type { ReactNode } from 'react'
import type { Bench, BenchState } from './bench'
import type { Framing } from './camera'
import type { Changing } from './changing'
import type { Film, Move, Segment } from './document'
import type { Run } from './figureRun'
import type { Act } from './Inspector'
import { useMemo } from 'react'
import { Button, Field, Segments, Slider } from '../controls'
import { Drawing } from '../Icon'
import { seenAt } from './adding'
import { aimedBy, aimOf, comesIn, cutsOthers, enlarged, framingsOf, keysOfMove, nearestFor, shotAt, shotsOf, SOFT } from './camera'
import { callOf, everyone, filmOf, idOf, placesOf, standing, wholeFilm, whoOf } from './cast'
import { aimSet, easedAt, isAimedByKeys, momentOf, OF_AIM, setOf, setTo, shotThen, turnedAt } from './changing'
import { clock, words } from './copy'
import { FRAMINGS, MOVES } from './document'
import { EaseOn, KeyButton, nearestSeen, nearIn, seenHere, useNow } from './Keyed'
import { isAround } from './lens'
import { MoveIcon } from './MoveIcon'
import { pulseOf } from './pulse'
import { Seconds } from './Seconds'
import { GLIDE, shotHere } from './shots'
import { Rows } from '../motion'

/** Her in the picture's frame, as near as the shot is. */
const FRAMED = (her: ReactNode) => <><rect x="2.5" y="4" width="19" height="16" rx="2" />{her}</>
const DRAWN: Record<string, ReactNode> = {
  whole: FRAMED(<><circle cx="12" cy="9.2" r="1.5" /><path d="M9 20v-4.200a3 3 0 016 0V20" /></>),
  waist: FRAMED(<><circle cx="12" cy="9.8" r="2.4" /><path d="M7 20a5 5 0 0110 0" /></>),
  bust: FRAMED(<><circle cx="12" cy="11" r="3.5" /><path d="M6 20c1.500-3.400 10.500-3.400 12 0" /></>),
  close: FRAMED(<><circle cx="12" cy="12.2" r="5.4" /><path d="M10 11.500v.01M14 11.500v.01M10.500 14.500c.8.700 2.200.700 3 0" /></>),
  still: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="M12 12v.01" strokeWidth="2.6" /></>,
  in: <path d="M4 4l5.500 5.500M9.500 5.500v4h-4M20 4l-5.500 5.500M14.500 5.500v4h4M4 20l5.500-5.500M9.500 18.500v-4h-4M20 20l-5.500-5.500M14.500 18.500v-4h4" />,
  out: <path d="M10 10L4 4M4 8V4h4M14 10l6-6M20 8V4h-4M10 14l-6 6M4 16v4h4M14 14l6 6M20 16v4h-4" />,
  'around-left': <><circle cx="12" cy="10" r="3" /><path d="M20 13c1.500 3-3 5.500-8 5.500S2.500 16 4 13M4 13l-1.500 3M4 13l3.200 1" /></>,
  'around-right': <><circle cx="12" cy="10" r="3" /><path d="M4 13c-1.500 3 3 5.500 8 5.500s9.500-2.500 8-5.500M20 13l1.500 3M20 13l-3.200 1" /></>,
}
const ARROWS: Partial<Record<string, string>> = { left: 'turn-left', right: 'turn-right', up: 'up', down: 'down' }

/** What a shot or its way of moving looks like. */
export function ShotIcon({ kind, size = 18 }: { kind: string, size?: number }) {
  return ARROWS[kind] ? <MoveIcon part="head" kind={ARROWS[kind]} size={size} /> : <Drawing size={size}>{DRAWN[kind]}</Drawing>
}

/** What a shot is called: how near it is, and how it moves. */
export const shotName = ({ kind, move }: Pick<Segment, 'kind' | 'move'>) => (move ? `${words.framings[kind]} · ${words.shotMoves[move]}` : words.framings[kind])

function Picks<K extends string>({ name, kinds, names, value, disabled, onPick }: { name: string, kinds: readonly K[], names: Record<string, string>, value?: K | null, disabled?: boolean, onPick: (kind: K) => void }) {
  return (
    <div className={kinds.length === 9 ? 'moves thirds' : 'moves'} role="toolbar" aria-label={name}>
      {kinds.map(kind => <button key={kind} type="button" aria-pressed={value === undefined ? undefined : kind === value} data-carry={value === undefined ? '' : undefined} disabled={disabled} onClick={() => onPick(kind)}><ShotIcon kind={kind} /><em>{names[kind]}</em></button>)}
    </div>
  )
}

/** The kinds there are for her in this film, and `also` the one chosen. */
export function kindsOf(film: Film, run: Run | null | undefined, also?: string): Framing[] {
  const framings = run ? framingsOf(film, run) : {}
  return FRAMINGS.filter(kind => kind === 'whole' || kind === also || framings[kind] !== undefined)
}

export function ShotList({ bench, state, film, act, onChoose, onMake }: { bench: Bench, state: BenchState, film: Film, act: Act, onChoose: (id: string) => void, onMake: () => void }) {
  const shots = shotsOf(film)
  const { her } = state
  // Those there are wherever she stands in it.
  const kinds = useMemo(() => {
    const all = new Set(placesOf(film).flatMap(stand => kindsOf({ ...film, stand }, her?.run)))
    return FRAMINGS.filter(kind => all.has(kind))
  }, [film.frame, film.stand, film.segments, her])
  /** With something said, its pauses are where another shot may come. */
  const said = film.words !== undefined || film.segments.some(({ kind }) => kind === 'voice')
  const here = (kind: Framing) => {
    const steps = shotHere(film, kind, bench.time, bench.who, shot => bench.cutsOthers(film, shot))
    // It is that already.
    const [id] = steps.length === 0 ? [shotAt(film, bench.time)?.id] : act(steps, 'shot').filter(id => bench.view!.segments.some(each => each.id === id && each.kind === kind && each.row === 'camera'))
    if (id) onChoose(id)
  }
  return (
    <>
      <Field name={words.shotHere} aside={words.shotHereHow}>
        <Picks name={words.shotHere} kinds={kinds} names={words.framings} disabled={!her} onPick={here} />
      </Field>
      {shots.length === 0
        ? said && (
          <>
            <p className="hint">{words.shotsHow}</p>
            <Button main busy={state.hearing} disabled={state.hearing || !her} onClick={onMake}>{state.hearing ? words.fitting : words.makeShots}</Button>
          </>
        )
        : (
            <Field name={words.shots}>
              <Rows className="captions shots">
                {shots.map(shot => (
                  <li key={shot.id}>
                    <button type="button" className="row" onClick={() => { bench.seek(Math.min(film.seconds, seenAt(shot))); onChoose(shot.id) }}>
                      <time>{clock(shot.start)}</time><ShotIcon kind={shot.kind} size={16} /><span className="name">{shotName(shot)}{everyone(wholeFilm(film)).length > 1 && ` · ${callOf(wholeFilm(film), shot.who)}`}</span>
                    </button>
                  </li>
                ))}
              </Rows>
              <div className="pair">
                {said && <Button wide busy={state.hearing} disabled={state.hearing || !her} onClick={onMake}>{words.againShots}</Button>}
                <Button wide onClick={() => act(shots.map(({ id }) => ({ do: 'remove', id })), 'remove')}>{words.noShots}</Button>
              </div>
            </Field>
          )}
    </>
  )
}

/** What is left of `turn` where a shot leans `roll` to begin with: both together no farther than it can. */
const leanLeft = (turn: number | undefined, roll: number) => (turn === undefined ? undefined : Math.max(-20, Math.min(20, roll + turn)) - roll || undefined)

type Change = (change: Partial<Omit<Segment, 'id' | 'source'>>, name: string) => void

/** What a shot is of, how it moves and how it comes. */
export function ShotFraming({ bench, state, film, shot: whole, onChange }: { bench: Bench, state: BenchState, film: Film, shot: Segment, onChange: Change }) {
  const her = state.her?.run ?? null
  const byKeys = isAimedByKeys(whole)
  const now = nearestSeen(film, whole, useNow(bench, whole.keys !== undefined))
  const within = nearIn(film)
  /** As it is aimed, and leans, at the moment that is looked at. */
  const shot = shotThen(whole, now)
  /** Sets it there where it is set at moments, else all along. */
  const setNow = (values: Partial<Record<Changing, number>>, name: string) => {
    const time = whole.keys ? seenHere(bench, film, whole) : now
    onChange((name === 'lean' ? setTo : aimSet)(whole, values, time, within), whole.keys ? `${name} ${momentOf(whole, time)}` : name)
  }
  /** Sets how it is aimed at this moment, or no more; one that moves by itself does so by moments from then on. */
  const keyAim = () => {
    const time = seenHere(bench, film, whole)
    if (her && shot.move && !isAround(shot.move)) return onChange(keysOfMove(film, her, whole), 'key aim')
    onChange(turnedAt(whole, OF_AIM, time, within), `key aim ${momentOf(whole, time)}`)
  }
  const aimed = OF_AIM.map(name => setOf(whole, name, now, within))
  const leaning = setOf(whole, 'roll', now, within)
  const seen = her && aimOf(film, her, shot)
  const zoom = seen ? film.frame.width / seen.width : 1
  const aim = (by: { x?: number, y?: number, zoom?: number }, name: string) => { if (her) setNow(aimedBy(film, her, shot, by), name) }
  /** How far across the picture, or down it, the middle of what is seen is. */
  const at = seen && { x: Math.round((seen.x + seen.width / 2) / film.frame.width * 100), y: Math.round((seen.y + seen.height / 2) / film.frame.height * 100) }
  /** There is nothing beside the whole. */
  const edge = 50 / zoom
  const slides = zoom > 1.02
  const all = film.others ? everyone(wholeFilm(film)) : []
  /** Another shot than it was: the others are in it unless it would cut one off. */
  const other = (set: Partial<Segment>, name: string) => {
    const plain = { ...set, zoom: undefined, x: undefined, y: undefined, ...(byKeys ? { keys: { x: [], y: [], zoom: [] } } : {}) }
    onChange({ ...plain, ...(all.length > 1 ? { alone: her && cutsOthers(film, her, { ...shot, ...plain, keys: undefined }) ? true : undefined } : {}) }, name)
  }
  return (
    <>
      {all.length > 1 && shot.kind !== 'whole' && (
        <Field name={words.shotOf}>
          <Segments name={words.shotOf} value={idOf(shot.who)} choices={all.map(who => ({ value: idOf(who), name: callOf(wholeFilm(film), who) }))} onPick={id => other({ who: whoOf(id) }, 'who')} />
        </Field>
      )}
      {all.length > 1 && shot.kind !== 'whole' && (
        <Field name={words.inShot}>
          <Segments name={words.inShot} value={shot.alone ? 'out' : 'in'} choices={(['in', 'out'] as const).map(way => ({ value: way, name: words.inShotWays[way] }))} onPick={way => onChange({ alone: way === 'out' || undefined }, 'alone')} />
        </Field>
      )}
      <Picks name={words.what} kinds={kindsOf(standing(filmOf(film, shot.who), shot.start), her?.cast?.get(shot.who) ?? her, shot.kind)} names={words.framings} value={shot.kind as Framing} onPick={kind => { if (kind !== shot.kind || !byKeys) other({ kind }, 'kind') }} />
      {her && seen && at && (
        <Field name={words.aim} aside={<KeyButton name={words.aim} on={aimed.every(({ on }) => on)} any={byKeys} onClick={keyAim} />}>
          <p className="hint">{slides ? words.aimHow : words.nearHow}</p>
          <Slider name={words.near} value={Math.round(zoom * 100)} min={100} max={Math.round(nearestFor(film, her, shot) * 100)} onChange={value => aim({ zoom: value / 100 }, 'zoom')} />
          {slides && <Slider name={words.across} value={at.x} min={Math.round(edge)} max={Math.round(100 - edge)} onChange={value => aim({ x: (value - at.x) / 100 * zoom }, 'x')} />}
          {slides && <Slider name={words.high} value={at.y} min={Math.round(edge)} max={Math.round(100 - edge)} onChange={value => aim({ y: (value - at.y) / 100 * zoom }, 'y')} />}
          {aimed[0].on && !aimed[0].last && <EaseOn name={words.aim} ease={aimed[0].ease} onPick={ease => onChange({ keys: Object.assign({}, ...OF_AIM.map(name => (whole.keys?.[name] ? easedAt(whole, name, now, ease, within).keys : {}))) }, `ease aim ${momentOf(whole, now)}`)} />}
          {enlarged(film, whole, her) > SOFT && <p className="hint">{words.soft}</p>}
        </Field>
      )}
      <Field name={words.shotMove}>
        <Picks name={words.shotMove} kinds={['still', ...MOVES] as const} names={words.shotMoves} value={shot.move ?? (byKeys ? null : 'still')} onPick={move => onChange({ move: move === 'still' ? undefined : move as Move, ...(byKeys && !(move === 'still' ? whole.move : isAround(move as Move)) ? { x: shot.x, y: shot.y, zoom: shot.zoom, keys: { x: [], y: [], zoom: [] } } : {}) }, 'move')} />
        {shot.move && <Slider name={words.amount} value={Math.round(shot.amount * 100)} min={0} max={100} onChange={value => onChange({ amount: value / 100 }, 'amount')} />}
        <div className="keyed">
          <Slider name={words.lean} value={Math.round(shot.roll ?? 0)} min={-20} max={20} middle onChange={roll => (whole.keys?.roll ? setNow({ roll }, 'lean') : onChange({ roll: roll || undefined, turn: leanLeft(shot.turn, roll) }, 'lean'))} />
          <KeyButton name={words.lean} on={leaning.on} any={leaning.any} onClick={() => {
            const time = seenHere(bench, film, whole)
            const ease = whole.ease && whole.ease !== 'soft' ? { ease: whole.ease } : {}
            onChange(whole.turn ? { turn: undefined, keys: { roll: [{ at: 0, value: whole.roll ?? 0, ...ease }, { at: whole.duration, value: (whole.roll ?? 0) + whole.turn }] } } : turnedAt(whole, ['roll'], time, within), `key lean ${momentOf(whole, time)}`)
          }} />
        </div>
        {leaning.on && !leaning.last && <EaseOn name={words.lean} ease={leaning.ease} onPick={ease => onChange(easedAt(whole, 'roll', now, ease, within), `ease lean ${momentOf(whole, now)}`)} />}
        {!!(shot.roll || shot.turn) && !leaning.any && <Slider name={words.leanBy} value={shot.turn ?? 0} min={-20 - Math.abs(shot.roll ?? 0)} max={20 + Math.abs(shot.roll ?? 0)} middle onChange={turn => onChange({ turn: leanLeft(turn, shot.roll ?? 0) }, 'lean')} />}
        <Slider name={words.depth} value={Math.round((shot.depth ?? 0) * 100)} min={0} max={100} onChange={value => onChange({ depth: value / 100 || undefined }, 'depth')} />
        <Slider name={words.byHand} value={Math.round((shot.hand ?? 0) * 100)} min={0} max={100} onChange={value => onChange({ hand: value / 100 || undefined }, 'hand')} />
        {(shot.beat || pulseOf(film)) && <Slider name={words.onBeat} value={Math.round((shot.beat ?? 0) * 100)} min={0} max={100} onChange={value => onChange({ beat: value / 100 || undefined }, 'beat')} />}
      </Field>
    </>
  )
}

/** How it comes after the one before: at once, or passing into it. */
export function ShotComing({ film, shot, onChange }: { film: Film, shot: Segment, onChange: Change }) {
  // The film begins with it: there is nothing before.
  if (shot.start < 0.001) return null
  const takes = comesIn(film, shot) === 0 ? 0 : shot.fadeIn || comesIn(film, shot)
  const passes = takes > 0
  return (
    <Field name={words.shotComes}>
      <Segments name={words.shotComes} value={passes ? 'pass' : 'cut'} choices={(['cut', 'pass'] as const).map(way => ({ value: way, name: words.shotWays[way] }))} onPick={way => onChange({ fadeIn: way === 'cut' ? undefined : Math.min(GLIDE, shot.duration / 2) }, 'fadeIn')} />
      {passes && <Seconds name={words.shotTakes} value={takes} min={0.1} max={Math.min(10, shot.duration)} onChange={fadeIn => onChange({ fadeIn }, 'fadeIn')} />}
    </Field>
  )
}
