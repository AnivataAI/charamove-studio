// The animation workspace: the films there are at the left, the one that is open in the middle, what
// it is made of and what there is to change at the right, and the timeline along the foot. What it does, it does through the
// bench (bench.ts), as an agent does.

import type { ReactNode } from 'react'
import type { Command } from '../keys'
import type { Items } from '../menuItems'
import type { Message } from '../saying'
import type { Dropped, Figure, StudioHost } from '../host'
import type { LivLivAccount } from '../livlivAccount'
import type { LivLivShelf } from '../livlivShelf'
import { useLivLiv } from '../livliv/useLivLiv'
import type { Given } from '../project'
import { PROJECT_FILE } from '../project'
import type { FigureDesk } from '../figureDesk'
import type { AgentDesk } from './agentDesk'
import type { Film, Segment } from './document'
import type { Ready } from './bench'
import type { ReadyAction } from './readyActions'
import type { Kind, Known } from './MediaPanel'
import type { Fitted } from './bench'
import type { TakenLines } from './lineWork'
import type { Act } from './Inspector'
import type { Pictures, Stretch, Written } from './written'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { MAKERS } from '../characters'
import { Button, IconButton, Link, Segments } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { nudgeOf } from '../keys'
import { menuAt, useMenuOf } from '../Menu'
import { LINE } from '../menuItems'
import { Messages } from '../Messages'
import { ShortcutsSheet } from '../ShortcutsSheet'
import { PanelEdge } from '../PanelEdge'
import { SCENE_FILE } from '../scenes/kept'
import { usePanels } from '../usePanels'
import { useShortcuts } from '../useShortcuts'
import { ReadyActions, readyNameOf } from './ActionPanel'
import { Agent } from './agent'
import { Bench } from './bench'
import { ExportDialog } from './ExportDialog'
import { ofFilm } from '../remarks'
import { RemarksBar } from '../RemarkStage'
import { said, words } from './copy'
import { endOf, idsOf, intoAfter, madeLonger, PARTS, SHORTEST } from './document'
import { FilmStage } from './FilmStage'
import { Inspector } from './Inspector'
import { DIALOGUE, withoutLine } from './lines'
import { sayAll, takeLines } from './lineWork'
import { kindOf, MediaPanel, untitled } from './MediaPanel'
import type { Characters } from './SourcePanel'
import { Figures, Source } from './SourcePanel'
import { partsNow } from './plan'
import { PlanPanel } from './PlanPanel'
import { perMinute, pulseOf } from './pulse'
import { BLANK, IDLE } from './readyActions'
import { seenAt } from './adding'
import { shotAt, shotsOf } from './camera'
import { landingNow } from './carry'
import { kindsOf } from './CameraPanel'
import { alone, copied, spanOf } from './arrange'
import { barred, shiftOf } from './room'
import { callOf, everyone, filmOf, idOf, isAlong, lined, showsOf, standing, visitAt, whoOf } from './cast'
import type { Who } from './cast'
import type { Step } from './commands'
import { done } from './commands'
import { around, shifted, shotHere, without } from './shots'
import { Timeline } from './Timeline'
import { asWanted } from './written'
import './animate.css'
import { Passing } from '../motion'

export const SOUND_FILES = ['wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus']
/** `ENDING` of src-tauri/src/film_file.rs. */
/** What a film comes in: a project, or a film without its figures as studios wrote before. */
const FILM_FILES = [PROJECT_FILE, 'charafilm']
const CHARACTER_FILES = Object.values(MAKERS).map(({ ending }) => ending)
const VIDEO_FILES = ['mp4', 'mov', 'm4v', 'webm', 'mkv']
export const PICTURE_FILES = ['png', 'jpg', 'jpeg', 'webp', ...VIDEO_FILES]

/** Takes what is being typed before what is pressed next: choosing something else would close the field first. */
function leaveField(pressed: Element) {
  const field = document.activeElement
  // What is marked in the picture takes its own words, and its buttons are of them.
  if (pressed.closest('.remark, .remarks-bar, .remark-said') && field?.closest('.remark-said')) return
  if (field instanceof HTMLElement && field.matches('input, textarea') && !field.contains(pressed) && !pressed.closest('label')?.contains(field)) field.blur()
}

const isStopped = (error: unknown) => error instanceof Error && error.message === 'stopped'

export function AnimationWorkspace({ host, desk, figureDesk, livlivAccount, livlivShelf, onConnectLivLiv, onLivLiv, known, shown, covered, switcher, agents, onConnect, onSettings, onReady, onShow, onFigures, handed, onFigureProject }: {
  host: StudioHost
  desk: AgentDesk
  /** Where an AI finds the figure that is open in the other workspace. */
  figureDesk: FigureDesk
  livlivAccount: LivLivAccount
  livlivShelf: LivLivShelf
  onConnectLivLiv: () => void
  /** There is a character of LivLiv's on this computer. */
  onLivLiv: (here: true) => void
  known: Known
  shown: boolean
  /** Something lies over the window. */
  covered: boolean
  switcher: ReactNode
  /** What shows the AIs that are connected, and how to connect one. */
  agents: ReactNode
  /** Connects an AI, while none is. */
  onConnect: (() => void) | null
  onSettings: () => void
  /** What there is has been looked for: it can be shown. */
  onReady: () => void
  /** Has this workspace shown. */
  onShow: () => void
  /** Has the other one shown, where figures are opened. */
  onFigures: () => void
  /** The file of a film's project, opened in the other workspace. */
  handed: Given | null
  /** Has a figure's project opened where figures are. */
  onFigureProject: (path: string) => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  /** The segments that are chosen, by id. */
  const [picks, setPicks] = useState<readonly string[]>([])
  /** A stretch of time that is chosen instead of segments. */
  const [stretch, setStretch] = useState<{ from: number, to: number } | null>(null)
  /** What was copied, and of which film. */
  const [copies, setCopies] = useState<{ film: string, segments: readonly Segment[] } | null>(null)
  const setChosen = useCallback((id: string | null) => setPicks(id === null ? [] : [id]), [])
  /** Places are marked for an AI to change, and which of them is chosen. */
  const [marking, setMarking] = useState(false)
  const [marked, setMarked] = useState<number | null>(null)
  const mark = (on: boolean) => {
    setMarking(on)
    setMarked(null)
  }
  const [keys, setKeys] = useState(false)
  /** What it is to be exported as is asked for. */
  const [asking, setAsking] = useState(false)
  const [asked, setAsked] = useState<{ id: string, as: Partial<Written> } | null>(null)
  const [dropping, setDropping] = useState<string | null>(null)
  /** It is over the timeline, which has to be seen then. */
  const [onRows, setOnRows] = useState(false)
  /** The films there are have been looked for, and the last one opened. */
  const [begun, setBegun] = useState(false)
  /** A figure is being got ready: one at a time. */
  const [taking, setTaking] = useState(false)
  const took = useRef(false)
  const panels = usePanels()
  const fail = useCallback((error: unknown) => {
    console.error(error)
    const own = said(error)
    setMessages([{ text: own ?? copy.failed(error instanceof Error ? error.message : String(error)), bad: true }])
  }, [])
  const say = useCallback((text: string, good = false, stays = false) => setMessages([{ text, good, stays }]), [])
  /** What is said in words of its own, or gone wrong. */
  const troubled = useCallback((error: unknown) => (typeof error === 'string' ? say(error, false, true) : fail(error)), [say, fail])
  const bench = useMemo(() => new Bench(host, fail), [host, fail])
  /** All of the bench; what is of one figure is looked at and changed as it is of the one that is worked on: `state` and `film` are of that one alone. */
  const all = useSyncExternalStore(bench.subscribe, bench.snapshot)
  const { seen: whole, who } = bench
  const film = whole && filmOf(whole, who)
  /** The plan an AI laid before the user is looked at: nothing is changed in it by hand. */
  const planning = whole !== bench.film
  /** The part of it that is looked at. */
  const [part, setPart] = useState<string | null>(null)
  const { store } = all
  const own = bench.member(who)
  const state = useMemo(() => ({ ...all, her: own }), [all, own])
  const livlivHere = all.characters.some(({ kind }) => kind === undefined)
  useEffect(() => { if (livlivHere) onLivLiv(true) }, [livlivHere, onLivLiv])
  /** With when each of them is seen, those too who are seen all along. */
  const line = film && lined(film)

  // The film made last is there when one comes back to it.
  useEffect(() => {
    bench.start().then(lost => { if (lost > 0) say(words.lost(lost), false, true) }, fail).finally(() => { setBegun(true); onReady() })
    const leave = () => { bench.write().catch(() => {}) }
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [bench, fail, say])
  useEffect(() => {
    if (!shown) bench.pause()
    else void bench.listCharacters().catch(() => {})
  }, [bench, shown])
  // An AI works on the same bench, whichever workspace is looked at.
  const latest = useRef({ known, onShow })
  latest.current = { known, onShow }
  useEffect(() => {
    const agent = new Agent(host, bench, () => latest.current.onShow(), figureDesk, undefined, { account: livlivAccount, shelf: livlivShelf })
    const stop = desk.serve(call => agent.answer(call), () => agent.stop())
    return () => {
      stop()
      agent.dispose()
    }
  }, [host, bench, desk, figureDesk, livlivAccount, livlivShelf])
  useEffect(() => {
    bench.gone = figureDesk.gone
    bench.onFiguresCame = figures => figureDesk.came(figures)
    figureDesk.filmed = () => bench.packages
    return () => { figureDesk.filmed = () => [] }
  }, [figureDesk, bench])
  useEffect(() => {
    const letGo = () => bench.hold(false)
    window.addEventListener('pointerup', letGo)
    window.addEventListener('pointercancel', letGo)
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('pointerup', letGo)
      window.removeEventListener('pointercancel', letGo)
      window.removeEventListener('blur', letGo)
    }
  }, [bench])
  // What was said of the one that was open is not of this one.
  useEffect(() => { setChosen(null); setStretch(null); setPart(null); setAsking(false); setMessages([]) }, [film?.id])
  useEffect(() => { if (planning) { setChosen(null); setMarking(false); setMarked(null) } }, [planning])
  useEffect(() => { if (state.missing.length > 0) setMessages([{ text: words.missing, bad: true }]) }, [film?.id, state.missing.length])

  /** Those that are still there. */
  const picked = useMemo(() => {
    const ids = new Set(planning ? [] : picks)
    return new Set(ids.size === 0 ? [] : line?.segments.flatMap(({ id }) => (ids.has(id) ? [id] : [])))
  }, [picks, planning, line?.segments])
  const many = picked.size > 1 ? picked.size : 0
  // One or the other is chosen.
  useEffect(() => { if (picked.size > 0) setStretch(null) }, [picked])
  /** The time that is chosen, as far as the film goes: of a film, not of an action. */
  const span = useMemo(() => {
    if (!stretch || !film || film.action || planning) return null
    const to = Math.min(film.seconds, stretch.to)
    return to - stretch.from >= SHORTEST ? { from: stretch.from, to } : null
  }, [stretch, film?.seconds, film?.action, planning])
  /** What is in the way of those that are moved with the arrow keys, from where they were when the key went down. */
  const nudged = useRef<{ from: Film, key: string, bars: ReturnType<typeof barred> } | null>(null)
  const segment = picked.size === 1 ? line!.segments.find(({ id }) => picked.has(id))! : null
  useEffect(() => { bench.chosen = many ? [...picked] : segment?.id ?? null }, [bench, picked])
  const act = (change: () => unknown) => {
    try {
      change()
    } catch (error) {
      fail(error)
    }
  }

  const tried: Act = (steps, label, key, said) => {
    try {
      return bench.perform(steps, label, { key, ...(said ? { said } : {}) })
    } catch (error) {
      fail(error)
      return []
    }
  }

  /** `of`: for whom; the first one's `who` is undefined, which is not the same as none said. */
  const fit = async (of: { who: Who } = bench) => {
    const { who } = of
    try {
      const { mouth, byWords, captions } = await bench.fit({ whole: false, who })
      say(byWords || captions > 0 ? words.fitted(mouth, captions) : words.heardOnly, byWords || captions > 0)
    } catch (error) {
      fail(error)
    }
  }
  const caption = async () => {
    try {
      const { captions } = await bench.fit({ whole: false, mouth: false, captions: true })
      say(words.captioned(captions), captions > 0)
    } catch (error) {
      fail(error)
    }
  }
  const shoot = async () => {
    try {
      const { shots } = await bench.fit({ whole: false, mouth: false, captions: false, shots: true })
      say(words.shotsMade(shots), shots > 0)
    } catch (error) {
      fail(error)
    }
  }
  /** Has the lines `ids` listened to: the mouth of each goes by what is said, and with `whole` she is drafted by it. */
  const fitLines = async (ids: readonly string[] | undefined, whole: boolean) => bench.fit({ whole, ...(ids ? { lines: ids } : {}) })
  const unsaidOf = ({ unsaid = 0 }: Fitted) => (unsaid > 0 ? words.linesUnsaid(unsaid) : '')
  const fitText = async (ids?: readonly string[]) => {
    try {
      await fitLines(ids, false)
    } catch (error) {
      fail(error)
    }
  }
  /** Takes the voices among `paths` in, and has all that is new made. */
  const takeVoices = async (paths: string[]) => {
    try {
      const { store } = bench.state
      const voices = await host.voices(paths)
      if (bench.state.store !== store) throw new Error('the film was closed')
      if (voices.length === 0) return say(words.noVoices)
      const taken: TakenLines = await takeLines(bench, voices)
      const fresh = [...taken.added, ...taken.again]
      const fitted = fresh.length > 0 ? await fitLines(fresh, true) : null
      const { lost, over, same } = taken
      const names = lost.slice(0, 3).map(({ name }) => name).join(words.comma)
      setMessages([
        ...(fresh.length + same > 0 ? [{ text: `${words.linesTaken(taken.added.length, taken.again.length, same)}${fitted ? unsaidOf(fitted) : ''}`, good: fresh.length > 0 }] : []),
        ...(lost.length > 0 ? [{ text: words.linesLost(lost.length, names), bad: true }] : []),
        ...(over > 0 ? [{ text: words.linesOver(over), bad: true }] : []),
      ])
    } catch (error) {
      fail(error)
    }
  }
  const putVoices = async (folder: boolean) => {
    try {
      const path = folder ? await open({ directory: true, title: words.putFolder }) : await open({ multiple: true, title: words.putFiles, filters: [{ name: words.voice, extensions: SOUND_FILES }] })
      const paths = typeof path === 'string' ? [path] : path ?? []
      if (paths.length > 0) await takeVoices(paths)
    } catch (error) {
      fail(error)
    }
  }
  const takeTable = (table: string): boolean => {
    try {
      const { changed, many, astray } = sayAll(bench, table)
      say(words.tableTaken(many, astray), many > 0)
      if (changed.length > 0) void fitText(changed)
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }
  const addText = (row?: 'front' | 'backdrop') => act(() => setChosen(bench.addText(words.newText, row)))
  const addCaption = () => act(() => setChosen(bench.addCaption(words.newCaption)))
  const draft = async (settings: Film['draft'], of: { who: Who } = bench) => {
    const { who } = of
    try {
      const { byWords, musicOnly } = await bench.fit({ whole: true, settings, who, behind: id => words.sceneNames[id] })
      if (bench.film?.action?.lines) return say(words.linesDrafted, true)
      say(musicOnly ? words.draftedMusic : byWords ? words.drafted : `${words.drafted}${words.space}${words.heardOnly}`, true)
    } catch (error) {
      fail(error)
    }
  }
  /** With her and her voice there, and nothing made of them yet, the first draft is. */
  const begin = async (who: Who) => {
    const film = bench.film && filmOf(bench.film, who)
    if (film?.figure && film.segments.some(({ kind }) => kind === 'voice') && !film.segments.some(({ row }) => row === 'her' || row === 'mouth')) await draft(film.draft, { who })
  }
  const takeIn = async (path: string, role: 'voice' | 'backing' | 'effect' | 'picture', row?: 'front', at?: number) => {
    const { who } = bench
    try {
      const { segment } = await bench.addMedia(path, role, { who, ...(row ? { row } : {}), ...(at === undefined ? {} : { at }) })
      if (row || role === 'effect') setChosen(segment)
      if (role === 'voice') await begin(who)
      const pulse = role === 'backing' && bench.film ? pulseOf(bench.film) : null
      if (pulse) say(words.heardBeats(perMinute(pulse.each), bench.film!.segments.some(({ row, source }) => row === 'her' && source === 'auto')), true)
    } catch (error) {
      fail(error)
    }
  }
  const perform = async () => {
    try {
      const path = await open({ title: words.addPerformance, filters: [{ name: words.rows.performance, extensions: VIDEO_FILES }] })
      if (typeof path !== 'string') return
      const { segment, recording, seconds, unseen } = await bench.addPerformance(path)
      setChosen(segment)
      say(words.performed(seconds, recording.seconds, unseen), true)
    } catch (error) {
      if (error instanceof Error && error.message === 'cut') say(words.readingStopped)
      else fail(error)
    }
  }
  const put = async (role: 'voice' | 'backing' | 'effect' | 'picture' | 'performance', row?: 'front') => {
    if (role === 'performance') return perform()
    try {
      const path = await open({ title: role === 'picture' ? words.addPicture : words[role], filters: [{ name: role === 'picture' ? words.picture : words[role], extensions: role === 'picture' ? PICTURE_FILES : SOUND_FILES }] })
      if (typeof path === 'string') await takeIn(path, role, row)
    } catch (error) {
      fail(error)
    }
  }
  /** Which of the works are listed: those the open one is of, until the others are asked for. */
  const [kind, setKind] = useState<Kind>('film')
  useEffect(() => { if (film) setKind(kindOf(film)) }, [film?.id])
  /** An action to begin once it is said whose. */
  const [wanted, setWanted] = useState<ReadyAction | null>(null)
  useEffect(() => setWanted(null), [film?.id])
  /** Begins one from `action` with `ready`, and has it go: it is there to be seen. */
  const startAction = async (action: ReadyAction, ready: Ready) => {
    const { films } = bench.state
    const plain = action === DIALOGUE ? words.untitledLines(films.filter(({ lines }) => lines).length + 1) : action === BLANK ? words.untitledAction(films.filter(({ action, lines }) => action && !lines).length + 1) : readyNameOf(action)
    let [name, number] = [plain, 2]
    while (films.some(each => each.name === name)) name = `${plain} ${number++}`
    await bench.act(name, action, ready)
    await bench.loaded()
    // With nothing said yet there is nothing to be seen.
    if (action !== DIALOGUE) await bench.play()
  }
  const beginAction = async (action: ReadyAction) => {
    try {
      const ready = await bench.own()
      if (ready) await startAction(action, ready)
      else setWanted(action)
    } catch (error) {
      fail(error)
    }
  }
  /** Has `made` in the film that is open, or begins one with it. */
  const putReady = async (made: () => Promise<Ready>, add = false) => {
    if (took.current) return
    took.current = true
    setTaking(true)
    const { who, film: before } = bench
    try {
      const ready = await made()
      const { film } = bench
      if (before ? film?.id !== before.id : film !== null && film.figure !== null) throw new Error('the film was closed')
      if (film && add) await bench.joinFigure(ready)
      else if (film) await bench.putFigure(ready, { who })
      else await bench.create(untitled(bench.state.films), ready)
    } catch (error) {
      return fail(error)
    } finally {
      took.current = false
      setTaking(false)
    }
    // One who is put beside another does nothing until it is said: what is heard may not be theirs.
    if (!add) await begin(who)
    // Another may have been opened while they were made ready.
    else if (bench.film && bench.film.id === before?.id) seeAll(bench.film)
  }
  /** Goes to a shot of the whole picture when the one that is on is nearer: who was just put in may not be in it. */
  const seeAll = (film: Film) => {
    const near = (shot: Segment | null) => shot !== null && shot.kind !== 'whole'
    if (bench.state.playing || !near(shotAt(film, bench.time))) return
    const wide = shotsOf(film).find(shot => !near(shot))
    if (wide) bench.seek(seenAt(wide))
    else say(words.joinedUnseen)
  }
  const openCharacter = (path: string, add = false) => putReady(async () => bench.readyCharacter(await bench.takeCharacter(path)), add)
  const livliv = useLivLiv({ host, bench, account: livlivAccount, shelf: livlivShelf, filmId: film?.id, onConnect: onConnectLivLiv, onReady: putReady, onError: fail })
  /** Others' characters are for films, not for actions. */
  const characters: Characters | null = wanted || film?.action || (!film && kind !== 'film') ? null : {
    all: state.characters,
    onCharacter: (character, add) => void putReady(() => bench.readyCharacter(character), add),
    onOurs: onFigures,
    onOpen: (kind, add) => {
      const { name, ending } = MAKERS[kind]
      open({ title: words.characterFile(name), filters: [{ name: words.characterFile(name), extensions: [ending] }] })
        .then(path => (typeof path === 'string' ? openCharacter(path, add) : undefined)).catch(fail)
    },
    onRemove: ({ hash }) => { bench.removeCharacter(hash).catch(fail) },
    livliv,
  }
  const setFigure = async (figure: Figure) => {
    if (took.current) return
    took.current = true
    setTaking(true)
    const { who } = bench
    try {
      const action = wanted ?? (bench.film || kind === 'film' ? null : kind === 'lines' ? DIALOGUE : IDLE)
      if (action) {
        const at = bench.film?.id
        const ready = await bench.ready(figure, figure.name)
        // Another was opened meanwhile: that is what is wanted now.
        if (bench.film?.id === at) await startAction(action, ready)
      } else if (bench.film) {
        await bench.setFigure(figure, figure.name)
      } else {
        // Begun once she is there: one that could not be fetched leaves no empty film behind.
        const ready = await bench.ready(figure, figure.name)
        // Another was begun or opened meanwhile, by hand or by an AI: hers if it has no one yet.
        const { film } = bench as { film: Film | null }
        if (!film) await bench.create(untitled(bench.state.films), ready)
        else if (film.figure === null) await bench.putFigure(ready)
        else throw new Error('the film was closed')
      }
    } catch (error) {
      return fail(error)
    } finally {
      took.current = false
      setTaking(false)
    }
    await begin(who)
  }
  const join = (figure: Figure) => putReady(() => bench.ready(figure, figure.name), true)
  const leave = (who: Who) => act(() => bench.leaveFigure(who))
  /** Where to is being asked for. */
  const choosing = useRef(false)
  const canExport = film !== null && !state.exporting && (film.figure === null || bench.complete) && (film.action?.lines === undefined || film.segments.some(({ kind }) => kind === 'voice'))
  // Not to come up again by itself, over whatever is there by then.
  useEffect(() => { if (!canExport || !shown) setAsking(false) }, [canExport, shown])
  /** What is exported is the film as it is: it is that which is seen then. */
  const askExport = () => {
    if (!canExport) return
    if (planning) bench.put({ plain: true })
    setAsking(true)
  }
  const exportFilm = async (name: string, of: { pictures?: Pictures, part?: Stretch, alone?: boolean } = {}) => {
    if (!film || choosing.current) return
    choosing.current = true
    const as = asWanted(film, asked?.id === film.id ? asked.as : {})
    try {
      const dir = await open({ directory: true, title: words.exportHint })
      // Closed without one: what was asked for is still there.
      if (typeof dir !== 'string') return
      setAsking(false)
      // An AI opened another meanwhile.
      if (bench.film?.id !== film.id) throw new Error('the film was closed')
      say(words.exportHow, false, true)
      const { path, paths, sheets } = await bench.export(dir, name, { as, ...of })
      const { width } = film.frame
      say(words.exported(path) + (paths && paths.length > 1 ? ` (+${paths.length - 1})` : '') + (sheets && sheets[0].frame.width < width ? words.shrunk(width, sheets[0].frame.width) : ''), true, true)
    } catch (error) {
      if (isStopped(error)) say(words.errors.stopped)
      else fail(error)
    } finally {
      choosing.current = false
    }
  }

  /** Writes a film as a file of its own, with what is in it. */
  const saveFilm = async (id: string) => {
    if (choosing.current) return
    choosing.current = true
    try {
      const dir = await open({ directory: true, title: words.exportHint })
      if (typeof dir !== 'string') return
      setAsking(false)
      say(words.exported(await bench.saveFile(id, dir)), true, true)
    } catch (error) {
      if (isStopped(error)) say(words.saveStopped)
      else fail(error)
    } finally {
      choosing.current = false
    }
  }
  const takeFilm = (path: string) => bench.takeFile(path).then(lost => { if (lost > 0) fail(words.lost(lost)) }, error => {
    if (isStopped(error)) say(words.openStopped)
    else if (error instanceof Error && error.message === 'project-figure') onFigureProject(path)
    else fail(error)
  })
  const tookGiven = useRef<Given | null>(null)
  useEffect(() => {
    if (!handed || tookGiven.current === handed || !begun) return
    tookGiven.current = handed
    void takeFilm(handed.path)
  }, [handed, begun])
  const openFilmFile = async () => {
    if (choosing.current) return
    choosing.current = true
    try {
      const path = await open({ title: words.openFilm, filters: [{ name: words.films, extensions: FILM_FILES }] })
      if (typeof path === 'string') await takeFilm(path)
    } finally {
      choosing.current = false
    }
  }

  const undo = () => {
    const undone = store?.undo()
    if (!undone) return
    const what = words.labels[undone.label] ?? undone.label
    say(undone.by.source === 'agent' ? words.undoneOf(undone.by.name ?? 'AI', what) : words.undone(what))
  }
  const isLineOf = (segment: Segment | null) => film?.action?.lines !== undefined && segment?.row === 'sound'
  const drop = (segment: Segment) => {
    // They are seen all along: there is nothing to take out.
    if (isAlong(film!, segment)) return
    act(() => bench.perform(isLineOf(segment) ? withoutLine(film!, segment) : [{ do: 'remove', id: segment.id }, ...around(film!, segment, null)], 'remove'))
    setChosen(null)
  }
  const dropAll = () => {
    act(() => bench.perform(without(film!, picked), 'remove'))
    setChosen(null)
  }
  const canSplit = (segment: Segment) => !isLineOf(segment) && bench.time > segment.start + SHORTEST && bench.time < endOf(segment) - SHORTEST
  const split = (segment: Segment) => { if (canSplit(segment)) act(() => bench.perform([{ do: 'split', id: segment.id, at: bench.time }], 'split')) }
  /** What of the timeline can be there twice: not a line of dialogue, nor that one is seen all along. */
  const taken = () => line?.segments.filter(each => picked.has(each.id) && !isLineOf(each) && !isAlong(film!, each)) ?? []
  const take = () => {
    const segments = taken()
    if (segments.length === 0 || !film) return false
    setCopies({ film: film.id, segments })
    return true
  }
  const cutOut = () => {
    const segments = taken()
    if (!take()) return false
    act(() => bench.perform(without(film!, new Set(segments.map(({ id }) => id))), 'cut-out'))
    setChosen(null)
    return true
  }
  const putCopies = (segments: readonly Segment[], at: number, label: string, lost = 0) => act(() => {
    const { steps, ids, left } = copied(whole!, segments, at, { who })
    if (ids.length === 0) return say(words.pasteNone)
    bench.perform(steps, label, { said: true })
    setPicks(ids)
    if (left + lost > 0) say(words.pasteLeft(left + lost))
  })
  const paste = (at = bench.time) => {
    if (!copies || !film) return false
    // Another film has other pictures, sounds and figures.
    const segments = copies.film === film.id ? copies.segments : alone(copies.segments).filter(({ row }) => !film.action || row === 'her' || row === 'mouth').map(({ cut, ...segment }) => (film.action || !cut ? segment : { ...segment, cut }))
    if (segments.length === 0) return say(words.pasteLeft(copies.segments.length)), true
    return putCopies(segments, at, 'paste', copies.segments.length - segments.length), true
  }
  const duplicate = () => {
    const segments = taken()
    return segments.length > 0 && (putCopies(segments, spanOf(segments).to, 'duplicate'), true)
  }
  /** Has all that begins from `time` on chosen, to be moved together. */
  const pickAfter = (time: number) => setPicks(line!.segments.filter(each => each.start >= time - 0.0005 && !isLineOf(each) && !isAlong(film!, each)).map(({ id }) => id))
  const timed = (step: Step, label: string) => act(() => {
    bench.perform([step], label)
    if (step.do === 'excise') {
      setStretch(null)
      bench.seek(step.from)
    }
  })
  const play = () => { if (state.playing) bench.pause(); else bench.play().catch(fail) }

  const command = (what: Command, press: KeyboardEvent): boolean => {
    if (document.querySelector('dialog[open]')) return false
    if (what === 'keys') return setKeys(true), true
    if (what === 'settings') return onSettings(), true
    if (what === 'left') return panels.toggleLeft(), true
    // With nothing at the right there is nothing to fold there.
    const right = film !== null || beginning
    if (what === 'right') return right && panels.toggleRight(), true
    if (what === 'both') return right ? panels.toggleBoth() : panels.toggleLeft(), true
    if (!film) return false
    if (planning && ['remark', 'all', 'cut', 'copy', 'paste', 'duplicate'].includes(what)) return false
    switch (what) {
      case 'play': return play(), true
      case 'undo': return undo(), true
      case 'redo': return store?.redo(), true
      // It is kept as it goes: this only does it now.
      case 'save':
        // What is being typed is taken first.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        return void bench.write().catch(fail), true
      case 'export': askExport(); return true
      case 'remark': return working ? (mark(!marking), true) : false
      case 'leave': return marking ? (mark(false), true) : picked.size > 0 ? (setChosen(null), true) : span ? (setStretch(null), true) : false
      case 'remove': return many ? (dropAll(), true) : segment ? (drop(segment), true) : false
      // What is written somewhere, and marked, is what is meant.
      case 'copy': return !getSelection()?.toString() && take()
      case 'cut': return !getSelection()?.toString() && cutOut()
      case 'paste': return paste()
      case 'duplicate': return duplicate()
      case 'all': return setPicks(film.segments.filter(each => !isLineOf(each) && (each.row !== 'show' || each.who === who)).map(({ id }) => id)), true
      case 'split':
        return segment && canSplit(segment) ? (split(segment), true) : false
      case 'nudge': {
        const by = nudgeOf(press)
        if (!by || by[0] === 0) return false
        // A frame at a time, ten with Shift: what is chosen, or else the time.
        const step = by[0] / film.frame.fps
        if (picked.size === 0 || isLineOf(segment)) return bench.seek(Math.round((bench.time + step) * film.frame.fps) / film.frame.fps), true
        const key = `nudge ${[...picked].join()}`
        const from = bench.from(key)
        // What is in their way stays the same while the key is held.
        if (nudged.current?.from !== from || nudged.current.key !== key) nudged.current = { from, key, bars: barred(from, picked) }
        const held = nudged.current
        // As far as they went since then, and a step more.
        const one = line!.segments.find(({ id }) => picked.has(id))!
        const gone = one.start - (from.segments.find(({ id }) => id === one.id) ?? one).start
        return act(() => bench.perform(shifted(from, picked, shiftOf(from, picked, held.bars, gone + step)), 'move', { key })), true
      }
      default: return false
    }
  }
  useMenuOf([film, shown, state.her === null, state.playing, state.exporting !== null, state.going === null, state.hearing, taking])
  /** Has `segments` done by another of them. */
  const toOther = (segments: readonly Segment[]): Items => (segments.length === 0 || !whole ? [] : everyone(whole).filter(each => each !== who).map(to => ({
    name: words.moveTo(callOf(whole, to)),
    run: () => act(() => {
      const ids = segments.map(({ id }) => id)
      let now = whole
      // None is named as one that was taken out on the way.
      const used = idsOf(whole)
      // What they do there already gives way to each in turn, as it does to one that is dragged there.
      const steps = segments.flatMap((segment) => {
        const come = { ...segment, who: to }
        const own: Step[] = [{ do: 'change', id: segment.id, set: { who: to } }, ...around(filmOf(now, to), come, come, used)]
        now = done(now, own, 'hand')
        for (const { id } of now.segments) used.add(id)
        return own
      })
      bench.perform(steps, 'move')
      bench.workOn(to)
      setPicks(ids)
    }),
  })))
  const showAll = (visit: Segment) => {
    const { id, who, stand, keys, opacity, dim } = visit
    // One that changes as it goes on is there all along by itself, and does so when it did.
    const own = keys || opacity !== undefined || dim !== undefined
    const all = { ...visit, start: 0, duration: film!.seconds, ...intoAfter(visit, -visit.start, film!) }
    if (own) act(() => bench.perform([...showsOf(film!, who).filter(each => each.id !== id).map(({ id }): Step => ({ do: 'remove', id })), { do: 'change', id, set: { ...madeLonger(visit, all), enter: undefined, leave: undefined, fadeIn: undefined, fadeOut: undefined } }], 'change', { said: true }))
    // They stay where they stand this time.
    else act(() => bench.perform([...showsOf(film!, who).map(({ id }): Step => ({ do: 'remove', id })), ...(stand ? [who === undefined ? { do: 'film' as const, set: { stand } } : { do: 'cast' as const, who, set: { stand } }] : [])], 'change', { said: true }))
    setChosen(null)
  }
  const copying = (): Items => (taken().length === 0 ? [] : [
    { name: words.cutOut, command: 'cut', run: cutOut },
    { name: words.copySome, command: 'copy', run: take },
    { name: words.duplicate, command: 'duplicate', run: duplicate },
  ])
  const spanned = (from: number, to: number) => {
    setChosen(null)
    setStretch({ from: Math.max(0, Math.min(from, film!.seconds - 0.1)), to: Math.min(film!.seconds, to) })
    panels.openRight()
  }
  /** What a right click on the timeline offers. */
  const lineMenu = (on: { segment: Segment } | { row: string | null, time: number }): Items => {
    if (!film) return []
    if (planning) return 'segment' in on ? [{ name: words.toBegin, run: () => bench.seek(on.segment.start) }] : [{ name: words.playHere, run: () => { bench.seek(on.time); bench.play().catch(fail) } }]
    if ('segment' in on) {
      const { segment } = on
      if (many && picked.has(segment.id)) {
        const own = film.segments.filter(({ id, source, row }) => picked.has(id) && source === 'auto' && !film.action && ['camera', 'her', 'mouth', 'caption'].includes(row))
        const lock = own.some(({ locked }) => !locked)
        const theirs = film.segments.filter(({ id, row }) => picked.has(id) && (row === 'her' || row === 'mouth'))
        return [
          ...copying(),
          LINE,
          ...toOther(theirs),
          own.length > 0 && { name: lock ? words.lock : words.unlock, run: () => act(() => bench.perform(own.map(({ id }) => ({ do: 'change' as const, id, set: { locked: lock } })), 'lock')) },
          { name: words.remove, command: 'remove', run: dropAll },
        ]
      }
      const locked = segment.source !== 'auto' || segment.locked
      const along = isAlong(film, segment)
      return [
        { name: words.toBegin, run: () => bench.seek(segment.start) },
        !film.action && { name: words.pickTime, run: () => spanned(segment.start, endOf(segment)) },
        LINE,
        ...copying(),
        LINE,
        !isLineOf(segment) && { name: words.split, command: 'split', disabled: !state.playing && !canSplit(segment), run: () => split(segment) },
        segment.source === 'auto' && !film.action && ['camera', 'her', 'mouth', 'caption'].includes(segment.row) && { name: locked ? words.unlock : words.lock, run: () => act(() => bench.perform([{ do: 'change', id: segment.id, set: { locked: !locked } }], 'lock')) },
        ...(segment.row === 'her' || segment.row === 'mouth' ? toOther([segment]) : []),
        segment.row === 'show' && { name: words.showAll, disabled: along, run: () => showAll(segment) },
        { name: words.remove, command: 'remove', disabled: along, run: () => drop(segment) },
      ]
    }
    const { row, time } = on
    const has = (role: 'voice' | 'backing') => film.segments.some(({ kind }) => kind === role)
    const from = (then: () => void) => () => {
      bench.seek(time)
      then()
    }
    return [
      ...(row === 'camera' && state.her
        ? kindsOf(standing(film, time), state.her.run).map(kind => ({
            name: copy.setTo(words.shotHere, words.framings[kind]),
            run: from(() => act(() => {
              const steps = shotHere(film, kind, time, who, shot => bench.cutsOthers(film, shot))
              if (steps.length > 0) bench.perform(steps, 'shot')
              setChosen(shotAt(bench.film!, time)?.id ?? null)
            })),
          }))
        : []),
      (row === 'her' || PARTS.includes(row as never)) && film.figure !== null && !(film.action?.lines && !hasVoice) && { name: words.addPerformance, disabled: state.reading !== null, run: from(() => void perform()) },
      ...(row?.startsWith('show ') ? [{ name: words.showHere, disabled: visitAt(film, whoOf(row.slice(5)), time) === null, run: from(() => act(() => {
        const who = whoOf(row.slice(5))
        const visit = visitAt(film, who, time)
        bench.workOn(who)
        if (visit) setChosen(bench.perform([{ do: 'add', segment: { row: 'show', kind: 'on', ...visit } }], 'add').at(-1) ?? null)
      })) }] : []),
      row === 'caption' && { name: words.addCaption, run: from(addCaption) },
      (row === 'caption' || row === 'front' || row === 'backdrop') && { name: words.addText, run: from(() => addText(row === 'backdrop' ? row : 'front')) },
      row === 'backdrop' && { name: words.addPicture, run: from(() => void put('picture')) },
      (row === 'backdrop' || row === 'front') && { name: words.addPictureFront, run: from(() => void put('picture', 'front')) },
      row === 'voice' && !film.action && { name: copy.setTo(words.voice, has('voice') ? words.swap : words.put), run: () => void put('voice') },
      row === 'voice' && film.action && { name: words.putFiles, disabled: state.going !== null, run: () => void putVoices(false) },
      row === 'backing' && { name: copy.setTo(words.backing, has('backing') ? words.swap : words.put), run: () => void put('backing') },
      row === 'effect' && { name: copy.setTo(words.effect, words.put), run: from(() => void put('effect')) },
      row === 'mouth' && hasVoice && { name: words.fitMouth, disabled: state.hearing, run: () => void (film.action ? fitText() : fit()) },
      LINE,
      copies !== null && row !== null && { name: words.paste, command: 'paste', run: () => { paste(time) } },
      { name: words.pickAfter, run: () => pickAfter(time) },
      !film.action && { name: words.pickTime, run: () => { const pulse = pulseOf(film); spanned(time, time + (pulse ? pulse.each * pulse.bar : 2)) } },
      LINE,
      { name: words.playHere, run: from(() => { bench.play().catch(fail) }) },
    ]
  }
  const stageMenu = (): Items => film && store
    ? [
        { name: state.playing ? words.pause : words.play, command: 'play', run: play },
        { name: words.toStart, run: () => bench.seek(0) },
        !planning && { name: copy.remarks, command: 'remark', run: () => mark(!marking) },
        LINE,
        { name: copy.undo, command: 'undo', disabled: !store.undoable, run: undo },
        { name: copy.redo, command: 'redo', disabled: !store.redoable, run: () => store.redo() },
        LINE,
        { name: `${copy.exportShort}…`, command: 'export', disabled: !canExport, run: askExport },
      ]
    : []

  useEffect(() => setMarked(null), [film?.id])

  /** The keys are this workspace's: nothing lies over it. */
  const keyed = shown && !keys && !covered && !asking
  useShortcuts(command, keyed)

  const onDropped = useRef<(dropped: Dropped) => void>(() => {})
  onDropped.current = dropped => {
    // Over the timeline the playhead goes along under it.
    const rows = landingNow()
    let at: number | null = null
    const takes = shown && !covered && film && !film.action && !planning && dropped.kind !== 'away' && [...SOUND_FILES, ...PICTURE_FILES].includes(dropped.paths[0]?.split('.').pop()?.toLowerCase() ?? '')
    if (takes) at = rows?.over(dropped.x, dropped.y) ?? null
    if (at === null) rows?.end(true)
    setOnRows(at !== null)
    if (!shown || covered) return
    if (dropped.kind !== 'away' && FILM_FILES.some(ending => dropped.paths[0]?.toLowerCase().endsWith(`.${ending}`))) {
      setDropping(dropped.kind === 'over' ? words.dropFilm : null)
      if (dropped.kind === 'drop') void takeFilm(dropped.paths[0])
      return
    }
    if (film?.action?.lines) {
      const some = dropped.kind !== 'away' && dropped.paths.some(path => { const ending = /\.([^./\\]+)$/.exec(path)?.[1].toLowerCase(); return ending === undefined || SOUND_FILES.includes(ending) })
      setDropping(dropped.kind === 'over' && some ? words.dropLines : null)
      if (dropped.kind === 'drop' && some && !state.going) void takeVoices(dropped.paths)
      return
    }
    const path = dropped.kind === 'away' ? undefined : dropped.paths[0]
    const ending = path?.split('.').pop()?.toLowerCase() ?? ''
    if (characters && CHARACTER_FILES.includes(ending)) {
      setDropping(dropped.kind === 'over' ? words.dropCharacter : null)
      if (dropped.kind === 'drop') void openCharacter(path!)
      return
    }
    if (!film?.action && ending === SCENE_FILE) {
      setDropping(dropped.kind === 'over' ? words.dropScene : null)
      if (dropped.kind === 'drop') bench.keptScenes.take(path!).then(({ scene }) => say(words.keptTaken(scene.name), true)).catch(fail)
      return
    }
    // An action takes no sounds and no pictures.
    const on = at !== null && dropped.kind !== 'away' ? rows!.row(dropped.x, dropped.y) : null
    const role = film?.action ? null : SOUND_FILES.includes(ending) ? (on === 'effect' || on === 'backing' ? on : 'voice') : PICTURE_FILES.includes(ending) ? 'picture' : null
    const row = role === 'picture' && on === 'front' ? on : undefined
    const says = { voice: words.dropSound, effect: words.dropEffect, backing: words.dropBacking, picture: row ? words.dropFront : words.dropPicture }
    setDropping(dropped.kind === 'over' && role ? (film ? says[role] : words.dropFirst) : null)
    if (dropped.kind !== 'drop' || !role || !path || !film) return
    // A voice and a backing track begin with the film, wherever they are let go.
    const begins = role === 'picture' || role === 'effect'
    if (at !== null) rows!.end(!begins)
    void takeIn(path, role, row, at !== null && begins ? Math.min(at, film.seconds - 0.1) : undefined)
  }
  useEffect(() => host.onDropped(dropped => onDropped.current(dropped)), [host])

  const hasVoice = film?.segments.some(({ kind }) => kind === 'voice')
  /** Until she is in it there is nothing to look at: she is chosen there. */
  const working = wanted === null && film !== null && (film.figure !== null || film.segments.length > 0)
  /** With her there, a voice comes next. */
  const offered = working && state.her && film.segments.length === 0 && !film.words && (!film.action || film.action.lines)
  /** The actions are listed and none is open: one is begun at the right. */
  const beginning = panels.left && kind === 'action' && (!film || kindOf(film) !== 'action') && picked.size === 0
  /** With nothing open there is nothing at the right but the actions to begin from. */
  const sided = panels.right && (film !== null || beginning)
  const listed = (kind: Kind) => {
    setKind(kind)
    setWanted(null)
    if (kind !== 'action') return
    // The ready ones are at the right.
    setChosen(null)
    panels.openRight()
  }
  /** One only looked at is in no list. */
  const lookedAt = film?.action && !state.films.some(({ id }) => id === film.id) ? film.action.clip : undefined
  const ready = <ReadyActions chosen={lookedAt} disabled={taking || state.exporting !== null} onPick={action => void beginAction(action)} />
  return (
    <div className={`studio animating${panels.left ? '' : ' no-left'}${sided ? '' : ' no-right'}`} inert={!shown} onPointerDownCapture={event => { leaveField(event.target as Element); bench.hold(true) }}>
      <header className="top" data-tauri-drag-region>
        <div data-tauri-drag-region>
          <IconButton icon="left" name={copy.foldLeft} command="left" pressed={panels.left} tipAt="start" onClick={panels.toggleLeft} />
          {switcher}
          {film && <h1 data-tauri-drag-region>{film.name}</h1>}
        </div>
        <div data-tauri-drag-region>
          {agents}
          {film && store && (
            <>
              <IconButton icon="undo" name={copy.undo} command="undo" disabled={!store.undoable} onClick={undo} />
              <IconButton icon="redo" name={copy.redo} command="redo" disabled={!store.redoable} onClick={() => store.redo()} />
              {state.exporting
                ? <><span className="hint going" role="status">{words.exporting(Math.floor(state.exporting.share * 100))}</span><Button onClick={state.exporting.stop}>{words.stop}</Button></>
                : <Button main={film.segments.length > 0 || film.action !== undefined} command="export" disabled={!canExport} onClick={askExport}>{copy.exportShort}</Button>}
            </>
          )}
          <IconButton icon="settings" name={copy.settings} command="settings" onClick={onSettings} />
          <IconButton icon="right" name={copy.foldRight} command="right" pressed={sided} disabled={!film && !beginning} onClick={panels.toggleRight} />
        </div>
      </header>
      {panels.left && <MediaPanel bench={bench} state={state} film={film} kind={kind} onKind={listed} onSave={id => void saveFilm(id)} onOpenFile={() => void openFilmFile()} onAct={action => void beginAction(action)} onError={troubled} />}
      <main className={working ? 'stage' : 'stage empty'} onContextMenu={event => menuAt(event, working ? stageMenu() : [], event.currentTarget)}>
        {film && working
          ? <FilmStage key={film.id} bench={bench} state={all} film={whole!} shown={shown} taking={taking} chosen={segment} onChoose={setChosen} onError={fail} marking={marking} marked={marked} onMarked={setMarked} locked={planning} />
          : begun && (
              <div className="choose-her">
                <h2>{film || wanted ? words.pickHer : kind === 'action' ? words.startAction : kind === 'lines' ? words.startLines : words.start}</h2>
                {!film && !wanted && <p className="hint">{kind === 'action' ? words.startActionHow : kind === 'lines' ? words.startLinesHow : words.startHow}</p>}
                <Figures known={known} characters={characters} chosen={undefined} disabled={taking} onFigure={figure => void setFigure(figure)} />
                {taking && <Passing className="float preparing" role="status"><span className="spin" />{words.getting}</Passing>}
              </div>
            )}
        {bench.film?.plan && !marking && (
          <Passing className="float plan-view"><Segments name={words.planSeen} value={planning ? 'plan' : 'now'} choices={[{ value: 'plan', name: words.plan }, { value: 'now', name: words.planNow }]} onPick={which => bench.put({ plain: which === 'now' })} /></Passing>
        )}
        {film && working && marking && (
          <RemarksBar
            about={ofFilm(film.id)}
            chosen={marked}
            onChoose={({ id, at = 0 }) => {
              bench.pause()
              bench.seek(at)
              setMarked(marked === id ? null : id)
            }}
            onLeave={() => mark(false)}
            onConnect={onConnect}
          />
        )}
        {offered && <div className="stage-foot"><Passing className="float next"><Icon name="voice" /><span>{film.action ? words.nextLines : words.nextVoice}</span><Button main disabled={state.going !== null} onClick={() => void (film.action ? putVoices(false) : put('voice'))}>{film.action ? words.putFiles : words.put}</Button>{film.action && <Button disabled={state.going !== null} onClick={() => void putVoices(true)}>{words.putFolder}</Button>}</Passing></div>}
      </main>
      <Messages messages={messages} shown={shown} onGone={gone => setMessages(messages => messages.filter(message => message !== gone))}>
        {state.filing && <Passing className="float message"><span className="going" role="status">{words.filing[state.filing.what](Math.floor(state.filing.share * 100))}</span><Button quiet onClick={state.filing.stop}>{words.stop}</Button></Passing>}
      </Messages>
      {panels.right && film && planning && <PlanPanel key={film.id} bench={bench} state={all} film={bench.film!} chosen={part} onChoose={setPart} onTaken={() => say(words.planTaken, true)} onError={fail} />}
      {panels.right && film && !planning && <Inspector bench={bench} state={state} film={film} chosen={segment} many={many} span={span} onSpan={setStretch} onTime={timed} onPick={setPicks} onDrop={dropAll} beginning={beginning} keyed={keyed} ready={ready} source={last => <Source key={film.id} last={last} onJoin={figure => void join(figure)} onLeave={leave} host={host} bench={bench} state={state} film={film} known={known} characters={characters} taking={taking} onPut={role => void put(role)} onFigure={figure => void setFigure(figure)} onDraft={settings => void draft(settings)} onFit={who => void (film.action?.lines ? fitText() : fit({ who }))} onChoose={setChosen} onVoices={folder => void putVoices(folder)} onTable={takeTable} onError={troubled} />} onChoose={setChosen} onCaptions={() => void caption()} onAddCaption={addCaption} onAddText={() => addText()} onShots={() => void shoot()} onFitLine={id => void fitText([id])} onError={fail} />}
      {panels.left && <PanelEdge side="left" />}
      {sided && <PanelEdge side="right" />}
      {sided && !film && <aside className="panel film-panel" aria-label={words.panel}><div className="panel-body">{ready}</div></aside>}
      {film && (
        <Timeline
          bench={bench}
          state={state}
          film={line!}
          who={who}
          onWork={who => { bench.workOn(who) }}
          picked={picked}
          onPick={setPicks}
          onError={fail}
          locked={planning}
          span={planning ? partsNow(bench.film!).find(({ id }) => id === part) ?? null : span}
          onSpan={film.action || planning ? undefined : (from, to) => { setChosen(null); setStretch(to - from >= SHORTEST ? { from, to } : null) }}
          marking={marking}
          onMark={() => mark(!marking)}
          menuOf={lineMenu}
          empty={planning ? {} : {
            camera: state.her && (film.words || hasVoice) && <Link disabled={state.hearing} onClick={() => void shoot()}>{state.hearing ? words.fitting : words.makeShots}</Link>,
            voice: film.action ? undefined : <Link onClick={() => void put('voice')}>{words.put}</Link>,
            backing: <Link onClick={() => void put('backing')}>{words.put}</Link>,
            caption: film.words ? <Link disabled={state.hearing} onClick={() => void caption()}>{state.hearing ? words.fitting : words.makeCaptions}</Link> : <Link onClick={addCaption}>{words.addCaption}</Link>,
            backdrop: <Link onClick={() => void put('picture')}>{words.put}</Link>,
            mouth: hasVoice && <Link disabled={state.hearing} onClick={() => void (film.action ? fitText() : fit())}>{state.hearing ? words.fitting : words.fitMouth}</Link>,
          }}
        />
      )}
      {dropping !== null && <Passing className={onRows ? 'dropping on-rows' : 'dropping'}>{dropping}</Passing>}
      {asking && film && canExport && shown && (
        <ExportDialog
          bench={bench}
          state={all}
          film={whole!}
          act={tried}
          span={span}
          as={asWanted(film, asked?.id === film.id ? asked.as : {})}
          onAs={as => setAsked(asked => ({ id: film.id, as: { ...(asked?.id === film.id ? asked.as : {}), ...as } }))}
          onExport={(name, of) => void exportFilm(name, of)}
          onSave={() => void saveFilm(film.id)}
          onClose={() => setAsking(false)}
        />
      )}
      {keys && <ShortcutsSheet animating onClose={() => setKeys(false)} />}
    </div>
  )
}
