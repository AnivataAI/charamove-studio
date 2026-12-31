// The timeline: what is heard, her mouth and what she does, one row each, in segments that are
// dragged, made longer and chosen. Only what is in view is on the page: a song has thousands.

import type { MouseEvent, PointerEvent as Press, ReactNode } from 'react'
import type { Bench, BenchState, Her } from './bench'
import type { IconName } from '../Icon'
import type { Items } from '../menuItems'
import type { Film, Part, Segment } from './document'
import type { Who } from './cast'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { IconButton } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { menuAt } from '../Menu'
import { mac } from '../system'
import { LINE } from '../menuItems'
import { language } from '../copy'
import { ofFilm } from '../remarks'
import { RemarkDot, useRemarks } from '../RemarkStage'
import { callOf, everyone, idOf, isAlong, wholeFilm } from './cast'
import { kindName, whyNotSaid, words } from './copy'
import { whyNot } from './figureRun'
import { endOf, intoAfter, isLaid, madeLonger, PARTS, roundOf, SHORTEST } from './document'
import { stacksOf } from './stacks'
import { seenAt, toSee } from './adding'
import { Along, Following, wheelAlong } from './along'
import { lands } from './carry'
import { passageOf } from './entrances'
import { shotAt } from './camera'
import { shotName, ShotIcon } from './CameraPanel'
import { PART_ICONS } from './Inspector'
import { MoveIcon } from './MoveIcon'
import { pulseOf } from './pulse'
import { laidOnto, lanesOf, ontoAt, type Onto } from './layers'
import { momentsOf, movedMoment } from '../scenes/keyed'
import { barred, caught, reachOf, shiftOf } from './room'
import { peakOf } from './sample'
import { around, shifted } from './shots'
import { loudness } from './waveform'

/** Beside the rows: their names. */
const GUTTER = 92
/** The widest a second is drawn, and how near (px) a time catches on another. */
const WIDEST = 600
const REACH = 6
/** Seconds between two marks of the ruler: the first of these that leaves them this far apart. */
const EVERY = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]
const MARKS_APART = 72
/** Beats are drawn, and caught on, where they are so far (px) apart; else only where bars begin, if those are. */
const BEATS_APART = 14
/** How high its rows are, kept for next time; and the least they are. */
const HEIGHT = 'studio-timeline'
const LOWEST = 96
/** As high as all its rows, however many there come to be. */
const ALL = 9999

function keptHeight(): number | null {
  try {
    const kept = Number(localStorage.getItem(HEIGHT))
    return kept >= LOWEST ? Math.min(ALL, kept) : null
  } catch {
    return null
  }
}

interface Line {
  key: string
  name: string
  icon: IconName
  holds: (segment: Segment) => boolean
  tall?: boolean
  /** Whose it is, when it says when they are seen. */
  of?: { who: Who }
  /** Of what is drawn in layers: which row that is, and which of its rows here, 0 the lowest. */
  laid?: { row: Onto['row'], lane: number }
}

/** When each of them is seen. */
const castLines = (film: Film): Line[] => everyone(film).map(who => ({ key: `show ${idOf(who)}`, name: callOf(film, who), icon: 'body', holds: segment => segment.row === 'show' && segment.who === who, of: { who } }))

/** One of her parts. */
const partLine = (part: Part): Line => ({ key: part, name: words.rows[part], icon: PART_ICONS[part], holds: segment => segment.part === part })

/** Each toggle that is put on or taken off has a line of its own. */
const toggleLines = (film: Film, member: Her | null): Line[] => {
  const kinds = [...new Set(film.segments.filter(segment => segment.part === 'toggle').map(({ kind }) => kind))]
  return kinds.map(kind => ({ key: `toggle ${kind}`, name: kindName(kind, 'toggle', member), icon: 'kind', holds: segment => segment.part === 'toggle' && segment.kind === kind }))
}

/** What of the picture is seen: an action is all of it. */
const shotsLine = (): Line => ({ key: 'camera', name: words.rows.camera, icon: 'camera', holds: ({ row }) => row === 'camera' })

/** What is read, what is heard and what stands behind her: an action has none. */
const filmLines = (film: Film): readonly Line[] => [
  { key: 'caption', name: words.rows.caption, icon: 'caption', holds: ({ row }) => row === 'caption' },
  { key: 'voice', name: words.rows.voice, icon: 'voice', holds: ({ kind }) => kind === 'voice', tall: true },
  { key: 'backing', name: words.rows.backing, icon: 'music', holds: ({ kind }) => kind === 'backing', tall: true },
  ...(film.segments.some(({ kind }) => kind === 'effect') ? [{ key: 'effect', name: words.rows.effect, icon: 'effect' as const, holds: ({ kind }: Segment) => kind === 'effect', tall: true }] : []),
]

/** What is drawn before everyone, and behind them: what lies over another is on a row above it. */
const laidLines = (film: Film): Line[] => (['front', 'backdrop'] as const).flatMap(row => {
  const lanes = lanesOf(film, row)
  if (lanes.length === 0) return row === 'front' ? [] : [{ key: row, name: words.rows[row], icon: 'picture', holds: () => false, laid: { row, lane: 0 } }]
  return lanes.map((on, lane): Line => {
    const ids = new Set(on.map(({ id }) => id))
    return { key: lane === lanes.length - 1 ? row : `${row} ${lane}`, name: words.rows[row], icon: 'picture', holds: ({ id }) => ids.has(id), laid: { row, lane } }
  }).reverse()
})

export const clock = (time: number, fine: boolean) => {
  const minutes = Math.floor(time / 60)
  const seconds = time - minutes * 60
  return `${minutes}:${fine ? seconds.toFixed(2).padStart(5, '0') : String(Math.floor(seconds + 0.001)).padStart(2, '0')}`
}

interface Drag {
  id: string
  /** Those that are moved, it among them. */
  ids: ReadonlySet<string>
  way: 'move' | 'start' | 'end'
  /** The time it was pressed at. */
  from: number
  fromY: number
  was: Segment
  now: Segment
  moved: boolean
  /** Of what is drawn in layers: where it is taken, and how far (px) that is from its row. */
  onto?: Onto & { by: number }
  /** Where they cannot go. */
  bars: readonly [number, number][]
}

/** What is drawn round what is to be chosen, from one corner to the other, in pixels within the rows. */
interface Net {
  from: { x: number, y: number }
  to: { x: number, y: number }
  /** What was chosen before, where it is added to. */
  had: readonly string[]
}

const adds = ({ shiftKey, metaKey, ctrlKey }: { shiftKey: boolean, metaKey: boolean, ctrlKey: boolean }) => shiftKey || (mac ? metaKey : ctrlKey)

export function Timeline({ bench, state, film, who, onWork, picked, onPick, onError, menuOf, empty, marking, onMark, locked, span, onSpan }: {
  bench: Bench
  state: BenchState
  /** As it is of whom the user works on (`who`): the others are in it by when they are seen. */
  film: Film
  who: Who
  onWork: (who: Who) => void
  /** The segments that are chosen. */
  picked: ReadonlySet<string>
  onPick: (ids: readonly string[]) => void
  onError: (error: unknown) => void
  /** What a right click offers: on a segment, or at a time on a row (null: on the ruler). */
  menuOf: (on: { segment: Segment } | { row: string | null, time: number }) => Items
  /** What an empty row says or offers. */
  empty: Partial<Record<string, ReactNode>>
  /** Places are marked in the picture. */
  marking: boolean
  onMark: () => void
  /** It is only looked at: a press goes to what is pressed. */
  locked: boolean
  /** The time that is spoken of, or chosen. */
  span: { from: number, to: number } | null
  /** Chooses a time; left out where none can be. */
  onSpan?: (from: number, to: number) => void
}) {
  const remarks = useRemarks(ofFilm(film.id))
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const [view, setView] = useState({ left: 0, width: 800 })
  /** Pixels a second; null: the whole film in view. */
  const [zoom, setZoom] = useState<number | null>(null)
  const [high, setHigh] = useState(keptHeight)
  const [drag, setDrag] = useState<Drag | null>(null)
  const inside = useRef<HTMLDivElement>(null)
  const [net, setNet] = useState<Net | null>(null)
  /** Room past the end of the film so the last ruler tick label (e.g. `0:10` or fine `0:10.00`) is never clipped on the right. */
  const TAIL = 48
  const room = Math.max(100, view.width - GUTTER - TAIL)
  const whole = room / film.seconds
  const scale = Math.max(whole, zoom ?? 0)

  const memberNow = bench.member(who)
  const lines = useMemo<Line[]>(() => {
    const used = PARTS.filter(part => part !== 'toggle' && film.segments.some(segment => segment.part === part))
    const toggles = toggleLines(film, memberNow)
    const hers: Line[] = used.length > 0 || toggles.length > 0 ? [...used.map(partLine), ...toggles] : [{ key: 'her', name: words.rows.her, icon: 'moves', holds: ({ row }) => row === 'her' }]
    return [
      ...(film.action ? [] : [shotsLine(), ...castLines(wholeFilm(film))]),
      ...hers,
      { key: 'mouth', name: words.rows.mouth, icon: 'mouth', holds: ({ row }) => row === 'mouth' },
      ...(film.action ? filmLines(film).filter(({ key }) => film.action!.lines && key === 'voice') : [...filmLines(film), ...laidLines(film)]),
    ]
  }, [film.segments, film.scenes, film.action, film.figure, film.others, memberNow, language])

  const pulse = useMemo(() => pulseOf(film), [film.segments, film.media, film.seconds])
  const opens = pulse?.bars.map(({ start }) => start) ?? []
  const beats = !pulse ? [] : pulse.each * scale >= BEATS_APART ? pulse.beats : pulse.each * pulse.bar * scale >= BEATS_APART ? opens : []

  const see = useCallback(() => {
    const element = box.current
    if (element) setView(view => (view.left === element.scrollLeft && view.width === element.clientWidth ? view : { left: element.scrollLeft, width: element.clientWidth }))
  }, [])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(see)
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [see])

  /** Dragged to an edge, what is dragged takes the rows along. */
  const along = useRef<Along>(null)
  along.current ??= new Along(() => box.current, GUTTER)
  useEffect(() => () => along.current!.stop(), [])
  const following = useRef<Following>(null)
  following.current ??= new Following(GUTTER)
  /** Zoomed already, but not yet scrolled to where it was. */
  const zooming = useRef(0)

  // The playhead goes with the clock, not with the page.
  const [scaleNow, playing] = [useRef(scale), state.playing]
  scaleNow.current = scale
  useEffect(() => following.current!.again(), [playing])
  useEffect(() => {
    let frame = 0
    const put = () => {
      const x = GUTTER + bench.time * scaleNow.current
      head.current?.style.setProperty('transform', `translateX(${x}px)`)
      if (readout.current) readout.current.textContent = clock(bench.time, true)
      const element = box.current
      if (!element || !bench.state.playing || element.dataset.pulled !== undefined || along.current!.held || zooming.current > 0) return
      const to = following.current!.at(x, element.scrollLeft, element.clientWidth, bench.sought)
      if (to === null) return
      element.scrollLeft = to
      following.current!.put(element.scrollLeft)
    }
    const go = () => {
      put()
      if (playing) frame = requestAnimationFrame(go)
    }
    go()
    const off = bench.onMove(put)
    return () => {
      cancelAnimationFrame(frame)
      off()
    }
  }, [bench, playing, scale])

  const scrolled = () => {
    following.current!.scrolled(box.current!.scrollLeft, bench.state.playing && zooming.current === 0)
    see()
  }
  /** Zooms, what is at `x` of the box staying where it is. */
  const zoomTo = (next: number, x: number) => {
    const element = box.current!
    const to = Math.min(WIDEST, Math.max(whole, next))
    const at = (element.scrollLeft + x - GUTTER) / scale
    setZoom(to <= whole * 1.001 ? null : to)
    zooming.current += 1
    requestAnimationFrame(() => {
      zooming.current -= 1
      element.scrollLeft = at * to + GUTTER - x
      following.current!.put(element.scrollLeft)
      see()
    })
  }
  /** What a button zooms about: the playhead, or the middle where that is out of view. */
  const middle = () => {
    const { scrollLeft, clientWidth } = box.current!
    const x = GUTTER + bench.time * scale - scrollLeft
    return x >= GUTTER && x <= clientWidth ? x : (GUTTER + clientWidth) / 2
  }
  const latestZoom = useRef(zoomTo)
  latestZoom.current = zoomTo
  useEffect(() => {
    const element = box.current!
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        const by = wheelAlong(event, element.clientWidth, (event.target as Element).closest('.ruler') !== null, element.scrollHeight > element.clientHeight + 1)
        if (by === null || element.scrollWidth <= element.clientWidth) return
        event.preventDefault()
        element.scrollLeft += by
        return
      }
      event.preventDefault()
      latestZoom.current(scaleNow.current * Math.exp(-event.deltaY * 0.01), Math.max(GUTTER, event.clientX - element.getBoundingClientRect().left))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  const timeAt = (clientX: number) => (clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft - GUTTER) / scaleNow.current
  // What is carried here from the right goes where it is let go.
  const carriedFrom = useRef<number | null>(null)
  useEffect(() => lands({
    over: (x, y) => {
      const element = box.current!
      const { left, top, bottom } = element.getBoundingClientRect()
      if (x < left + GUTTER || x > left + element.clientWidth || y < top || y > bottom) {
        if (carriedFrom.current !== null) along.current!.stop()
        return null
      }
      if (carriedFrom.current === null) {
        if (bench.state.playing) bench.pause()
        carriedFrom.current = bench.time
      }
      if (!along.current!.held) along.current!.from(x)
      bench.seek(timeAt(x))
      along.current!.to(x, () => bench.seek(timeAt(x)))
      return bench.time
    },
    row: (x, y) => {
      const under = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-row]')
      return under && box.current!.contains(under) ? under.dataset.row! : null
    },
    end: back => {
      if (carriedFrom.current === null) return
      along.current!.stop()
      following.current!.again()
      if (back) bench.seek(carriedFrom.current)
      carriedFrom.current = null
    },
  }), [bench])
  const openMenu = (event: MouseEvent<HTMLElement>, row: string | null) => menuAt(event, [
    ...menuOf({ row, time: Math.max(0, Math.min(film.seconds, timeAt(event.clientX))) }),
    LINE,
    { name: words.wholeLine, disabled: zoom === null, run: () => setZoom(null) },
  ], event.currentTarget)
  /** Draws the time that is chosen, from where the ruler is pressed. */
  const spanFrom = (event: Press<HTMLElement>, choose: NonNullable<typeof onSpan>) => {
    const element = event.currentTarget
    const near = [0, film.seconds, bench.time, ...beats, ...film.segments.filter(({ row }) => row !== 'mouth').flatMap(segment => [segment.start, endOf(segment)])]
    const at = (clientX: number) => { const time = Math.max(0, Math.min(film.seconds, timeAt(clientX))); return caught(time, near, REACH / scale) ?? time }
    const from = at(event.clientX)
    along.current!.from(event.clientX)
    element.setPointerCapture(event.pointerId)
    const to = (clientX: number) => { const to = at(clientX); choose(Math.min(from, to), Math.max(from, to)) }
    const move = ({ clientX }: PointerEvent) => {
      to(clientX)
      along.current!.to(clientX, () => to(clientX))
    }
    const end = () => {
      along.current!.stop()
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
  }
  const seekFrom = (event: Press<HTMLElement>) => {
    if (event.button !== 0) return
    if (event.shiftKey && onSpan) return spanFrom(event, onSpan)
    const element = event.currentTarget
    const pressed = event.clientX
    let moved = false
    along.current!.from(pressed)
    element.setPointerCapture(event.pointerId)
    bench.seek(timeAt(event.clientX))
    const move = ({ clientX }: PointerEvent) => {
      bench.seek(timeAt(clientX))
      moved ||= Math.abs(clientX - pressed) >= 4
      if (moved) along.current!.to(clientX, () => bench.seek(timeAt(clientX)))
    }
    const end = () => {
      along.current!.stop()
      following.current!.again()
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
  }

  const fixed = (segment: Segment) => film.action?.lines !== undefined && segment.row === 'sound'
  /** What times catch on: the playhead, the film's ends, the beats, and where the others begin, end and are at their fullest. */
  const marks = useRef<number[]>([])
  /** Chooses `segment`: with a key held, beside the others or no more. */
  const pickOf = (event: Parameters<typeof adds>[0], segment: Segment) => {
    if (!adds(event) || fixed(segment)) return onPick([segment.id])
    const others = film.segments.filter(other => other.id !== segment.id && picked.has(other.id) && !fixed(other)).map(({ id }) => id)
    onPick(picked.has(segment.id) ? others : [...others, segment.id])
  }
  const take = (event: Press<HTMLElement>, segment: Segment) => {
    if (event.button !== 0) return
    event.stopPropagation()
    if (locked) return goSee(segment)
    const among = picked.has(segment.id)
    // Theirs is what is under it then; with others chosen too it is only one more of them.
    if (segment.row === 'show' && !adds(event) && !among) onWork(segment.who)
    if (adds(event) && !fixed(segment)) return pickOf(event, segment)
    // Of several the one that is pressed is chosen alone once it is let go: it may be dragged with the others.
    if (!among) onPick([segment.id])
    // A line of dialogue lies after the one before it.
    if (fixed(segment)) return goSee(segment)
    const rect = event.currentTarget.getBoundingClientRect()
    const edge = Math.min(8, rect.width / 4)
    const way = event.clientX - rect.left < edge ? 'start' : rect.right - event.clientX < edge ? 'end' : 'move'
    const ids = way === 'move' && among ? picked : new Set([segment.id])
    marks.current = [0, film.seconds, bench.time, ...(segment.row === 'mouth' || segment.kind === 'backing' ? [] : beats), ...film.segments.filter(other => !ids.has(other.id) && (segment.row !== 'mouth' || other.row === 'mouth')).flatMap(other => [other.start, endOf(other), peakOf(other)])]
    event.currentTarget.setPointerCapture(event.pointerId)
    along.current!.from(event.clientX)
    setDrag({ id: segment.id, ids, way, from: timeAt(event.clientX), fromY: event.clientY, was: segment, now: segment, moved: false, bars: way === 'move' ? barred(film, ids) : [] })
  }
  const dragTo = ({ clientX, clientY }: { clientX: number, clientY: number }) => {
    if (!drag) return
    const { was } = drag
    const [across, down] = [(timeAt(clientX) - drag.from) * scale, clientY - drag.fromY]
    const laid = drag.way === 'move' && drag.ids.size === 1 && isLaid(was.row)
    if (!drag.moved && Math.abs(across) < 3 && !(laid && Math.abs(down) >= 6)) return
    along.current!.to(clientX, () => latestDrag.current({ clientX, clientY }))
    // Taken up or down it keeps its time, unless it is taken aside too.
    const still = laid && Math.abs(down) > 8 && Math.abs(across) < 12
    const by = still ? 0 : across / scale
    const reach = REACH / scale
    let now = was
    if (drag.way === 'move' && !still) {
      let start = was.start + by
      // Caught by when it is at its fullest, by its beginning, or by its end.
      for (const offset of [peakOf(was) - was.start, 0, was.duration]) {
        const mark = caught(start + offset, marks.current, reach)
        if (mark === null) continue
        start = mark - offset
        break
      }
      now = { ...was, start: was.start + shiftOf(film, drag.ids, drag.bars, start - was.start) }
    } else if (drag.way !== 'move') {
      const edge = (drag.way === 'start' ? was.start : endOf(was)) + by
      const [first, last] = reachOf(film, was)
      const at = Math.max(first, Math.min(last, caught(edge, marks.current, reach) ?? edge))
      if (drag.way === 'start') {
        // A sound does not begin before its own beginning, nor does what was recorded.
        const least = was.row === 'sound' || was.kind === 'recorded' ? Math.max(0, was.start - (was.into ?? 0)) : 0
        const start = Math.min(endOf(was) - SHORTEST, Math.max(least, at))
        now = { ...was, start, duration: endOf(was) - start, ...intoAfter(was, start - was.start, film) }
      } else {
        const most = was.row === 'sound' ? (film.media[was.media!]?.seconds ?? Infinity) - (was.into ?? 0) : was.kind === 'recorded' ? film.recordings![was.recording!].seconds - (was.into ?? 0) : Infinity
        now = { ...was, duration: Math.min(most, Math.max(SHORTEST, at - was.start)) }
      }
      if (now.peak !== undefined) now = { ...now, peak: Math.min(now.peak, now.duration) }
    }
    setDrag({ ...drag, now, moved: true, onto: laid && Math.abs(down) > 8 ? ontoNow(clientY, now) : undefined })
  }
  const latestDrag = useRef(dragTo)
  latestDrag.current = dragTo
  /** Where what is drawn in layers would lie, let go at `clientY`. */
  const ontoNow = (clientY: number, now: Segment): Drag['onto'] => {
    const rows = [...inside.current!.querySelectorAll<HTMLElement>('.line')]
    return ontoAt(film, now, lines.flatMap(({ laid }, index) => (laid ? [{ ...laid, top: rows[index].offsetTop, high: rows[index].offsetHeight }] : [])), clientY - inside.current!.getBoundingClientRect().top)
  }
  /** What is chosen is seen, and changed, only while it is on. */
  const goSee = (segment: Segment) => {
    if (state.playing) return
    // Where one shot goes over into the next, only one of them is on.
    const at = segment.row === 'camera' ? (shotAt(film, bench.time)?.id === segment.id ? null : seenAt(segment)) : toSee(segment, bench.time)
    if (at !== null) bench.seek(Math.min(film.seconds, at))
  }
  const dropDrag = () => {
    along.current!.stop()
    setDrag(null)
  }
  // Taken off meanwhile, nothing tells that it is let go.
  const lost = drag !== null && !film.segments.some(({ id }) => id === drag.id)
  useEffect(() => { if (lost) dropDrag() }, [lost])
  const letGo = () => {
    dropDrag()
    if (drag && !drag.moved && picked.size > 1) onPick([drag.id])
    // Brought back to where it was, nothing is done.
    const stays = drag?.way === 'move' && !drag.onto && drag.now.start === drag.was.start
    if (drag && (!drag.moved || stays)) goSee(drag.was)
    if (!drag?.moved || stays) return
    const { start } = drag.now
    try {
      if (drag.onto) {
        const steps = [...(start === drag.was.start ? [] : shifted(film, drag.ids, start - drag.was.start)), ...laidOnto(film, drag.now, drag.onto)]
        if (steps.length > 0) bench.perform(steps, 'move')
      }
      else if (drag.way === 'move') bench.perform(shifted(film, drag.ids, start - drag.was.start), 'move')
      else bench.perform([{ do: 'change', id: drag.id, set: madeLonger(drag.was, drag.now) }, ...around(film, drag.was, drag.now)], 'move')
    } catch (error) {
      onError(error)
    }
  }

  /** Where `event` is within the rows, however they are scrolled. */
  const within = (event: { clientX: number, clientY: number }) => {
    const rect = inside.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  /** What lies in `net`. */
  const caughtIn = ({ from, to, had }: Net): string[] => {
    const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)].map(x => (x - GUTTER) / scale)
    const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]
    const rows = [...inside.current!.querySelectorAll<HTMLElement>('.line')]
    const found = lines.flatMap((line, index) => (rows[index].offsetTop < bottom && rows[index].offsetTop + rows[index].offsetHeight > top
      ? film.segments.filter(segment => line.holds(segment) && !fixed(segment) && segment.start < right && endOf(segment) > left).map(({ id }) => id)
      : []))
    return [...new Set([...had, ...found])]
  }
  /** Pressed where there is nothing: drawn from there it chooses what it goes round, let go it is a look at that time. */
  const draw = (event: Press<HTMLElement>) => {
    if (event.button !== 0) return
    const element = event.currentTarget
    const net: Net = { from: within(event), to: within(event), had: adds(event) ? film.segments.filter(segment => picked.has(segment.id) && !fixed(segment)).map(({ id }) => id) : [] }
    const [x, y] = [event.clientX, event.clientY]
    let drawn = false
    along.current!.from(x)
    element.setPointerCapture(event.pointerId)
    const move = (event: PointerEvent) => {
      if (locked) return
      if (!drawn && Math.hypot(event.clientX - x, event.clientY - y) < 4) return
      drawn = true
      const { clientX, clientY } = event
      const go = () => {
        net.to = within({ clientX, clientY })
        setNet({ ...net })
        onPick(caughtIn(net))
      }
      go()
      along.current!.to(clientX, go)
    }
    const end = (event: PointerEvent) => {
      along.current!.stop()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setNet(null)
      if (drawn || event.type === 'pointercancel') return
      if (net.had.length === 0) onPick([])
      bench.seek(timeAt(event.clientX))
    }
    // Not on the row: it is gone where all on it is removed meanwhile.
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  /** The rows are pulled along with the right button, or the middle one. Its menu waits: only a click asks for it. */
  const pull = useRef<{ x: number, y: number, left: number, top: number, moved: boolean, menu: { on: EventTarget, x: number, y: number } | null } | null>(null)
  const startPull = (event: Press<HTMLDivElement>) => {
    if (event.button !== 1 && event.button !== 2) return
    const { scrollLeft: left, scrollTop: top } = event.currentTarget
    pull.current = { x: event.clientX, y: event.clientY, left, top, moved: false, menu: null }
  }
  const pullTo = (event: Press<HTMLDivElement>) => {
    const held = pull.current
    if (!held) return
    if ((event.buttons & 6) === 0) {
      // Let go where nothing told of it.
      pull.current = null
      delete event.currentTarget.dataset.pulled
      return
    }
    const element = event.currentTarget
    if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 4) return
    // Not before: a menu is asked for where the pointer is held, not where it is pressed.
    if (!held.moved) element.setPointerCapture(event.pointerId)
    held.moved = true
    element.dataset.pulled = ''
    element.scrollLeft = held.left - (event.clientX - held.x)
    element.scrollTop = held.top - (event.clientY - held.y)
  }
  const endPull = (event: Press<HTMLDivElement>) => {
    const held = pull.current
    if (!held) return
    pull.current = null
    delete event.currentTarget.dataset.pulled
    if (held.moved) {
      // The menu that some systems ask for now, wherever the pointer is.
      const stop = (event: Event) => {
        event.preventDefault()
        event.stopPropagation()
      }
      window.addEventListener('contextmenu', stop, true)
      setTimeout(() => window.removeEventListener('contextmenu', stop, true), 300)
    }
    else if (held.menu && event.type === 'pointerup') held.menu.on.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: held.menu.x, clientY: held.menu.y, button: 2 }))
  }
  const holdMenu = (event: MouseEvent<HTMLDivElement>) => {
    // Some systems ask for it when the button goes down, others when it is let go.
    const held = pull.current
    if (!held) return
    event.preventDefault()
    event.stopPropagation()
    held.menu = { on: event.target, x: event.clientX, y: event.clientY }
  }

  const [from, to] = [(view.left - 80) / scale, (view.left + view.width) / scale]
  const every = EVERY.find(each => each * scale >= MARKS_APART) ?? EVERY.at(-1)!
  const ticks = []
  for (let at = Math.max(0, Math.floor(from / every)) * every; at <= Math.min(film.seconds, to); at += every) ticks.push(at)
  const width = GUTTER + film.seconds * scale + TAIL

  return (
    <section className={locked ? 'timeline locked' : 'timeline'} aria-label={words.timeline}>
      <Grip box={box} high={high} onHigh={setHigh} />
      <header>
        <div>
          <IconButton icon="toStart" name={words.toStart} tipAt="start" onClick={() => bench.seek(0)} />
          <IconButton icon={state.playing ? 'pause' : 'play'} name={state.playing ? words.pause : words.play} command="play" tipAt="start" onClick={() => { if (state.playing) bench.pause(); else bench.play().catch(onError) }} />
          {pulse && <IconButton icon="metronome" name={words.tickBeats} pressed={state.ticking} tipAt="start" onClick={() => bench.tickBeats(!state.ticking)} />}
          <span className="time"><span ref={readout}>0:00.00</span><i>/ {clock(film.seconds, film.action !== undefined && !film.action.lines)}</i></span>
        </div>
        <div>
          <span className="dotted"><IconButton icon="remark" name={copy.remarks} tip={copy.remarksTip} command="remark" pressed={marking} disabled={locked} onClick={onMark} /><RemarkDot all={remarks} /></span>
          <IconButton icon="less" name={words.zoomOut} disabled={zoom === null} onClick={() => zoomTo(scale / 1.6, middle())} />
          <IconButton icon="add" name={words.zoomIn} disabled={scale >= WIDEST} onClick={() => zoomTo(scale * 1.6, middle())} />
        </div>
      </header>
      <div className="rows" ref={box} style={high === null ? undefined : { maxHeight: `min(${high}px, 70vh)` }} onScroll={scrolled} onPointerDownCapture={startPull} onPointerMove={pullTo} onPointerUp={endPull} onPointerCancel={endPull} onMouseDown={event => { if (event.button === 1) event.preventDefault() }} onContextMenuCapture={holdMenu}>
        <div className="inside" ref={inside} style={{ width }}>
          <div className="ruler" onPointerDown={seekFrom} onContextMenu={event => openMenu(event, null)}>
            <span className="corner" />
            {ticks.map(at => <span key={at} style={{ left: GUTTER + at * scale }}>{every < 1 ? clock(at, true) : clock(at, false)}</span>)}
          </div>
          {span && <div className="span" aria-hidden style={{ left: GUTTER + span.from * scale, width: (span.to - span.from) * scale }} />}
          {beats.length > 0 && <BeatMarks beats={beats} opens={opens} scale={scale} from={from} to={to} />}
          {lines.map(line => {
            const inLine = film.segments.filter(line.holds)
            const stacks = stacksOf(inLine)
            const deep = Math.max(1, ...[...stacks.values()].map(([, of]) => of))
            const shown = inLine.map(segment => (!drag?.ids.has(segment.id) ? segment : segment.id === drag.id ? drag.now : { ...segment, start: segment.start + drag.now.start - drag.was.start })).filter(segment => segment.id === drag?.id || (endOf(segment) >= from && segment.start <= to))
            return (
              <div key={line.key} data-row={line.laid?.row ?? line.key} className={line.tall || deep === 2 ? 'line tall' : 'line'} style={deep > 2 ? { height: 4 + 16 * deep } : undefined} onPointerDown={event => { if (event.target === event.currentTarget) draw(event) }} onContextMenu={event => openMenu(event, line.laid?.row ?? line.key)}>
                {line.of
                  ? <button type="button" className="whose" aria-pressed={line.of.who === who} title={line.name} onPointerDown={event => event.stopPropagation()} onClick={() => onWork(line.of!.who)}><Icon name={line.icon} size={14} /><span>{line.name}</span></button>
                  : <b>{(!line.laid || line.key === line.laid.row) && <><Icon name={line.icon} size={14} />{line.name}</>}</b>}
                {inLine.length === 0 && empty[line.key] && <span className="empty">{empty[line.key]}</span>}
                {shown.map(segment => {
                  const member = bench.member(segment.who)
                  const why = whyNot(film, member, segment)
                  const absent = why === 'no-face' || why === 'no-toggle'
                  const label = titleOf(film, segment, member)
                  // A toggle row already names the accessory on the left; show the on/off state inside the bar so narrow segments stay readable.
                  const barLabel = segment.part === 'toggle' ? words.toggleStates[segment.amount >= 0.5 ? 'on' : 'off'] : label
                  return (
                  <button
                    key={segment.id}
                    type="button"
                    className={`segment ${segment.row}${(segment.source === 'auto' && !segment.locked) || (segment.row === 'show' && isAlong(film, segment)) ? '' : ' own'}${fixed(segment) ? ' fixed' : ''}${segment.kind === 'code' && bench.scenes.known(segment.id)?.trouble ? ' bad' : ''}${absent ? ' absent' : ''}${drag?.onto && segment.id === drag.id ? ' lifted' : ''}`}
                    style={{ left: GUTTER + segment.start * scale, width: Math.max(3, segment.duration * scale - 1), ...stackAt(stacks.get(segment.id)), ...(drag?.onto && segment.id === drag.id ? { translate: `0 ${drag.onto.by}px` } : {}) }}
                    aria-pressed={picked.has(segment.id)}
                    title={absent ? `${label} · ${whyNotSaid(why)}` : label}
                    onPointerDown={event => take(event, segment)}
                    onPointerMove={dragTo}
                    onPointerUp={letGo}
                    onPointerCancel={dropDrag}
                    onLostPointerCapture={dropDrag}
                    onClick={event => {
                      if (event.detail !== 0) return
                      if (locked) return goSee(segment)
                      if (segment.row === 'show' && !adds(event)) onWork(segment.who)
                      pickOf(event, segment)
                      if (!adds(event)) goSee(segment)
                    }}
                    onContextMenu={event => {
                      if (!locked && !picked.has(segment.id)) onPick([segment.id])
                      menuAt(event, menuOf({ segment }), event.currentTarget)
                    }}
                  >
                    {(segment.values || segment.keys) && <Keys segment={segment} scale={scale} locked={locked || !picked.has(segment.id)} near={at => caught(at, [bench.time, ...beats], REACH / scale)} onSee={at => bench.seek(at)} onMove={(from, to) => bench.perform([{ do: 'change', id: segment.id, set: movedMoment(segment, from, to) }], 'move')} />}
                    {segment.row === 'show' && [segment.fadeIn, segment.fadeOut].map((long, out) => long! > 0 && <i key={out} className={out ? 'goes' : 'comes'} aria-hidden style={{ width: Math.min(long!, segment.duration) * scale }} />)}
                    {segment.kind === 'video' && <Rounds long={film.media[segment.media!]?.seconds} segment={segment} scale={scale} from={from} to={to} />}
                    {segment.row === 'sound' && <Wave sound={bench.sounds.get(segment.media!)} segment={segment} scale={scale} from={from} to={to} />}
                    {segment.row === 'show' ? segment.duration * scale > 18 && <Shown segment={segment} wide={segment.duration * scale} /> : segment.duration * scale > 18 && <em>{segment.row === 'camera' ? <ShotIcon kind={segment.kind} size={13} /> : segment.part && <MoveIcon part={segment.part} kind={segment.kind} size={13} />}{((!segment.part && segment.row !== 'camera') || segment.duration * scale > roomOf(barLabel)) && <span>{barLabel}</span>}</em>}
                  </button>
                  )
                })}
              </div>
            )
          })}
          {net && <div className="net" aria-hidden style={{ left: Math.min(net.from.x, net.to.x), top: Math.min(net.from.y, net.to.y), width: Math.abs(net.to.x - net.from.x), height: Math.abs(net.to.y - net.from.y) }} />}
          <div className="playhead" ref={head} aria-hidden />
        </div>
      </div>
    </section>
  )
}

/** The music's beats: a small mark each on the ruler, and a line down the rows where a bar begins. */
function BeatMarks({ beats, opens, scale, from, to }: { beats: readonly number[], opens: readonly number[], scale: number, from: number, to: number }) {
  const at = (times: readonly number[], line: string) => times.filter(time => time >= from && time <= to).map(time => `M${Math.round(GUTTER + time * scale) + 0.5} ${line}`).join('')
  return (
    <svg className="beats" aria-hidden>
      <path d={at(beats, '17v5')} />
      <path className="bars" d={at(opens, '13v9999')} />
    </svg>
  )
}

/** Its upper edge, dragged for more rows or fewer to be seen. */
function Grip({ box, high, onHigh }: { box: { readonly current: HTMLDivElement | null }, high: number | null, onHigh: (high: number) => void }) {
  const from = useRef<{ y: number, high: number, moved: boolean } | null>(null)
  const most = Math.round(innerHeight * 0.7)
  const to = (high: number) => {
    const { scrollHeight, offsetHeight, clientHeight } = box.current!
    const next = high >= Math.min(most, scrollHeight + offsetHeight - clientHeight) ? ALL : Math.round(Math.max(LOWEST, high))
    onHigh(next)
    try {
      localStorage.setItem(HEIGHT, String(next))
    } catch {
      // Storage full or off: it is as usual next time.
    }
  }
  return (
    <div
      className="grip"
      role="separator"
      aria-orientation="horizontal"
      aria-label={words.height}
      aria-valuemin={LOWEST}
      aria-valuemax={most}
      aria-valuenow={Math.min(most, high ?? Math.min(300, Math.round(innerHeight * 0.4)))}
      tabIndex={0}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        from.current = { y: event.clientY, high: box.current!.offsetHeight, moved: false }
      }}
      onPointerMove={event => {
        const held = from.current
        if (!held) return
        const by = held.y - event.clientY
        held.moved ||= Math.abs(by) >= 3
        if (held.moved) to(held.high + by)
      }}
      onLostPointerCapture={() => { from.current = null }}
      onKeyDown={event => {
        const by = event.key === 'ArrowUp' ? 26 : event.key === 'ArrowDown' ? -26 : 0
        if (by === 0) return
        event.preventDefault()
        event.stopPropagation()
        to(box.current!.offsetHeight + by)
      }}
    />
  )
}

/** Where on its row one is that shares it. */
const stackAt = (stack: readonly [number, number] | undefined) => stack && { top: `calc(2px + (100% - 4px) * ${stack[0] / stack[1]})`, bottom: `calc(2px + (100% - 4px) * ${1 - (stack[0] + 1) / stack[1]})` }

/** How wide (px) a segment is that has room for its picture and `title`. */
const roomOf = (title: string) => 32 + [...title].reduce((sum, letter) => sum + (letter > '\u2E80' ? 11 : 6.5), 0)

/** What a shot is of, and of whom, where there are several. */
function shotOf(film: Film, shot: Segment): string {
  const { others } = film
  return others && shot.kind !== 'whole' ? `${shotName(shot)} · ${callOf(wholeFilm(film), shot.who)}` : shotName(shot)
}

function titleOf(film: Film, segment: Segment, member?: Her | null): string {
  if (segment.name !== undefined) return segment.text ? `${segment.name} ${segment.text}` : segment.name
  if (segment.media !== undefined) return film.media[segment.media]?.name ?? ''
  if (segment.recording !== undefined) return film.recordings?.[segment.recording]?.name ?? ''
  if (segment.kind === 'code') return film.scenes?.[segment.scene!]?.name ?? ''
  if (segment.row === 'caption' || segment.kind === 'text') return segment.text ?? ''
  if (segment.row === 'camera') return shotOf(film, segment)
  if (segment.row === 'show') {
    const [enter, leave] = [passageOf(segment, false), passageOf(segment, true)]
    return [words.rows.show, ...(enter === 'cut' ? [] : [`${words.enter} ${words.passages[enter]}`]), ...(leave === 'cut' ? [] : [`${words.leave} ${words.passages[leave === 'fade' ? 'fadeOut' : leave]}`])].join(' · ')
  }
  if (segment.kind === 'curves') return Object.keys(segment.values ?? {}).map(name => words.controls[name] ?? name).join(' · ') || words.rows.motion
  const name = kindName(segment.kind, segment.part, member)
  if (segment.part === 'toggle') return `${name} · ${words.toggleStates[segment.amount >= 0.5 ? 'on' : 'off']}`
  return segment.part === 'gesture' ? words.withSide(name, segment.side ?? 'both') : name
}

/** A time that one is seen: by which way they come, and go, at its ends. */
function Shown({ segment, wide }: { segment: Segment, wide: number }) {
  const [enter, leave] = [passageOf(segment, false), passageOf(segment, true)]
  return (
    <em className="shown">
      {enter !== 'cut' && <MoveIcon part={undefined} kind={`enter-${enter}`} size={14} />}
      {wide > 80 && <span>{words.rows.show}</span>}
      {leave !== 'cut' && wide > 44 && <MoveIcon part={undefined} kind={`leave-${leave}`} size={14} />}
    </em>
  )
}

/** The moments something is set of a scene: pressed, the film is looked at there; dragged, all that is set then goes with it. `near`: what one is caught by. */
function Keys({ segment, scale, locked, near, onSee, onMove }: { segment: Segment, scale: number, locked: boolean, near: (at: number) => number | null, onSee: (at: number) => void, onMove: (from: number, to: number) => void }) {
  const [held, setHeld] = useState<{ from: number, to: number, x: number, moved: boolean } | null>(null)
  const { into = 0, start, duration } = segment
  const zero = start - into
  const letGo = () => {
    if (!held) return
    setHeld(null)
    if (held.moved && held.to !== held.from) onMove(held.from, held.to)
    onSee(zero + held.to)
  }
  return momentsOf(segment).map(at => (
    <i
      key={at}
      className={held?.from === at ? 'key held' : 'key'}
      aria-hidden
      style={{ left: ((held?.from === at ? held.to : at) - into) * scale }}
      onPointerDown={event => {
        if (event.button !== 0 || locked) return
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld({ from: at, to: at, x: event.clientX, moved: false })
      }}
      onPointerMove={event => {
        if (!held) return
        event.stopPropagation()
        const by = event.clientX - held.x
        if (!held.moved && Math.abs(by) < 3) return
        const to = held.from + by / scale
        const mark = near(zero + to)
        setHeld({ ...held, moved: true, to: Math.round(Math.min(into + duration, Math.max(into, mark === null ? to : mark - zero)) * 1000) / 1000 })
      }}
      onPointerUp={event => { event.stopPropagation(); letGo() }}
      onLostPointerCapture={() => setHeld(null)}
    />
  ))
}

/** Where a video begins again within its segment. */
function Rounds({ long = 0, segment, scale, from, to }: { long?: number, segment: Segment, scale: number, from: number, to: number }) {
  const rate = segment.rate ?? 1
  const each = roundOf(long, segment) / rate
  // Nearer to each other they would be a grey field; one that stands still has none.
  if (!(each * scale >= 6 && each < Infinity)) return null
  const first = segment.start - (segment.into ?? 0) / rate
  let marks = ''
  for (let round = Math.max(1, Math.ceil((from - first) / each)); first + round * each < Math.min(endOf(segment) - 0.05, to); round += 1) marks += `M${Math.round((first + round * each - segment.start) * scale) + 0.5} 0v99`
  return <svg className="rounds" aria-hidden><path d={marks} /></svg>
}

/** How loud a sound is over its segment, as far as it is in view. */
function Wave({ sound, segment, scale, from, to }: { sound: AudioBuffer | undefined, segment: Segment, scale: number, from: number, to: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [start, end] = [Math.max(segment.start, from), Math.min(endOf(segment), to)]
  const width = Math.max(1, Math.round((end - start) * scale))
  useLayoutEffect(() => {
    const element = canvas.current!
    const ratio = window.devicePixelRatio
    const height = element.clientHeight
    element.width = Math.round(width * ratio)
    element.height = Math.round(height * ratio)
    const context = element.getContext('2d')!
    context.clearRect(0, 0, element.width, element.height)
    if (!sound) return
    const loud = loudness(sound)
    context.fillStyle = getComputedStyle(element).color
    const middle = element.height / 2
    for (let x = 0; x < element.width; x += 1) {
      const at = (segment.into ?? 0) + start - segment.start + x / ratio / scale
      const high = Math.max(ratio / 2, loud.between(at, at + 1 / ratio / scale) * middle * 0.92)
      context.fillRect(x, middle - high, 1, high * 2)
    }
  }, [sound, segment, scale, start, width])
  return <canvas ref={canvas} aria-hidden style={{ left: (start - segment.start) * scale, width }} />
}
