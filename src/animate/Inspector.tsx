// What there is to change: of the segment chosen; with none chosen, moves to add and the picture's
// own settings.

import type { ReactNode } from 'react'
import type { IconName } from '../Icon'
import type { Bench, BenchState } from './bench'
import type { Step } from './commands'
import type { Ease, Film, Part, Segment, Side } from './document'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Button, Field, IconButton, NumberInput, Segments, Slider } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { canGesture, handFor, LIGHTS } from '../looking'
import { usual } from './adding'
import { kindName, words } from './copy'
import { endOf, KINDS, PARTS, SHORTEST } from './document'
import { MOUTH_SHAPES } from './mouthShapes'
import { MoveIcon } from './MoveIcon'
import { roomFor } from './room'
import { ARM_TIME, fadesOf, peakOf, swings } from './sample'

export const PART_ICONS: Record<Part, IconName> = { head: 'head', body: 'body', face: 'face', gaze: 'gaze', gesture: 'hand', light: 'light' }
const SIZES: Record<string, IconName> = { '1920x1080': 'wide', '1080x1920': 'tall', '1080x1080': 'square' }

/** Which moves are picked, and in what order: the head's lie as she goes. */
const AROUND = ['up-left', 'up', 'up-right', 'turn-left', '', 'turn-right', 'down-left', 'down', 'down-right']

const nameOf = (part: string | undefined, kind: string) => (part === 'light' && kind !== 'wind' ? copy.lights[kind as (typeof LIGHTS)[number]] ?? kind : kindName(kind, part))

export function Inspector({ bench, state, film, chosen, onChoose, onError }: {
  bench: Bench
  state: BenchState
  film: Film
  chosen: Segment | null
  onChoose: (id: string | null) => void
  onError: (error: unknown) => void
}) {
  const act = (steps: readonly Step[], label: string, key?: string): string[] => {
    try {
      return bench.perform(steps, label, { key })
    } catch (error) {
      onError(error)
      return []
    }
  }
  const [tab, setTab] = useState<'moves' | 'picture'>('moves')
  return (
    <aside className="panel film-panel" aria-label={chosen ? words.segment : words.addHere}>
      {chosen
        ? <Chosen key={chosen.id} bench={bench} state={state} film={film} segment={chosen} act={act} onChoose={onChoose} />
        : (
            <div className="panel-body">
              <Segments name={words.panel} value={tab} choices={[{ value: 'moves', name: words.moves }, { value: 'picture', name: words.film }]} onPick={setTab} />
              {tab === 'moves' ? <Moves bench={bench} state={state} film={film} act={act} onChoose={onChoose} /> : <Picture film={film} act={act} />}
            </div>
          )}
    </aside>
  )
}

type Act = (steps: readonly Step[], label: string, key?: string) => string[]

/** Moves to pick one of, each with its picture; the head's ways as they lie. */
function Kinds({ part, kinds, value, disabled, onPick }: { part: Part | undefined, kinds: readonly string[], value?: string, disabled?: boolean, onPick: (kind: string) => void }) {
  const one = (kind: string) => (
    <button key={kind} type="button" aria-pressed={value === undefined ? undefined : kind === value} disabled={disabled} onClick={() => onPick(kind)}>
      <MoveIcon part={part} kind={kind} /><em>{nameOf(part, kind)}</em>
    </button>
  )
  const around = part === 'head' ? AROUND : []
  return (
    <div className={part ? 'moves' : 'moves plain'} role="toolbar" aria-label={words.what}>
      {around.length > 0 && <div className="around">{around.map(kind => (kind ? one(kind) : <i key="middle" />))}</div>}
      {kinds.filter(kind => !around.includes(kind)).map(one)}
    </div>
  )
}

/** When a move is best looked at: a drawn arm is up later than it is asked for. */
const seenAt = (segment: Segment) => (segment.part === 'gesture' ? segment.start + Math.min(ARM_TIME + 0.1, segment.duration / 2) : peakOf(segment))

/** Every move she has, by part: a click has her do it at the playhead. */
function Moves({ bench, state, film, act, onChoose }: { bench: Bench, state: BenchState, film: Film, act: Act, onChoose: (id: string | null) => void }) {
  const [part, setPart] = useState<Part>('head')
  const gestures = state.her?.gestures
  const drawn = !gestures || gestures.L.length + gestures.R.length > 0
  const parts = PARTS.filter(each => each !== 'gesture' || drawn)
  const kinds = (KINDS[part] as readonly string[]).filter(kind => part !== 'gesture' || !gestures || gestures.L.includes(kind as never) || gestures.R.includes(kind as never))
  useEffect(() => { if (!drawn) setPart(part => (part === 'gesture' ? 'head' : part)) }, [drawn])
  const add = (kind: string) => {
    const now = Math.min(bench.time, film.seconds - SHORTEST)
    const side = part === 'gesture' && gestures ? handFor(gestures, kind as never, 'R') : null
    const asked = { ...usual(part, kind, now), ...(side ? { side: side as Side } : {}) }
    // At its fullest where the playhead is, so that it is seen.
    const lead = seenAt(asked as Segment) - now
    const start = Math.max(0, now - lead)
    const [id] = act([{ do: 'add', segment: { ...asked, start } }], 'add')
    if (!id) return
    if (now < lead && !state.playing) bench.seek(Math.min(film.seconds, start + lead))
    onChoose(id)
  }
  return (
    <Field name={words.addHere} aside={words.addHow}>
      <div className="part-tabs" role="toolbar" aria-label={words.addHere}>
        {parts.map(each => (
          <button key={each} type="button" className="look" aria-pressed={each === part} onClick={() => setPart(each)}>
            <Icon name={PART_ICONS[each]} size={18} /><em>{words.rows[each]}</em>
          </button>
        ))}
      </div>
      <Kinds part={part} kinds={kinds} disabled={!film.figure} onPick={add} />
    </Field>
  )
}

/** A time: what is typed is taken with Return or once it is left, not figure by figure; the arrows change it at once. */
function Seconds({ name, value, min, max, onChange }: { name: string, value: number, min: number, max: number, onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const take = (next: number) => {
    setTyped(null)
    const to = Math.min(max, Math.max(min, Math.round(next * 1000) / 1000))
    if (Number.isFinite(to) && to !== value) onChange(to)
  }
  return (
    <label className="axis seconds">
      <span>{name}</span>
      <input
        type="number"
        className="input"
        value={typed ?? value.toFixed(2)}
        min={min}
        max={max}
        step={0.05}
        onChange={event => setTyped(event.target.value)}
        onBlur={event => { if (typed !== null) take(event.target.valueAsNumber) }}
        onKeyDown={event => {
          const way = event.key === 'ArrowUp' ? 0.05 : event.key === 'ArrowDown' ? -0.05 : 0
          if (event.key !== 'Enter' && way === 0) return
          event.preventDefault()
          const now = typed === null ? value : event.currentTarget.valueAsNumber
          take((Number.isNaN(now) ? value : now) + way)
        }}
      />
      <i>{words.to}</i>
    </label>
  )
}

function Chosen({ bench, state, film, segment, act, onChoose }: { bench: Bench, state: BenchState, film: Film, segment: Segment, act: Act, onChoose: (id: string | null) => void }) {
  const { row, part, kind } = segment
  const set = (change: Partial<Omit<Segment, 'id' | 'source'>>, name: string) => {
    // What is changed is looked at.
    if ((row === 'her' || row === 'mouth') && !state.playing && (bench.time < segment.start || bench.time >= endOf(segment))) bench.seek(seenAt(segment))
    const next = { ...segment, ...change }
    const key = `${segment.id} ${name}`
    act([{ do: 'change', id: segment.id, set: change }, ...('start' in change || 'duration' in change ? roomFor(bench.from(key), next) : [])], 'change', key)
  }
  const kinds: readonly string[] = part ? KINDS[part] : row === 'mouth' ? MOUTH_SHAPES : []
  const gestures = state.her?.gestures
  const usable = part === 'gesture' && gestures ? kinds.filter(each => gestures.L.includes(each as never) || gestures.R.includes(each as never)) : kinds
  const [into, out] = part ? fadesOf(segment) : [segment.fadeIn ?? 0, segment.fadeOut ?? 0]
  const free = segment.source === 'auto' && !segment.locked
  // While it plays the time tells of itself to no one.
  const watch = useCallback((tell: () => void) => {
    const off = bench.onMove(tell)
    const timer = setInterval(tell, 200)
    return () => {
      clearInterval(timer)
      off()
    }
  }, [bench])
  const split = useSyncExternalStore(watch, () => bench.time > segment.start + SHORTEST && bench.time < endOf(segment) - SHORTEST)
  const drop = () => {
    act([{ do: 'remove', id: segment.id }], 'remove')
    onChoose(null)
  }
  const percent = (value: number) => Math.round(value * 100)
  /** How far it goes, above its times; the rest is below them. */
  let far: ReactNode = null
  let body: ReactNode = null
  if (part) {
    const moves = kind !== 'blink'
    far = moves && part !== 'gesture' && part !== 'light' && <Slider name={words.amount} value={percent(segment.amount)} min={0} max={100} onChange={value => set({ amount: value / 100 }, 'amount')} />
    body = (
      <>
        {part === 'gesture' && gestures && <Segments name={words.side} value={segment.side ?? 'both'} choices={(['L', 'R', 'both'] as const).map(side => ({ value: side, name: words.sides[side], disabled: !canGesture(gestures, kind as never, side) }))} onPick={side => set({ side }, 'side')} />}
        {swings(kind) && <Slider name={words.times} value={segment.repeat ?? 1} min={1} max={12} onChange={repeat => set({ repeat }, 'repeat')} />}
        {/* A drawn arm is raised in the player's own time (ARM_TIME). */}
        {moves && !swings(kind) && part !== 'gesture' && (
          <>
            <Field name={words.ease}><Segments name={words.ease} value={segment.ease ?? 'soft'} choices={(['soft', 'crisp', 'even'] as Ease[]).map(ease => ({ value: ease, name: words.eases[ease] }))} onPick={ease => set({ ease }, 'ease')} /></Field>
            <div className="pair">
              <Seconds name={words.fadeIn} value={into} min={0} max={5} onChange={fadeIn => set({ fadeIn }, 'fadeIn')} />
              <Seconds name={words.fadeOut} value={out} min={0} max={5} onChange={fadeOut => set({ fadeOut }, 'fadeOut')} />
            </div>
          </>
        )}
        {moves && !swings(kind) && <Field name={words.then}><Segments name={words.then} value={segment.then ?? 'back'} choices={(['back', 'hold'] as const).map(then => ({ value: then, name: words.thens[then] }))} onPick={then => set({ then }, 'then')} /></Field>}
      </>
    )
  } else if (row === 'mouth') {
    far = kind !== 'closed' && <Slider name={words.open} value={percent(segment.amount)} min={0} max={100} onChange={value => set({ amount: value / 100 }, 'amount')} />
  } else {
    far = row === 'sound' && <Slider name={words.gain} value={percent(segment.gain ?? 1)} min={0} max={200} onChange={value => set({ gain: value / 100 }, 'gain')} />
    body = (
      <>
        <div className="pair">
          <Seconds name={words.fadeIn} value={into} min={0} max={10} onChange={fadeIn => set({ fadeIn }, 'fadeIn')} />
          <Seconds name={words.fadeOut} value={out} min={0} max={10} onChange={fadeOut => set({ fadeOut }, 'fadeOut')} />
        </div>
      </>
    )
  }
  const file = segment.media ? film.media[segment.media] : undefined
  return (
    <>
      <header>
        <div>
          {(part || row === 'mouth') && <Icon name={part ? PART_ICONS[part] : 'mouth'} size={18} />}
          <h2 title={file?.name}>{file?.name ?? `${words.rows[part ?? row] ?? ''} · ${nameOf(part, kind)}`}</h2>
          {(row === 'her' || row === 'mouth') && segment.source === 'auto' && <IconButton icon={free ? 'unlock' : 'lock'} name={free ? words.free : words.locked} pressed={!free} onClick={() => act([{ do: 'change', id: segment.id, set: { locked: free } }], 'lock')} />}
          <IconButton icon="close" name={copy.close} command="leave" onClick={() => onChoose(null)} />
        </div>
      </header>
      <div className="panel-body">
        {usable.length > 0 && (
          <Kinds
            part={part}
            kinds={usable}
            value={kind}
            onPick={each => {
              const side = part === 'gesture' && gestures ? handFor(gestures, each as never, segment.side ?? 'both') : null
              set({ kind: each, ...(side ? { side: side as Side } : {}) }, 'kind')
            }}
          />
        )}
        {far}
        <div className="pair">
          <Seconds name={words.from} value={segment.start} min={0} max={film.seconds} onChange={start => set({ start }, 'start')} />
          <Seconds name={words.long} value={segment.duration} min={part === 'gesture' ? ARM_TIME * 2 : SHORTEST} max={1200} onChange={duration => set({ duration, ...(segment.peak === undefined ? {} : { peak: Math.min(segment.peak, duration) }) }, 'duration')} />
        </div>
        {body}
      </div>
      <footer>
        <Button wide disabled={!split} tipAt="above" tip={words.split} command="split" onClick={() => act([{ do: 'split', id: segment.id, at: bench.time }], 'split')}>{words.cut}</Button>
        <Button wide command="remove" tipAt="above" tip={words.remove} onClick={drop}>{words.remove}</Button>
      </footer>
    </>
  )
}

/** The film's picture: its size, its ground, where she stands and when her mouth moves. */
function Picture({ film, act }: { film: Film, act: Act }) {
  const { frame, stand } = film
  const size = `${frame.width}x${frame.height}`
  const set = (change: Extract<Step, { do: 'film' }>['set'], name: string) => act([{ do: 'film', set: change }], 'film', `film ${name}`)
  const share = (value: number) => Math.round(value * 100)
  return (
    <>
      <Field name={words.size} icon="frame">
        <Segments
          name={words.size}
          value={size}
          choices={Object.entries(SIZES).map(([each, icon]) => ({ value: each, name: words.sizes[each], icon, tip: each.replace('x', '×') }))}
          onPick={each => {
            const [width, height] = each.split('x').map(Number)
            set({ frame: { ...frame, width, height } }, 'frame')
          }}
        />
      </Field>
      <Field name={words.fps} icon="rate"><Segments name={words.fps} value={String(frame.fps)} choices={['24', '30', '60'].map(each => ({ value: each, name: each }))} onPick={each => set({ frame: { ...frame, fps: Number(each) } }, 'fps')} /></Field>
      <Field name={words.colour} icon="colour" inline>
        <label className="ground" style={{ background: frame.background }}><input type="color" aria-label={words.colour} value={frame.background} onChange={event => set({ frame: { ...frame, background: event.target.value } }, 'colour')} /></label>
      </Field>
      <Field name={words.stands} icon="place">
        <Slider name={words.large} value={share(stand.size)} min={30} max={300} onChange={value => set({ stand: { ...stand, size: value / 100 } }, 'size')} />
        <Slider name={words.across} value={share(stand.x)} min={-20} max={120} onChange={value => set({ stand: { ...stand, x: value / 100 } }, 'x')} />
        <Slider name={words.high} value={share(stand.y)} min={50} max={250} onChange={value => set({ stand: { ...stand, y: value / 100 } }, 'y')} />
      </Field>
      <Field name={words.mouthShift} icon="mouth" aside={words.mouthShiftHow}>
        <div className="slider bare">
          <Slider name={words.mouthShift} value={Math.round((film.mouthShift ?? 0) * 1000)} min={-120} max={120} middle onChange={value => set({ mouthShift: value / 1000 }, 'mouth')} />
        </div>
      </Field>
      <Field name={words.length} icon="length" inline>
        <NumberInput name={words.length} className="input" value={Math.round(film.seconds)} min={1} max={1200} onChange={seconds => set({ seconds }, 'seconds')} />
      </Field>
    </>
  )
}
