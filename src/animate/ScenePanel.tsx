// Scenes drawn by code, at the right: those that are there to begin with, and of the one chosen what can be set of
// it, what it is written as, and what is wrong with it.

import type { Act } from './Inspector'
import type { Bench } from './bench'
import type { Film, Scene, Segment } from './document'
import type { SceneParam, SceneValues } from '../scenes/params'
import type { Key, KeyEase } from '../scenes/keys'
import type { ReadyScene } from '../scenes/ready'
import type { Trouble } from '../scenes/scenes'
import type { Kept } from './keptScenes'
import type { Group, KeptScene } from '../scenes/kept'
import type { ReactNode } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Field, IconButton, Link, Segments, Select, Track } from '../controls'
import { copy, language } from '../copy'
import { menuAt, menuUnder } from '../Menu'
import { isSame, keptOf, SCENE_FILE, showsWords } from '../scenes/kept'
import { keyNear, keysOf, ownAt, setAt, withKey, withoutKey } from '../scenes/keyed'
import { EASES, isKeyed, keyedAt, stepped } from '../scenes/keys'
import { goingWith, groundAt, placeNow, type PlaceParam } from '../scenes/placed'
import { isPlace } from '../scenes/places'
import { callOf, everyone, idOf } from './cast'
import { onPlacing, place, placing } from './placing'
import { paramName } from '../scenes/params'
import { drawsNothing, onlySteers } from '../scenes/uses'
import { READY_SCENES, readyScene, rowFor, SCENE_GROUPS } from '../scenes/ready'
import { knownParams, paramsOf, troubleOf } from '../scenes/scenes'
import { words } from './copy'
import { MOST_CODE } from './document'
import { isOn, sceneIn, sceneInstead, sceneTo, onceIn } from './sceneSteps'
import './scenes.css'

const PICTURES = import.meta.glob<string>('../scenes/ready/*.webp', { eager: true, query: '?url', import: 'default' })

/** Where one of one's own begins. */
const BLANK = `export const params = {
  colour: '#7c9cff',
}

export function draw({ ctx, width, height, time, beat, params }) {
  ctx.fillStyle = params.colour
  ctx.beginPath()
  ctx.arc(width / 2 + Math.sin(time) * 200, height / 2, 120 + 40 * beat.pulse, 0, 7)
  ctx.fill()
}
`

const none = () => {}
/** Those the user keeps; empty until they were read. */
function useKept({ keptScenes }: Bench): readonly Kept[] {
  const all = useSyncExternalStore(keptScenes.subscribe, keptScenes.snapshot)
  // Without them there are those that are there to begin with.
  useEffect(() => { keptScenes.read().catch(none) }, [keptScenes])
  return all ?? []
}

/** Those the user keeps, each by its picture. `onError`: they can be given away and taken off here too. */
function Own({ bench, carried, onPick, onError }: { bench: Bench, /** Whether one may be carried onto the timeline. */ carried?: true, onPick: (scene: KeptScene) => void, onError?: (error: unknown) => void }) {
  const all = useKept(bench)
  const [gone, setGone] = useState<KeptScene | null>(null)
  const { keptScenes } = bench
  if (all.length === 0 && !gone) return null
  const more = ({ id, scene }: Kept) => [
    { name: words.keptGive, run: () => {
      open({ directory: true, title: words.keptWhere }).then(async dir => {
        // Said as something done, not as something gone wrong.
        if (typeof dir === 'string') onError!(words.exported(await keptScenes.write(scene, dir)))
      }).catch(onError)
    } },
    { name: words.keptRemove, run: () => { keptScenes.remove(id).then(() => setGone(scene), onError) } },
  ]
  return (
    <div className="ready" role="group" aria-label={words.kept}>
      <span>{words.kept}{gone && !keptScenes.had(gone) && <Link name={words.keptBackOf(gone.name)} onClick={() => { keptScenes.back(gone).then(() => setGone(null)).catch(onError) }}>{words.keptBack}</Link>}</span>
      <div className="ready-scenes">
        {all.map(kept => (
          <div key={kept.id} className="own-scene" onContextMenu={onError && (event => menuAt(event, more(kept), event.currentTarget))}>
            <button type="button" title={kept.scene.name} data-carry={carried && ''} onClick={() => onPick(kept.scene)}>
              {kept.scene.picture ? <img src={kept.scene.picture} alt="" draggable={false} /> : <i aria-hidden />}<em>{kept.scene.name}</em>
            </button>
            {onError && <IconButton icon="more" name={copy.figureMore(kept.scene.name)} onClick={event => menuUnder(event, more(kept))} />}
          </div>
        ))}
      </div>
    </div>
  )
}

/** What is there to begin with, each by its picture. */
function Ready({ carried, disabled, onPick }: { carried?: true, disabled?: boolean, onPick: (id: ReadyScene) => void }) {
  return (
    <>
      {SCENE_GROUPS.map(group => (
        <div key={group} className="ready" role="group" aria-label={words.sceneGroups[group]}>
          <span>{words.sceneGroups[group]}</span>
          <div className="ready-scenes">
            {READY_SCENES.filter(each => each.group === group).map(({ id }) => (
              <button key={id} type="button" data-carry={carried && ''} disabled={disabled} onClick={() => onPick(id)}>
                <img src={PICTURES[`../scenes/ready/${id}.webp`]} alt="" draggable={false} /><em>{words.sceneNames[id]}</em>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

/** What a film has one of at a time, and how it is told. */
const ONCE: Partial<Record<Group, (code: string) => boolean>> = { words: showsWords, camera: onlySteers }

/** On the page of what the film is made of: puts one in where the film is looked at. */
export function SceneField({ bench, onChoose, onError }: { bench: Bench, onChoose: (id: string) => void, onError: (error: unknown) => void }) {
  const put = (scene: Scene & Pick<KeptScene, 'values'>, group: Group) => {
    const { film } = bench
    if (!film) return
    const { id, steps } = ONCE[group] ? onceIn(film, scene, bench.time, ONCE[group]) : sceneIn(film, scene, rowFor(group), bench.time, group === 'cut')
    bench.perform(steps, 'scene')
    const put = bench.film!.segments.find(each => each.id === id)
    if (put && !isOn(put, bench.time) && !bench.state.playing) bench.seek(put.start)
    onChoose(id)
  }
  const act = (run: () => void) => { try { run() } catch (error) { onError(error) } }
  const take = async () => {
    const path = await open({ title: words.keptOpen, filters: [{ name: words.kept, extensions: [SCENE_FILE, 'js', 'mjs'] }] })
    if (typeof path === 'string') onError(words.keptTaken((await bench.keptScenes.take(path)).scene.name))
  }
  return (
    <Field name={words.scenes} aside={<span className="links"><Link name={words.keptOpen} onClick={() => { take().catch(onError) }}>{words.keptTake}</Link><Link onClick={() => act(() => put({ name: words.sceneOwn, code: BLANK }, 'behind'))}>{words.sceneNew}</Link></span>}>
      <Own bench={bench} carried onError={onError} onPick={scene => act(() => put(scene, scene.group))} />
      <Ready carried onPick={id => {
        const { film } = bench
        readyScene(id, words.sceneNames[id]).then(scene => { if (bench.film?.id !== film?.id) return
          const { group } = READY_SCENES.find(each => each.id === id)!
          put(scene, group)
        }).catch(onError)
      }} />
    </Field>
  )
}

/** What can be set of a scene: a number from one to another, whole or not. */
export function NumberParam({ param, name, value, onChange }: { param: SceneParam & { kind: 'number' }, name: string, value: number, onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const { min, max, step } = param
  const shown = String(Math.round(value * 1000) / 1000)
  return (
    <div className="slider named">
      <span title={name}>{name}</span>
      <Track name={name} value={value} min={min} max={max} step={step} onChange={onChange} />
      <input type="number" className="number" aria-label={copy.numberOf(name)} value={typed ?? shown} min={min} max={max} step={step} onBlur={() => setTyped(null)} onChange={event => {
        setTyped(event.target.value)
        const read = event.target.valueAsNumber
        if (Number.isFinite(read)) onChange(Math.min(max, Math.max(min, read)))
      }} />
    </div>
  )
}

/** When the film is looked at, all along where it is `needed`: as it plays, too. */
export function useNow(bench: Bench, needed: boolean): number {
  const [now, setNow] = useState(bench.time)
  const { playing } = bench.state
  useEffect(() => {
    if (!needed) return
    let frame = 0
    const see = () => setNow(bench.time)
    const go = () => { see(); if (playing) frame = requestAnimationFrame(go) }
    go()
    const off = bench.onMove(see)
    return () => { cancelAnimationFrame(frame); off() }
  }, [bench, needed, playing])
  return needed ? now : bench.time
}

/** Beside what may change as a scene goes on: sets it at the moment that is looked at, or no more. */
export function KeyButton({ name, on, any, onClick }: { name: string, on: boolean, any: boolean, onClick: () => void }) {
  const what = on ? words.keyOff : words.key
  return <span className={any ? 'key-set any' : 'key-set'}><IconButton icon={on ? 'keySet' : 'key'} name={copy.setTo(name, what)} tip={what} pressed={on} onClick={onClick} /></span>
}

/** Whom a place goes with at `at`. */
function whomAt(param: PlaceParam, given: SceneValues[string] | null, at: number): string | undefined {
  const keys = keysOf(param, given)
  const value = keys ? (keys.findLast(key => key.at <= at) ?? keys[0]).value : given
  return isPlace(value) ? value.with : undefined
}

/** A place of the picture: shown on it (ScenePlaces.tsx). `onAim`: it is about to be. */
function Aim({ bench, segment, param: { key }, name, onAim, children }: { bench: Bench, segment: Segment, param: SceneParam, name: string, onAim: () => void, children: ReactNode }) {
  const now = useSyncExternalStore(onPlacing, placing)
  const on = now?.segment === segment.id && now.key === key
  useEffect(() => () => { if (placing()?.segment === segment.id) place(null) }, [bench, segment.id])
  return (
    <Field name={name} inline>
      <span className="keyed"><IconButton icon="aim" name={copy.setTo(name, words.sceneAim)} tip={words.sceneAim} pressed={on} onClick={() => { if (!on) onAim(); place(on ? null : { segment: segment.id, key }) }} />{children}</span>
    </Field>
  )
}

/** The scene on `segment`: what can be set of it. */
export function SceneSettings({ bench, film, segment, act, onError }: { bench: Bench, film: Film, segment: Segment, act: Act, onError: (error: unknown) => void }) {
  const scene = film.scenes![segment.scene!]
  const [params, setParams] = useState<readonly SceneParam[]>(() => knownParams(scene) ?? [])
  const [other, setOther] = useState(false)
  useEffect(() => {
    let stale = false
    // What is wrong with it is said below.
    paramsOf(scene).then(read => { if (!stale) setParams(read) }, () => {})
    return () => { stale = true }
  }, [scene.code])
  const time = useNow(bench, Object.values(segment.values ?? {}).some(isKeyed))
  const [at, within] = [ownAt(segment, time), 0.5 / film.frame.fps]
  /** The moment looked at in the scene's own time; elsewhere in the film its nearest is gone to. */
  const here = () => {
    if (bench.state.playing) bench.pause()
    const there = setAt(segment, bench.time, 1 / film.frame.fps)
    if (there !== bench.time) bench.seek(there)
    return ownAt(segment, there)
  }
  const set = (key: string, value: SceneValues[string] | null, at?: number) => {
    // At each moment it is a step of its own.
    act([{ do: 'change', id: segment.id, set: { values: { [key]: value } as Segment['values'] } }], 'change', `${segment.id} value ${key} ${at ?? ''}`)
    if (at === undefined && !bench.state.playing && !isOn(segment, bench.time)) bench.seek(segment.start + segment.duration / 2)
  }
  const { trouble, again } = useTrouble(bench, scene, segment)
  const pictures = Object.entries(film.media).filter(([, { kind }]) => kind === 'picture')
  const one = (param: SceneParam) => {
    const { key } = param
    const name = paramName(param, language)
    const given = segment.values?.[key] ?? param.value
    if (param.kind === 'number' || param.kind === 'colour' || param.kind === 'point' || param.kind === 'area') {
      const isAt = param.kind === 'point' || param.kind === 'area'
      const keys = keysOf(param, given)
      const now = keys ? stepped(keyedAt(keys, at), param.kind === 'number' && param.whole) : given
      const near = keys ? keyNear(keys, at, within) : -1
      const put = (value: Key['value']) => {
        if (!keys) return set(key, value)
        const at = here()
        set(key, withKey(keys, at, value, within), at)
      }
      /** A place as it is seen now: that goes by the shot and the faces of the moment. */
      const placed = () => { const { time } = bench; const ground = groundAt(film, segment, time, bench.state.her?.run ?? null); return { ground, ...placeNow(param as PlaceParam, given, ownAt(segment, time), ground) } }
      const turn = () => {
        const at = here()
        const there = keys && keyNear(keys, at, within) >= 0
        set(key, there ? withoutKey(keys, at, within) : withKey(keys ?? [], at, isAt ? placed().value : keys ? stepped(keyedAt(keys, at), param.kind === 'number' && param.whole) : given as Key['value'], within), at)
      }
      const whom = isAt ? whomAt(param as PlaceParam, given, at) : undefined
      const button = <KeyButton name={name} on={near >= 0} any={keys !== null} onClick={turn} />
      return (
        <Fragment key={key}>
          {param.kind === 'number'
            ? <div className="keyed"><NumberParam param={param} name={name} value={typeof now === 'number' ? now : param.value} onChange={put} />{button}</div>
            : param.kind === 'colour' ? <Field name={name} inline><span className="keyed"><label className="ground" style={{ background: String(now) }}><input type="color" aria-label={name} value={String(now)} onChange={event => put(event.target.value)} /></label>{button}</span></Field>
            : <Aim bench={bench} segment={segment} param={param} name={name} onAim={here}>{button}</Aim>}
          {isAt && (film.figure || whom !== undefined) && <Field name={words.sceneGoes} inline><Select name={copy.setTo(name, words.sceneGoes)} value={whom ?? ''} onChange={picked => { here(); const seen = placed(); put(goingWith(param as PlaceParam, seen, picked || undefined, seen.ground)) }}><option value="">{words.sceneGoesNone}</option>{whom !== undefined && !everyone(film).some(who => idOf(who) === whom) && <option value={whom} disabled>{words.sceneGoesGone}</option>}{everyone(film).map(who => <option key={idOf(who)} value={idOf(who)}>{callOf(film, who)}</option>)}</Select></Field>}
          {keys && near >= 0 && near < keys.length - 1 && <Field name={words.ease} inline><Select name={copy.setTo(name, words.ease)} value={keys[near].ease ?? 'soft'} onChange={ease => set(key, keys.map((each, index) => (index === near ? { ...each, ease: ease as KeyEase } : each)), at)}>{EASES.map(ease => <option key={ease} value={ease}>{ease === 'hold' ? words.thens.hold : words.eases[ease]}</option>)}</Select></Field>}
          {bench.scenes.known(segment.id)?.unread.includes(key) && <p className="hint">{words.keyUnread}</p>}
        </Fragment>
      )
    }
    const now = given !== null && isKeyed(given) ? param.value : given
    if (param.kind === 'toggle') return <Field key={key} name={name} inline><Segments name={name} value={now === true ? 'on' : 'off'} choices={(['off', 'on'] as const).map(value => ({ value, name: words.sceneToggle[value] }))} onPick={value => set(key, value === 'on')} /></Field>
    if (param.kind === 'choice') return <Field key={key} name={name} inline><Select name={name} value={String(now)} onChange={value => set(key, value)}>{param.choices.map((choice, at) => <option key={choice} value={choice}>{paramName({ name: param.names?.[at] ?? choice, key: choice }, language)}</option>)}</Select></Field>
    if (param.kind === 'image') {
      const add = async () => {
        const path = await open({ title: name, filters: [{ name, extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
        if (typeof path !== 'string') return
        const { media } = await bench.addMedia(path, 'image')
        set(key, media)
      }
      return (
        <Field key={key} name={name} aside={<Link name={copy.setTo(name, words.put)} onClick={() => { add().catch(onError) }}>{words.put}</Link>}>
          {pictures.length > 0 && <Select name={name} value={typeof now === 'string' ? now : ''} onChange={value => set(key, value === '' ? null : value)}><option value="">{words.sceneNone}</option>{pictures.map(([id, media]) => <option key={id} value={id}>{media.name}</option>)}</Select>}
        </Field>
      )
    }
    return <Field key={key} name={name}><input className="input" aria-label={name} maxLength={500} value={String(now)} onChange={event => set(key, event.target.value)} /></Field>
  }
  const kept = useKept(bench)
  const [keeping, setKeeping] = useState(false)
  const has = useMemo(() => knownParams(scene) !== null && kept.some(({ scene }) => isSame(scene, keptOf(film, segment, params))), [kept, film.scenes, segment, params])
  const keep = () => {
    setKeeping(true)
    bench.keptScenes.keep(film, segment).catch(onError).finally(() => setKeeping(false))
  }
  const changed = segment.values !== undefined && Object.keys(segment.values).length > 0
  return (
    <>
      {trouble && (
        <div className="scene-wrong" role="alert">
          <p>{troubleSaid(trouble)}</p>
          {trouble.kind !== 'wrong' && <Button onClick={again}>{words.sceneAgain}</Button>}
        </div>
      )}
      <Field name={words.sceneSet} aside={<span className="links">{changed && <Link onClick={() => act([{ do: 'change', id: segment.id, set: { values: Object.fromEntries(Object.keys(segment.values!).map(key => [key, null])) as unknown as Segment['values'] } }], 'change')}>{words.asStyled}</Link>}<Link name={has ? words.keptDone : words.keptKeep} disabled={has || keeping || trouble !== null} onClick={keep}>{has ? words.keptDone : words.keptKeep}</Link><Link expanded={other} onClick={() => setOther(!other)}>{words.swap}</Link></span>}>
        {other && <Own bench={bench} onPick={scene => { setOther(false); act(sceneInstead(bench.film!, segment, scene), 'scene') }} />}
        {other && <Ready onPick={id => { readyScene(id, words.sceneNames[id]).then(scene => { setOther(false); act(sceneInstead(bench.film!, segment, scene), 'scene') }).catch(onError) }} />}
        {params.length === 0 && !other && !trouble && <p className="hint">{words.sceneNothing}</p>}
      </Field>
      {params.map(one)}
    </>
  )
}

/** What is wrong with a scene, in the page's words but for what the code itself says. */
const troubleSaid = ({ kind, message, line }: Trouble) => (kind === 'wrong' ? words.sceneWrong(line, message) : words.sceneTroubles[kind])

/** What became of the scene on `segment`: read for it alone where it was not looked at yet. */
function useTrouble(bench: Bench, scene: Scene, segment: Segment) {
  const known = bench.scenes.known(segment.id)
  const [unread, setUnread] = useState<Trouble | null>(null)
  useEffect(() => {
    let stale = false
    setUnread(null)
    paramsOf(scene).catch(error => { if (!stale) setUnread(troubleOf(error)) })
    return () => { stale = true }
  }, [scene.code])
  return { trouble: known?.trouble ?? unread, said: known?.said ?? [], again: () => {
    bench.scenes.again(segment.id, scene)
    setUnread(null)
    // It is drawn only where it is seen.
    if (!isOn(segment, bench.time)) bench.seek(segment.start + segment.duration / 2)
  } }
}

/** Where the scene on `segment` stands and what it is written as; between them how it lies there. */
export function SceneCode({ bench, film, segment, act, children }: { bench: Bench, film: Film, segment: Segment, act: Act, children?: ReactNode }) {
  const scene = film.scenes![segment.scene!]
  const [shown, setShown] = useState(false)
  const [text, setText] = useState(scene.code)
  const { trouble, said } = useTrouble(bench, scene, segment)
  const numbers = useRef<HTMLPreElement>(null)
  const latest = useRef({ text, was: scene.code })
  latest.current.text = text
  const [other, setOther] = useState(false)
  // Changed elsewhere: undone, or by an agent. What was typed meanwhile stays, and that is said.
  useEffect(() => {
    const { text, was } = latest.current
    if (scene.code === was) return
    latest.current.was = scene.code
    if (text === was) setText(scene.code)
    else setOther(text !== scene.code)
  }, [scene.code])
  const keep = () => {
    const { text, was } = latest.current
    if (text === was || text.trim() === '') return
    latest.current.was = text
    setOther(false)
    act([{ do: 'scene', id: segment.scene!, scene: { ...scene, code: text } }], 'code')
  }
  const leave = useRef(keep)
  leave.current = keep
  // Not into another film that was opened meanwhile: its scenes are called the same.
  useEffect(() => () => { if (bench.film?.id === film.id && bench.film.scenes?.[segment.scene!]) leave.current() }, [])
  const lines = text.split('\n').length
  return (
    <>
      {(segment.row !== 'front' || !drawsNothing(scene.code)) && <Field name={words.scenePlace} inline><Segments name={words.scenePlace} value={segment.row as 'backdrop' | 'front'} choices={(['backdrop', 'front'] as const).map(row => ({ value: row, name: words.rows[row] }))} onPick={row => { if (row !== segment.row) act(sceneTo(bench.film!, segment, row), 'change') }} /></Field>}
      {children}
      <Field name={words.sceneCode} aside={<span className="links"><Link expanded={shown} onClick={() => setShown(!shown)}>{shown ? copy.close : words.sceneShow}</Link></span>}>
        {shown && (
          <>
            <div className="code">
              <pre ref={numbers} aria-hidden>{Array.from({ length: lines }, (_, index) => <span key={index} className={trouble?.line === index + 1 && text === scene.code ? 'bad' : undefined}>{index + 1}{'\n'}</span>)}</pre>
              <textarea wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label={words.sceneCode} maxLength={MOST_CODE} value={text} onChange={event => setText(event.target.value)} onBlur={() => { if (document.hasFocus() && !other) keep() }} onScroll={event => { numbers.current!.scrollTop = event.currentTarget.scrollTop }} onKeyDown={event => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  event.stopPropagation()
                  keep()
                } else if (event.key === 'Tab' && !event.shiftKey) {
                  event.preventDefault()
                  // As typed: it can be undone as the rest is.
                  document.execCommand('insertText', false, '  ')
                }
              }} />
            </div>
            {other && text !== scene.code && <p className="hint">{words.sceneOther}</p>}
            {said.length > 0 && <pre className="scene-said">{said.join('\n')}</pre>}
            <Button wide disabled={text === scene.code || text.trim() === ''} onClick={keep}>{words.sceneTake}</Button>
          </>
        )}
      </Field>
    </>
  )
}
