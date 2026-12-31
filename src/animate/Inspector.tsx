// What there is to change: of the segment chosen; with none chosen, what the film is made of, moves to
// add and the picture's own settings.

import type { ReactNode } from 'react'
import type { IconName } from '../Icon'
import type { Bench, BenchState, Her } from './bench'
import type { FilmKept } from '../host'
import type { Step } from './commands'
import type { BeatFix } from './pulse'
import type { Ease, Film, Part, Segment, Side } from './document'
import type { Lack } from './figureRun'
import { whyNot } from './figureRun'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Field, IconButton, Link, NumberInput, Segments, Slider } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { MAKERS } from '../characters'
import { actOf, hasWay, isAct } from '../livliv/acts'
import { LightOffNotice, LightSwitch } from '../livliv/Notice'
import { ownId, ownKind, statesOf, togglePatchesAt } from '../livliv/toggles'
import { canGesture, FACE_GROUPS, handFor } from '../looking'
import { isLook, SIGNS } from '../looks'
import type { Shift, Via } from '../shifts'
import { viaSaid } from '../names'
import { SHIFTS, VIAS_SHOWN } from '../shifts'
import { PanelTabs } from '../ToolTabs'
import { useShortcuts } from '../useShortcuts'
import { ActionSettings, MouthSettings } from './ActionPanel'
import { lineAt } from './lines'
import { LineChosen } from './LinesPanel'
import { CAPTION_FADE } from './captions'
import { CaptionLettering, CaptionList, CaptionText, OwnLook, TextSettings } from './CaptionPanel'
import { ShotComing, ShotFraming, ShotList } from './CameraPanel'
import { addedAt, joins, seenAt, usual } from './adding'
import { callOf, everyone, figureOf, filmOf, inOrder, isAlong, wholeFilm } from './cast'
import { kindName, whyNotSaid, words } from './copy'
import { cutsIn, cutsOut } from './cuts'
import { CURVED, endOf, isLaid, isUnlit, KINDS, mayCut, mayJoin, mayShift, mayVary, MOST_FADE, MOST_OVERLAP, PACES, WAVES, waves, PARTS, SHORTEST } from './document'
import { EaseCurve } from './EaseCurve'
import type { Passage } from './entrances'
import { PASSAGES, passageOf, passing } from './entrances'
import { CURVES } from './curve'
import { Controls, MotionSettings, putControl } from './MotionPanel'
import { MOUTH_SHAPES } from './mouthShapes'
import { carriedTo, carry } from './carry'
import { MoveIcon } from './MoveIcon'
import { loops } from './loop'
import { BEAT_FIXES, mendable, perMinute, usualGap } from './pulse'
import { ARM_TIME, fadesOf, swings } from './sample'
import { LayerSettings, OnlyFor } from './LayerPanel'
import { ChangingSlider } from './Keyed'
import { isMoved } from './changing'
import { Flip, PictureSettings, Placing } from './PlacePanel'
import { SceneCode, SceneSettings } from './ScenePanel'
import { Seconds } from './Seconds'
import { TimeChosen } from './TimePanel'
import { fitted } from './room'
import { drawsNothing, givesLight } from '../scenes/uses'
import { around } from './shots'

export const PART_ICONS: Record<Part, IconName> = { performance: 'performance', head: 'head', body: 'body', face: 'face', gaze: 'gaze', motion: 'motion', gesture: 'hand', light: 'light', toggle: 'kind' }
const SIZES: Record<string, IconName> = { '1920x1080': 'wide', '1080x1920': 'tall', '1080x1080': 'square' }

/** Which moves are picked, and in what order: the head's lie as she goes. */
const AROUND = ['up-left', 'up', 'up-right', 'turn-left', '', 'turn-right', 'down-left', 'down', 'down-right']

type Tab = 'ready' | 'source' | 'moves' | 'shots' | 'captions' | 'picture'
const TAB_ICONS: Record<Tab, IconName> = { ready: 'ready', source: 'source', moves: 'moves', shots: 'camera', captions: 'caption', picture: 'frame' }
/** The keys of the tabs, from the first on. */
const TAB_KEYS = ['pick', 'brush', 'add', 'joint', 'fifth'] as const

export function Inspector({ bench, state, film, chosen, many, span, onSpan, onTime, beginning, keyed, ready, source, onChoose, onPick, onDrop, onCaptions, onAddCaption, onAddText, onShots, onFitLine, onError }: {
  bench: Bench
  state: BenchState
  film: Film
  chosen: Segment | null
  /** So many are chosen together, 0 when one or none is. */
  many: number
  /** The time that is chosen, when no segment is. */
  span: { from: number, to: number } | null
  onSpan: (span: { from: number, to: number } | null) => void
  onTime: (step: Step, label: string) => void
  /** Actions are listed and none is open: there are only the ready ones to begin from. */
  beginning: boolean
  /** The keys are the workspace's: nothing lies over it. */
  keyed: boolean
  ready: ReactNode
  /** What the film is made of; `last` is the line of dialogue that was looked at last. */
  source: (last: string | null) => ReactNode
  onChoose: (id: string | null) => void
  onPick: (ids: readonly string[]) => void
  /** Takes out those that are chosen together. */
  onDrop: () => void
  /** Has the captions made by the words and the voice. */
  onCaptions: () => void
  onAddCaption: () => void
  onAddText: () => void
  /** Has the shots made by the pauses in what is said. */
  onShots: () => void
  /** Has the mouth of a line of dialogue go by what is said in it now. */
  onFitLine: (id: string) => void
  onError: (error: unknown) => void
}) {
  const act: Act = (steps, label, key, said) => {
    try {
      return bench.perform(steps, label, { key, ...(said ? { said } : {}) })
    } catch (error) {
      onError(error)
      return []
    }
  }
  const [tab, setTab] = useState<Tab>('source')
  const last = useRef<{ film: string, line: string } | null>(null)
  if (chosen?.row === 'sound') last.current = { film: film.id, line: chosen.id }
  // An action has her alone: she is with its picture.
  const tabs: readonly Tab[] = !film.action ? ['source', 'moves', 'shots', 'captions', 'picture'] : film.action.lines ? ['source', 'moves', 'picture'] : ['ready', 'moves', 'picture']
  const shown = tabs.includes(tab) ? tab : tabs[0]
  useShortcuts(what => {
    // A sheet of one of the tabs, the table of lines, would go with its tab.
    if (document.querySelector('dialog[open]')) return false
    const to = tabs[TAB_KEYS.findIndex(key => key === what)]
    return to !== undefined && (setTab(to), true)
  }, keyed && chosen === null && many === 0 && !span && !beginning)
  return (
    <aside className="panel film-panel" onPointerDown={carry} aria-label={chosen || many || span ? words.segment : words.panel}>
      {/* Two films have segments of the same id: what is typed in one must not go on in the other. */}
      {many > 0
        ? (
            <>
              <header><div><h2>{words.picked(many)}</h2><IconButton icon="close" name={copy.close} command="leave" onClick={() => onChoose(null)} /></div></header>
              <div className="panel-body"><p className="hint">{words.pickedHow}</p></div>
              <footer><Button wide command="remove" tipAt="above" tip={words.remove} onClick={onDrop}>{words.remove}</Button></footer>
            </>
          )
        : chosen && film.action?.lines && chosen.row === 'sound'
        ? <LineChosen key={`${film.id} ${chosen.id}`} bench={bench} state={state} film={film} line={chosen} onFit={onFitLine} onChoose={onChoose} onError={onError} />
        : chosen
        ? <Chosen key={`${film.id} ${chosen.id}`} bench={bench} state={state} film={film} segment={chosen} act={act} onChoose={onChoose} onError={onError} />
        : span && !beginning
        ? <TimeChosen bench={bench} state={state} film={film} span={span} onSpan={onSpan} onTime={onTime} onError={onError} />
        : beginning
        ? <div className="panel-body">{ready}</div>
        : (
            <>
              <PanelTabs name={words.panel} value={shown} onPick={setTab} tabs={tabs.map((value, index) => ({ value, name: words.tabs[value], icon: TAB_ICONS[value], command: TAB_KEYS[index] }))} />
              <div key={shown} className="panel-body">
                {shown === 'ready' && ready}
                {shown === 'source' && source(last.current?.film === film.id ? last.current.line : null)}
                {shown === 'moves' && <Moves bench={bench} state={state} film={film} act={act} onChoose={onChoose} onPick={onPick} onError={onError} />}
                {shown === 'shots' && <ShotList bench={bench} state={state} film={film} act={act} onChoose={onChoose} onMake={onShots} />}
                {shown === 'captions' && <CaptionList bench={bench} state={state} film={film} act={act} onChoose={onChoose} onMake={onCaptions} onAdd={onAddCaption} onText={onAddText} />}
                {shown === 'picture' && (film.action
                  ? (
                      <>
                        {!film.action.lines && source(null)}
                        <ActionSettings bench={bench} film={film} act={act} />
                      </>
                    )
                  : <Picture bench={bench} film={film} act={act} />)}
              </div>
            </>
          )}
    </aside>
  )
}

/** `said`: the steps say all of it themselves, whose it is too (Bench.perform). */
export type Act = (steps: readonly Step[], label: string, key?: string, said?: true) => string[]

/** The faces by what they are, each kind of them by itself. */
type FaceGroup = 'own' | keyof typeof copy.faceGroups
const FACE_KINDS: readonly (readonly [keyof typeof copy.faceGroups, readonly string[]])[] = [['living', FACE_GROUPS.living], ['still', FACE_GROUPS.still], ['signs', SIGNS], ['eyes', KINDS.face.filter(kind => kind !== 'shut' && !isLook(kind) && !(FACE_GROUPS.still as readonly string[]).includes(kind))]]
const groupOf = (kind: string | undefined, hasOwn: boolean): FaceGroup => (kind !== undefined && ownId(kind) !== null ? (hasOwn ? 'own' : 'living') : FACE_KINDS.find(([, those]) => kind !== undefined && those.includes(kind))?.[0] ?? (kind === undefined && hasOwn ? 'own' : 'living'))

/** Moves to pick one of, each with its picture; the head's ways as they lie. `film`: as it is of whom they are for, `her`, null while she is not there: all are to be had then. */
function Kinds({ part, kinds, film, her, value, disabled, onPick }: { part: Part | undefined, kinds: readonly string[], film: Film, her: Her | null, value?: string, disabled?: boolean, onPick: (kind: string) => void }) {
  const own = her?.own ?? []
  const hasOwn = own.length > 0
  const [group, setGroup] = useState<FaceGroup>(() => groupOf(value, hasOwn))
  // Another one chosen is of another kind of face, maybe.
  const [ownAct, setOwnAct] = useState(() => isAct(value))
  useEffect(() => { if (value !== undefined) { setGroup(groupOf(value, hasOwn)); setOwnAct(isAct(value)) } }, [value, hasOwn])
  /** Why one is not to be had. */
  const against = (kind: string): string | undefined => {
    if (part === 'face' && her && isLook(kind) && !her.looks.includes(kind)) return copy.notDrawn
    // One that is there may be made a beat all the same.
    if (kind === 'beat' && value === undefined && her?.lifts.length === 0) return copy.armsHang
    const why = whyNot(film, her, { part, kind })
    return why ? whyNotSaid(why) : undefined
  }
  const one = (kind: string) => {
    const wrong = against(kind)
    return (
      <button key={kind} type="button" aria-pressed={value === undefined ? undefined : kind === value} data-carry={value === undefined ? '' : undefined} disabled={disabled || wrong !== undefined} title={wrong} onClick={() => onPick(kind)}>
        <MoveIcon part={part} kind={kind} /><em>{kindName(kind, part, her)}</em>
      </button>
    )
  }
  if (part === 'face') {
    const groups: readonly (readonly [FaceGroup, readonly string[]])[] = hasOwn ? [['own', own.map(({ id }) => ownKind(id))], ...FACE_KINDS] : FACE_KINDS
    const active = groups.some(([each]) => each === group) ? group : groups[0][0]
    const labelOf = (each: FaceGroup) => (each === 'own' ? words.faceGroupOwn : copy.faceGroups[each])
    return (
      <>
        <Segments name={copy.faceName} value={active} choices={groups.map(([each]) => ({ value: each, name: labelOf(each) }))} onPick={setGroup} />
        <div className="moves" role="toolbar" aria-label={labelOf(active)}>{groups.find(([each]) => each === active)![1].map(one)}</div>
      </>
    )
  }
  const around = part === 'head' ? AROUND : []
  const theirs = part === 'body' && her?.acts !== undefined && her.acts.length > 0
  const moves = (
    <div className={part === 'gesture' ? 'moves hands' : part ? 'moves' : 'moves plain'} role="toolbar" aria-label={words.what}>
      {around.length > 0 && <div className="around">{around.map(kind => (kind ? one(kind) : <i key="middle" />))}</div>}
      {kinds.filter(kind => !around.includes(kind) && isAct(kind) === (theirs && ownAct)).map(one)}
    </div>
  )
  return theirs ? <><Segments name={words.what} value={ownAct ? 'own' : 'common'} choices={[{ value: 'common', name: words.moveGroups.common }, { value: 'own', name: MAKERS.livliv.name }]} onPick={value => setOwnAct(value === 'own')} />{moves}</> : moves
}

const NONE: readonly Lack[] = []

/** Every move she has, by part: a click has her do it at the playhead. */
function Moves({ bench, state, film, act, onChoose, onPick, onError }: { bench: Bench, state: BenchState, film: Film, act: Act, onChoose: (id: string | null) => void, onPick: (ids: readonly string[]) => void, onError: (error: unknown) => void }) {
  const [part, setPart] = useState<Part>('head')
  /** The user's own actions of her. */
  const [own, setOwn] = useState<readonly FilmKept[]>([])
  useEffect(() => {
    let there = true
    bench.others().then(all => { if (there) setOwn(all) }, error => console.error(error))
    return () => { there = false }
  }, [bench, film.id, film.figure?.key])
  const activeHer = bench.member(bench.who)
  const gestures = activeHer?.gestures
  const drawn = !gestures || gestures.L.length + gestures.R.length > 0
  /** What whoever draws her has nothing for is seen, and said not to be for her. */
  const without = activeHer?.without ?? NONE
  const toggles = activeHer?.toggles ?? []
  const hasToggles = toggles.length > 0
  const parts = PARTS.filter(each => each !== 'performance' && (each !== 'gesture' || drawn || without.includes(each)) && (each !== 'toggle' || hasToggles))
  // The wind does not come round again: a loop has none.
  const kinds = part === 'toggle' ? toggles.map(({ id }) => ownKind(id)) : (KINDS[part] as readonly string[]).filter(kind => !(kind === 'wind' && loops(film))).filter(kind => part !== 'gesture' || !gestures || gestures.L.includes(kind as never) || gestures.R.includes(kind as never))
  useEffect(() => {
    const has = (part: Part) => (part !== 'gesture' || drawn) && (part !== 'toggle' || hasToggles) && !without.includes(part)
    setPart(part => (has(part) ? part : PARTS.find(has) ?? part))
  }, [drawn, hasToggles, without])
  /** In dialogue, there is nothing to do before there is a line. */
  const none = film.action?.lines !== undefined && !lineAt(film, 0)
  const add = (kind: string) => {
    // A toggle is put on where it is off at the playhead, and taken off where it is on.
    const amount = part === 'toggle' ? { amount: statesOf(toggles, film.figure?.livliv?.toggles, ...togglePatchesAt(film, bench.time))[ownId(kind)!] ? 0 : 1 } : {}
    const side = part === 'gesture' && gestures ? handFor(gestures, kind as never, 'R') : null
    const usually = { ...usual(part, kind, 0), ...amount, ...(side ? { side: side as Side } : kind === 'beat' && activeHer && !activeHer.lifts.includes('R') ? { side: 'L' as const } : {}) }
    const asked = { ...usually, ...(joins(film, usually, bench.time) ? { together: true } : {}) }
    // At its fullest where the playhead is, so that it is seen.
    const { start, seen, duration, seconds } = addedAt(film, asked, bench.time, carriedTo() !== null)
    act([...(seconds > film.seconds ? [{ do: 'film' as const, set: { seconds } }] : []), { do: 'add', segment: { ...asked, start, duration } }], 'add')
    const id = bench.view?.segments.find(({ id }) => film.segments.every(had => had.id !== id))?.id
    if (!id) return
    if (Math.abs(seen - bench.time) > 0.005 && !state.playing) bench.seek(seen)
    onChoose(id)
  }
  return (
    <Field name={words.addHere} aside={words.addHow}>
      <div className="part-tabs" role="toolbar" aria-label={words.addHere}>
        {parts.map(each => (
          <button key={each} type="button" className="look" title={words.rows[each]} aria-pressed={each === part} disabled={without.includes(each)} onClick={() => setPart(each)}>
            <Icon name={PART_ICONS[each]} size={18} /><em>{words.rows[each]}</em>
          </button>
        ))}
      </div>
      {part === 'motion'
        ? <Controls on={[]} can={activeHer?.controls} disabled={!film.figure || none} onPick={name => {
            const id = putControl(bench, film, name, act)
            if (id) onChoose(id)
          }} />
        : <Kinds part={part} kinds={kinds} film={film} her={activeHer} disabled={!film.figure || none || without.includes(part)} onPick={add} />}
      {part === 'light' && isUnlit(film, film.figure) && <LightOffNotice film={film} act={act} />}
      {without.length > 0 && <p className="hint">{words.characterCannot(without)}</p>}
      {film.figure && !film.action?.lines && own.length > 0 && (
        <>
          <span className="hint">{words.ownActions}</span>
          <div className="moves plain" role="toolbar" aria-label={words.ownActions}>{own.map(({ id, name }) => <button key={id} type="button" data-carry="" onClick={() => { bench.putAction(id).then(onPick, onError) }}><em>{name}</em></button>)}</div>
        </>
      )}
    </Field>
  )
}

function Chosen({ bench, state, film, segment, act, onChoose, onError }: { bench: Bench, state: BenchState, film: Film, segment: Segment, act: Act, onChoose: (id: string | null) => void, onError: (error: unknown) => void }) {
  const { row, part, kind } = segment
  const set = (asked: Partial<Omit<Segment, 'id' | 'source'>>, name: string) => {
    const key = `${segment.id} ${name}`
    // As it was before the key was held: others gave way to it since, or it to them.
    const from = bench.from(key)
    const was = from.segments.find(({ id }) => id === segment.id) ?? segment
    const change = fitted(from, was, asked)
    act([{ do: 'change', id: segment.id, set: change }, ...('start' in change || 'duration' in change ? around(from, was, { ...was, ...change }) : [])], 'change', key)
    // What was changed is looked at, where it is now.
    const now = bench.view?.segments.find(({ id }) => id === segment.id)
    if (bench.view !== film && now && row !== 'sound' && row !== 'backdrop' && row !== 'front' && (row !== 'show' || 'stand' in asked) && !state.playing && (bench.time < now.start || bench.time >= endOf(now))) bench.seek(Math.min(film.seconds, seenAt(now)))
  }
  const recording = segment.recording === undefined ? undefined : film.recordings?.[segment.recording]
  const kinds: readonly string[] = recording || kind === 'curves' ? [] : part ? KINDS[part] : row === 'mouth' ? MOUTH_SHAPES : []
  const member = bench.member(segment.who)
  const gestures = member?.gestures
  const usable = part === 'gesture' && gestures ? kinds.filter(each => gestures.L.includes(each as never) || gestures.R.includes(each as never)) : kinds
  const why = whyNot(wholeFilm(film), member, segment)
  const [into, out] = part ? fadesOf(segment) : [segment.fadeIn ?? (row === 'caption' ? CAPTION_FADE : 0), segment.fadeOut ?? (row === 'caption' ? CAPTION_FADE : 0)]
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
  /** Whether it is within the film that they come, or go. */
  const seenTo = (out: boolean) => (out ? endOf(segment) <= film.seconds + 0.002 : segment.start < film.seconds)
  /** Plays how they come, or go. */
  const play = (out: boolean) => {
    const now = bench.view?.segments.find(({ id }) => id === segment.id)
    if (!now || state.playing || passageOf(now, out) === 'cut') return
    bench.seek(out ? Math.max(0, endOf(now) - now.fadeOut! - 0.5) : now.start)
    bench.play(Math.min(film.seconds, out ? endOf(now) + 0.2 : now.start + now.fadeIn! + 0.7)).catch(onError)
  }
  const drop = () => {
    act([{ do: 'remove', id: segment.id }, ...around(film, segment, null)], 'remove')
    onChoose(null)
  }
  const percent = (value: number) => Math.round(value * 100)
  /** How far it goes, above its times; the rest is below them. */
  let far: ReactNode = null
  let body: ReactNode = null
  if (recording) {
    far = <Slider name={words.amount} value={percent(segment.amount)} min={0} max={200} onChange={value => set({ amount: value / 100 }, 'amount')} />
    /** Something is said while it lasts: one of the two shapes the mouth. */
    const said = film.segments.some(each => each.row === 'mouth' && each.start < endOf(segment) && endOf(each) > segment.start)
    body = (
      <>
        {said && <Field name={words.rows.mouth}><Segments name={words.rows.mouth} value={segment.mouth ?? 'voice'} choices={(['voice', 'own'] as const).map(whose => ({ value: whose, name: words.mouths[whose] }))} onPick={whose => set({ mouth: whose === 'own' ? 'own' : undefined }, 'mouth')} /></Field>}
        <Field name={words.videoLong(recording.seconds)}><Seconds name={words.videoInto} value={segment.into ?? 0} min={0} max={Math.max(0, Math.floor((recording.seconds - segment.duration) * 100) / 100)} onChange={into => set({ into }, 'into')} /></Field>
        <div className="pair">
          <Seconds name={words.fadeIn} value={into} min={0} max={5} onChange={fadeIn => set({ fadeIn }, 'fadeIn')} />
          <Seconds name={words.fadeOut} value={out} min={0} max={5} onChange={fadeOut => set({ fadeOut }, 'fadeOut')} />
        </div>
      </>
    )
  } else if (part) {
    const moves = kind !== 'blink' && kind !== 'open'
    // A rise as far as this figure's body gives; what is asked past it is drawn as that.
    const run = bench.member(segment.who)?.run
    const farthest = kind !== 'rise' && kind !== 'sink' ? 100 : run ? percent(run.rises?.[kind] ?? 1) : Math.max(100, percent(segment.amount))
    far = kind === 'curves'
      ? <MotionSettings bench={bench} film={film} segment={segment} act={act} />
      : part === 'toggle'
        ? <Field name={words.toggleState}><Segments<'on' | 'off'> name={words.toggleState} value={segment.amount >= 0.5 ? 'on' : 'off'} choices={(['on', 'off'] as const).map(value => ({ value, name: words.toggleStates[value] }))} onPick={value => set({ amount: value === 'on' ? 1 : 0 }, 'amount')} /></Field>
        : mayVary(segment) && <Slider name={words.amount} value={Math.min(percent(segment.amount), farthest)} min={0} max={farthest} onChange={value => set({ amount: value / 100 }, 'amount')} />
    body = (
      <>
        {why && (why === 'unlit' ? <LightOffNotice film={film} act={act} /> : <p className="hint">{whyNotSaid(why, member!.without)}</p>)}
        {part === 'gesture' && gestures && <Segments name={words.side} value={segment.side ?? 'both'} choices={(['L', 'R', 'both'] as const).map(side => ({ value: side, name: words.sides[side], disabled: !canGesture(gestures, kind as never, side) }))} onPick={side => set({ side }, 'side')} />}
        {isAct(kind) && member?.acts.includes(kind) === false && <p className="hint">{words.notHers}</p>}
        {hasWay(kind) && <Segments name={words.wayName} value={segment.side === 'L' ? 'L' : 'R'} choices={(['L', 'R'] as const).map(side => ({ value: side, name: words.sides[side] }))} onPick={side => set({ side }, 'side')} />}
        {kind === 'beat' && <Segments name={words.side} value={segment.side ?? 'R'} choices={(['L', 'R', 'both'] as const).map(side => ({ value: side, name: words.sides[side], disabled: !(bench.member(segment.who)?.lifts ?? ['L', 'R']).some(can => side === can || side === 'both') }))} onPick={side => set({ side }, 'side')} />}
        {waves(segment) && (bench.member(segment.who)?.waves ?? []).some(side => !segment.side || segment.side === 'both' || segment.side === side) && (
          <>
            <Slider name={words.waving} value={percent(segment.rate ?? 1)} min={percent(WAVES.rate[0])} max={percent(WAVES.rate[1])} onChange={value => set({ rate: value === 100 ? undefined : value / 100 }, 'rate')} />
            <Slider name={words.amount} value={percent(segment.reach ?? 1)} min={percent(WAVES.reach[0])} max={percent(WAVES.reach[1])} onChange={value => set({ reach: value === 100 ? undefined : value / 100 }, 'reach')} />
          </>
        )}
        {swings(kind) && <Slider name={words.times} value={segment.repeat ?? 1} min={1} max={12} onChange={repeat => set({ repeat }, 'repeat')} />}
        {/* A drawn arm is raised in the player's own time (ARM_TIME), and a light comes in it; a toggle at once. */}
        {moves && !swings(kind) && part !== 'gesture' && part !== 'light' && part !== 'toggle' && (
          <>
            {mayShift(segment) && !cutsIn(segment) && (
              <>
                <Field name={copy.shiftName}><Segments<Shift | 'fade'> name={copy.shiftName} value={segment.shift ?? 'fade'} choices={(['fade', ...SHIFTS] as const).map(value => ({ value, name: value === 'fade' ? words.fadeIn : copy.shifts[value] }))} onPick={shift => set({ shift: shift === 'fade' ? undefined : shift }, 'shift')} /></Field>
                {segment.shift && <Field name={copy.viaName}><Segments<Via | 'none'> name={copy.viaName} value={segment.via ?? 'none'} choices={[...new Set<Via | 'none'>(['none', ...VIAS_SHOWN, ...(segment.via ? [segment.via] : [])])].map(value => ({ value, name: viaSaid(value) }))} onPick={via => set({ via: via === 'none' ? undefined : via }, 'via')} /></Field>}
              </>
            )}
            {!segment.shift && <Field name={words.ease}>
              <Segments<Ease | 'own'> name={words.ease} value={segment.curve ? 'own' : segment.ease ?? 'soft'} choices={(['soft', 'crisp', 'even'] as const).map(ease => ({ value: ease, name: words.eases[ease] }))} onPick={ease => set({ ease: ease as Ease }, 'ease')} />
              {CURVED.includes(part) && <EaseCurve curve={segment.curve ?? CURVES[segment.ease ?? 'soft']} onChange={curve => set({ curve }, 'curve')} onEnd={() => bench.state.store?.settle()} />}
            </Field>}
            <div className="pair">
              {!cutsIn(segment) && <Seconds name={words.fadeIn} value={into} min={0} max={5} onChange={fadeIn => set({ fadeIn }, 'fadeIn')} />}
              {!cutsOut(segment) && <Seconds name={words.fadeOut} value={out} min={0} max={5} onChange={fadeOut => set({ fadeOut }, 'fadeOut')} />}
            </div>
          </>
        )}
        {mayJoin(segment) && <Field name={words.joining}><Segments name={words.joining} value={segment.together ? 'together' : 'over'} choices={(['over', 'together'] as const).map(value => ({ value, name: words.joinings[value] }))} onPick={value => set({ together: value === 'together' ? true : undefined }, 'together')} /></Field>}
        {!film.action && mayCut(segment) && <Field name={words.cutTo}><Segments name={words.cutTo} value={segment.cut ?? 'none'} choices={(['none', 'in', 'out', 'both'] as const).map(cut => ({ value: cut, name: words.cutTos[cut], disabled: segment.then === 'hold' && (cut === 'out' || cut === 'both') }))} onPick={cut => set({ cut: cut === 'none' ? undefined : cut }, 'cut')} /></Field>}
        {moves && !swings(kind) && <Field name={words.then}><Segments name={words.then} value={segment.then ?? 'back'} choices={(['back', 'hold'] as const).map(then => ({ value: then, name: words.thens[then] }))} onPick={then => set({ then }, 'then')} /></Field>}
      </>
    )
  } else if (row === 'camera') {
    far = <ShotFraming bench={bench} state={state} film={film} shot={segment} onChange={set} />
    body = <ShotComing film={film} shot={segment} onChange={set} />
  } else if (row === 'mouth') {
    if (why) body = <p className="hint">{whyNotSaid(why, member!.without)}</p>
    far = kind !== 'closed' && <Slider name={words.open} value={percent(segment.amount)} min={0} max={100} onChange={value => set({ amount: value / 100 }, 'amount')} />
  } else {
    /** Is where it is seen. */
    const see = () => { if (!state.playing && (bench.time < segment.start || bench.time >= endOf(segment))) bench.seek(Math.min(film.seconds, seenAt(segment))) }
    far = row === 'caption' ? <CaptionText segment={segment} onSee={see} onChange={set} /> : kind === 'text' ? <TextSettings key={segment.id} segment={segment} onSee={see} onChange={set} /> : segment.kind === 'code' ? <SceneSettings bench={bench} film={film} segment={segment} act={act} onError={onError} /> : row === 'sound' && <ChangingSlider bench={bench} film={film} segment={segment} of="gain" name={words.gain} min={0} max={200} onChange={set} />
    const code = kind === 'code' ? film.scenes?.[segment.scene!]?.code ?? '' : ''
    // One that only lights is for someone, too.
    const layered = isLaid(row) && (!drawsNothing(code) ? <LayerSettings bench={bench} film={film} segment={segment} onChange={set} onError={onError} /> : givesLight(code) && <OnlyFor film={film} segment={segment} onChange={set} />)
    const long = kind === 'video' ? film.media[segment.media!].seconds! : 0
    body = (
      <>
        {long > 0 && <Field name={words.videoLong(long)} aside={words.videoHow}><Seconds name={words.videoInto} value={segment.into ?? 0} min={0} max={Math.floor(long * 100) / 100} onChange={into => set({ into: into >= long ? 0 : into }, 'into')} /></Field>}
        {long > 0 && <Slider name={words.waving} value={percent(segment.rate ?? 1)} min={percent(PACES[0])} max={percent(PACES[1])} onChange={value => set({ rate: value === 100 ? undefined : value / 100 }, 'rate')} />}
        {long > 0 && (segment.overlap || (segment.into ?? 0) + segment.duration * (segment.rate ?? 1) > long) && <div className="pair"><Seconds name={words.overlap} value={segment.overlap ?? 0} min={0} max={Math.min(MOST_OVERLAP, Math.floor(long * 5) / 10)} onChange={overlap => set({ overlap: overlap || undefined }, 'overlap')} /></div>}
        {row === 'show' ? ([false, true] as const).map(out => (
          <Passing key={String(out)} visit={segment} out={out} cut={(state.her?.run.cast?.get(segment.who) ?? state.her?.run)?.cut ?? true} onChange={(change, name) => { set(change, name); if (seenTo(out)) play(out) }} onPlay={seenTo(out) ? () => play(out) : null} />
        )) : row === 'caption' && film.lettering ? <CaptionLettering segment={segment} look={film.lettering} onChange={set} /> : (
          <div className="pair">
            <Seconds name={words.fadeIn} value={into} min={0} max={10} onChange={fadeIn => set({ fadeIn }, 'fadeIn')} />
            <Seconds name={words.fadeOut} value={out} min={0} max={10} onChange={fadeOut => set({ fadeOut }, 'fadeOut')} />
          </div>
        )}
        {row === 'caption' && !film.lettering && <OwnLook film={film} segment={segment} onChange={set} />}
        {row === 'show' && <Place bench={bench} film={film} visit={segment} onChange={set} onAll={stand => act([segment.who === undefined ? { do: 'film', set: { stand } } : { do: 'cast', who: segment.who, set: { stand } }], 'film', 'film stand', true)} />}
        {kind === 'code' && <SceneCode key={`${film.id} ${segment.id}`} bench={bench} film={film} segment={segment} act={act}>{layered}</SceneCode>}
        {kind !== 'code' && isLaid(row) && <PictureSettings bench={bench} film={film} segment={segment} act={act} onChange={set} />}
        {kind !== 'code' && layered}
        {kind === 'backing' && <BeatSettings bench={bench} state={state} film={film} media={segment.media!} onError={onError} />}
      </>
    )
  }
  const file = segment.media ? film.media[segment.media] : undefined
  const scene = segment.scene === undefined ? undefined : film.scenes?.[segment.scene]
  return (
    <>
      <header>
        <div>
          {(part || row === 'camera' || row === 'mouth' || row === 'caption' || row === 'show') && <Icon name={part ? PART_ICONS[part] : row === 'show' ? 'body' : row as 'camera' | 'mouth' | 'caption'} size={18} />}
          <h2 title={file?.name ?? recording?.name ?? scene?.name}>{file?.name ?? recording?.name ?? scene?.name ?? (row === 'caption' ? words.captions : kind === 'text' ? words.text : row === 'camera' ? words.shots : row === 'show' ? `${words.rows.show} · ${callOf(wholeFilm(film), segment.who)}` : kind === 'curves' ? words.rows.motion : `${words.rows[part ?? row] ?? ''} · ${kindName(kind, part, member)}`)}</h2>
          {(row === 'camera' || row === 'her' || row === 'mouth' || row === 'caption') && segment.source === 'auto' && !film.action && <IconButton icon={free ? 'unlock' : 'lock'} name={free ? words.free : words.locked} onClick={() => act([{ do: 'change', id: segment.id, set: { locked: free } }], 'lock')} />}
          <IconButton icon="close" name={copy.close} command="leave" onClick={() => onChoose(null)} />
        </div>
      </header>
      <div className="panel-body">
        {usable.length > 0 && (
          <Kinds
            part={part}
            kinds={usable}
            film={filmOf(wholeFilm(film), segment.who)}
            her={member}
            value={kind}
            onPick={each => {
              const side = part === 'gesture' && gestures ? handFor(gestures, each as never, segment.side ?? 'both') : null
              // One of a player's own is as long as it takes, whatever was there.
              const own = isAct(each) ? { duration: Math.round(actOf(each).seconds * (segment.repeat ?? 1) * 100) / 100, ...(hasWay(each) && segment.side !== 'L' ? { side: 'R' as const } : {}) } : {}
              set({ kind: each, ...own, ...(side ? { side: side as Side } : {}) }, 'kind')
            }}
          />
        )}
        {far}
        <div className="pair">
          <Seconds name={words.from} value={segment.start} min={0} max={film.seconds} onChange={start => set({ start }, 'start')} />
          <Seconds name={words.long} value={segment.duration} min={part === 'gesture' && !segment.cut ? ARM_TIME * 2 : SHORTEST} max={recording ? Math.floor((recording.seconds - (segment.into ?? 0)) * 100) / 100 : 1200} onChange={duration => set({ duration, ...(segment.peak === undefined ? {} : { peak: Math.min(segment.peak, duration) }) }, 'duration')} />
        </div>
        {body}
      </div>
      <footer>
        <Button wide disabled={!split} tipAt="above" tip={words.split} command="split" onClick={() => act([{ do: 'split', id: segment.id, at: bench.time }], 'split')}>{words.cut}</Button>
        <Button wide command="remove" disabled={isAlong(film, segment)} tipAt="above" tip={words.remove} onClick={drop}>{words.remove}</Button>
      </footer>
    </>
  )
}

/** The beats that were heard in the music, and what puts them right where they are not. */
function BeatSettings({ bench, state, film, media, onError }: { bench: Bench, state: BenchState, film: Film, media: string, onError: (error: unknown) => void }) {
  const { beats } = film.media[media]
  if (!beats) return <Field name={words.beats}>{beats === null ? <p className="hint">{words.noBeats}</p> : <Button busy={state.hearing} onClick={() => bench.findBeats().catch(onError)}>{words.findBeats}</Button>}</Field>
  const mend = (fix: BeatFix) => void bench.mendBeats(media, fix, id => words.sceneNames[id]).catch(onError)
  return (
    <Field name={words.beats} aside={words.perMinute(perMinute(usualGap(beats)))}>
      <Segments name={words.inBar} value={String(beats.bar)} choices={[3, 4].map(bar => ({ value: String(bar), name: words.barOf(bar) }))} onPick={bar => bar !== String(beats.bar) && !state.hearing && mend(bar === '3' ? 'three' : 'four')} />
      <div className="pair">
        {BEAT_FIXES.filter(fix => fix !== 'three' && fix !== 'four').map(fix => <Button key={fix} wide disabled={state.hearing || !mendable(beats, fix)} tip={words.mendsHow[fix]} tipAt="above" onClick={() => mend(fix)}>{words.mends[fix]}</Button>)}
      </div>
    </Field>
  )
}

/** Where one stands: how large, how far across and how high. */
function Standing({ stand, onChange }: { stand: Film['stand'], onChange: (stand: Film['stand'], name: string) => void }) {
  const share = (value: number) => Math.round(value * 100)
  return (
    <>
      <Slider name={words.large} value={share(stand.size)} min={30} max={300} onChange={value => onChange({ ...stand, size: value / 100 }, 'size')} />
      <Slider name={words.across} value={share(stand.x)} min={-20} max={120} onChange={value => onChange({ ...stand, x: value / 100 }, 'x')} />
      <Slider name={words.high} value={share(stand.y)} min={50} max={250} onChange={value => onChange({ ...stand, y: value / 100 }, 'y')} />
      <Slider name={words.angle} value={Math.round(stand.angle ?? 0)} min={-180} max={180} onChange={angle => onChange({ ...stand, angle }, 'angle')} />
      <Flip on={stand.flip === true} onPick={flip => onChange({ ...stand, flip }, 'flip')} />
    </>
  )
}

/** Where one stands for one time they are seen, and how that changes; seen all along at one place, it is where they stand in the film. */
function Place({ bench, film, visit, onChange, onAll }: { bench: Bench, film: Film, visit: Segment, onChange: (change: Partial<Segment>, key: string) => void, onAll: (stand: Film['stand']) => void }) {
  const along = isAlong(film, visit)
  const segment = { ...visit, stand: visit.stand ?? filmOf(film, visit.who).stand }
  const set = (change: Partial<Segment>, key: string) => (along && change.stand && !change.keys ? onAll(change.stand) : onChange(change, key))
  return (
    <>
      <Placing bench={bench} film={film} segment={segment} name={words.stands} high={[-50, 300]} largest={[5, 300]} onChange={set}>
        <Flip on={segment.stand.flip === true} onPick={flip => set({ stand: { ...segment.stand, flip } }, 'flip')} />
        {(visit.stand || isMoved(visit)) && <Link onClick={() => onChange({ stand: undefined }, 'stand')}>{words.standsUsual}</Link>}
      </Placing>
      <ChangingSlider bench={bench} film={film} segment={segment} of="opacity" name={words.opacity} min={0} max={100} onChange={set} />
      <ChangingSlider bench={bench} film={film} segment={segment} of="dim" name={words.dim} min={0} max={100} onChange={set} />
    </>
  )
}

/** How one comes on screen for a time, or goes off it (`out`), and how long that takes. */
function Passing({ visit, out, cut, onChange, onPlay }: { visit: Segment, out: boolean, /** Their picture ends at the waist: from above, that would be seen. */ cut: boolean, onChange: (change: Partial<Segment>, key: string) => void, /** None for what is past the film's end. */ onPlay: (() => void) | null }) {
  const way = passageOf(visit, out)
  const name = out ? 'leave' : 'enter'
  const long = out ? 'fadeOut' : 'fadeIn'
  return (
    <Field name={words[name]} aside={way !== 'cut' && onPlay && <span className="plays"><Link name={words.playNamed(words[name])} onClick={onPlay}>{words.playPassage}</Link></span>}>
      <div className="moves" role="toolbar" aria-label={words[name]}>
        {PASSAGES.filter(each => each !== 'above' || each === way || !cut).map((each: Passage) => (
          <button key={each} type="button" aria-pressed={each === way} onClick={() => onChange(passing(each, out), name)}><MoveIcon part={undefined} kind={`${name}-${each}`} size={20} /><em>{words.passages[out && each === 'fade' ? 'fadeOut' : each]}</em></button>
        ))}
      </div>
      {way !== 'cut' && <Seconds name={words.shotTakes} value={visit[long]!} min={0.1} max={Math.min(10, visit.duration)} onChange={value => onChange({ [long]: value }, long)} />}
    </Field>
  )
}

/** The film's picture: its size, its ground, where she stands and when her mouth moves. */
function Picture({ bench, film, act }: { bench: Bench, film: Film, act: Act }) {
  const { frame, stand, fades } = film
  const { who } = bench
  const order = film.others ? inOrder(wholeFilm(film)) : []
  const at = order.indexOf(who)
  const step = (by: 1 | -1) => act([{ do: 'cast', ...(who === undefined ? {} : { who }), set: { step: by } }], 'cast', undefined, true)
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
      {!film.action && (
        <Field name={words.fades} icon="light" aside={fades && <label className="ground" style={{ background: fades.colour ?? '#000000' }}><input type="color" aria-label={words.fadeColour} value={fades.colour ?? '#000000'} onChange={event => set({ fades: { colour: event.target.value } }, 'fade colour')} /></label>}>
          <div className="pair">
            {(['in', 'out'] as const).map(each => <Seconds key={each} name={words[each === 'in' ? 'fadeIn' : 'fadeOut']} value={fades?.[each] ?? 0} min={0} max={Math.min(MOST_FADE, film.seconds)} onChange={value => set({ fades: { [each]: value } }, `fade ${each}`)} />)}
          </div>
        </Field>
      )}
      {everyone(wholeFilm(film)).some(who => figureOf(wholeFilm(film), who)?.kind === 'livliv') && <LightSwitch film={film} act={act} />}
      <Field name={words.stands} icon="place" aside={order.length > 1 ? callOf(wholeFilm(film), who) : undefined}>
        <Standing stand={stand} onChange={(stand, name) => set({ stand }, name)} />
        {order.length > 1 && (
          <div className="pair">
            <Button wide disabled={at === 0} onClick={() => step(-1)}>{words.backward}</Button>
            <Button wide disabled={at === order.length - 1} onClick={() => step(1)}>{words.forward}</Button>
          </div>
        )}
      </Field>
      <MouthSettings film={film} set={set} />
      <Field name={words.length} icon="length" inline>
        <NumberInput name={words.length} className="input" value={Math.round(film.seconds)} min={1} max={1200} onChange={seconds => set({ seconds }, 'seconds')} />
      </Field>
    </>
  )
}
