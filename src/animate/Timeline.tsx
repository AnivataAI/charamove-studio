// The timeline: what is heard, her mouth and what she does, one row each, in segments that are
// dragged, made longer and chosen. Only what is in view is on the page: a song has thousands.

import type { MouseEvent, PointerEvent as Press, ReactNode } from 'react'
import type { Bench, BenchState } from './bench'
import type { IconName } from '../Icon'
import type { Items } from '../menuItems'
import type { Film, Part, Segment } from './document'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { IconButton } from '../controls'
import { copy } from '../copy'
import { Icon } from '../Icon'
import { menuAt } from '../Menu'
import { LINE } from '../menuItems'
import { language } from '../copy'
import { ofFilm } from '../remarks'
import { RemarkDot, useRemarks } from '../RemarkStage'
import { kindName, words } from './copy'
import { endOf, intoAfter, laneOf, PARTS, SHORTEST } from './document'
import { seenAt } from './adding'
import { shotAt } from './camera'
import { shotName, ShotIcon } from './CameraPanel'
import { PART_ICONS } from './Inspector'
import { MoveIcon } from './MoveIcon'
import { pulseOf } from './pulse'
import { caught } from './room'
import { peakOf } from './sample'
import { around } from './shots'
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
}

/** One of her parts. */
const partLine = (part: Part): Line => ({ key: part, name: words.rows[part], icon: PART_ICONS[part], holds: segment => segment.part === part })

/** What of the picture is seen: an action is all of it. */
const shotsLine = (): Line => ({ key: 'camera', name: words.rows.camera, icon: 'camera', holds: ({ row }) => row === 'camera' })

/** What is read, what is heard and what stands behind her: an action has none. */
const filmLines = (): readonly Line[] => [
  { key: 'caption', name: words.rows.caption, icon: 'caption', holds: ({ row }) => row === 'caption' },
  { key: 'voice', name: words.rows.voice, icon: 'voice', holds: ({ kind }) => kind === 'voice', tall: true },
  { key: 'backing', name: words.rows.backing, icon: 'music', holds: ({ kind }) => kind === 'backing', tall: true },
  { key: 'backdrop', name: words.rows.backdrop, icon: 'picture', holds: ({ row }) => row === 'backdrop' },
]

const clock = (time: number, fine: boolean) => {
  const minutes = Math.floor(time / 60)
  const seconds = time - minutes * 60
  return `${minutes}:${fine ? seconds.toFixed(2).padStart(5, '0') : String(Math.floor(seconds + 0.001)).padStart(2, '0')}`
}

interface Drag {
  id: string
  way: 'move' | 'start' | 'end'
  from: number
  was: Segment
  now: Segment
  moved: boolean
}

export function Timeline({ bench, state, film, chosen, onChoose, onError, menuOf, empty, marking, onMark }: {
  bench: Bench
  state: BenchState
  film: Film
  chosen: string | null
  onChoose: (id: string | null) => void
  onError: (error: unknown) => void
  /** What a right click offers: on a segment, or at a time on a row (null: on the ruler). */
  menuOf: (on: { segment: Segment } | { row: string | null, time: number }) => Items
  /** What an empty row says or offers. */
  empty: Partial<Record<string, ReactNode>>
  /** Places are marked in the picture. */
  marking: boolean
  onMark: () => void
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
  const room = Math.max(100, view.width - GUTTER - 24)
  const whole = room / film.seconds
  const scale = Math.max(whole, zoom ?? 0)

  const lines = useMemo<Line[]>(() => {
    const used = PARTS.filter(part => film.segments.some(segment => segment.part === part))
    const hers: Line[] = used.length > 0 ? used.map(partLine) : [{ key: 'her', name: words.rows.her, icon: 'body', holds: ({ row }) => row === 'her' }]
    return [
      ...(film.action ? [] : [shotsLine()]),
      ...hers,
      { key: 'mouth', name: words.rows.mouth, icon: 'mouth', holds: ({ row }) => row === 'mouth' },
      ...(film.action ? filmLines().filter(({ key }) => film.action!.lines && key === 'voice') : filmLines()),
    ]
  }, [film.segments, film.action, language])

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

  // The playhead goes with the clock, not with the page.
  const [scaleNow, playing] = [useRef(scale), state.playing]
  scaleNow.current = scale
  useEffect(() => {
    let frame = 0
    const put = () => {
      const x = GUTTER + bench.time * scaleNow.current
      head.current?.style.setProperty('transform', `translateX(${x}px)`)
      if (readout.current) readout.current.textContent = clock(bench.time, true)
      const element = box.current
      if (!element || !bench.state.playing) return
      // Followed a page at a time.
      if (x > element.scrollLeft + element.clientWidth - 24 || x < element.scrollLeft + GUTTER) element.scrollLeft = x - GUTTER - 24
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

  /** Zooms, what is at `x` of the box staying where it is. */
  const zoomTo = (next: number, x: number) => {
    const element = box.current!
    const to = Math.min(WIDEST, Math.max(whole, next))
    const at = (element.scrollLeft + x - GUTTER) / scale
    setZoom(to <= whole * 1.001 ? null : to)
    requestAnimationFrame(() => {
      element.scrollLeft = at * to + GUTTER - x
      see()
    })
  }
  const latestZoom = useRef(zoomTo)
  latestZoom.current = zoomTo
  useEffect(() => {
    const element = box.current!
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      latestZoom.current(scaleNow.current * Math.exp(-event.deltaY * 0.01), Math.max(GUTTER, event.clientX - element.getBoundingClientRect().left))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  const timeAt = (clientX: number) => (clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft - GUTTER) / scale
  const openMenu = (event: MouseEvent<HTMLElement>, row: string | null) => menuAt(event, [
    ...menuOf({ row, time: Math.max(0, Math.min(film.seconds, timeAt(event.clientX))) }),
    LINE,
    { name: words.wholeLine, disabled: zoom === null, run: () => setZoom(null) },
  ], event.currentTarget)
  const seekFrom = (event: Press<HTMLElement>) => {
    if (event.button !== 0) return
    const element = event.currentTarget
    element.setPointerCapture(event.pointerId)
    bench.seek(timeAt(event.clientX))
    const move = (event: PointerEvent) => bench.seek(timeAt(event.clientX))
    const end = () => {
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
  const take = (event: Press<HTMLElement>, segment: Segment) => {
    if (event.button !== 0) return
    event.stopPropagation()
    onChoose(segment.id)
    // A line of dialogue lies after the one before it.
    if (fixed(segment)) return
    const rect = event.currentTarget.getBoundingClientRect()
    const edge = Math.min(8, rect.width / 4)
    const way = event.clientX - rect.left < edge ? 'start' : rect.right - event.clientX < edge ? 'end' : 'move'
    marks.current = [0, film.seconds, bench.time, ...(segment.row === 'mouth' || segment.kind === 'backing' ? [] : beats), ...film.segments.filter(other => other.id !== segment.id && (segment.row !== 'mouth' || other.row === 'mouth')).flatMap(other => [other.start, endOf(other), peakOf(other)])]
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ id: segment.id, way, from: event.clientX, was: segment, now: segment, moved: false })
  }
  const dragTo = (event: Press<HTMLElement>) => {
    if (!drag) return
    const by = (event.clientX - drag.from) / scale
    if (!drag.moved && Math.abs(event.clientX - drag.from) < 3) return
    const { was } = drag
    const reach = REACH / scale
    let now = was
    if (drag.way === 'move') {
      let start = was.start + by
      // Caught by when it is at its fullest, by its beginning, or by its end.
      for (const offset of [peakOf(was) - was.start, 0, was.duration]) {
        const mark = caught(start + offset, marks.current, reach)
        if (mark === null) continue
        start = mark - offset
        break
      }
      now = { ...was, start: Math.max(0, Math.min(film.seconds - SHORTEST, start)) }
    } else {
      const edge = (drag.way === 'start' ? was.start : endOf(was)) + by
      const at = caught(edge, marks.current, reach) ?? edge
      if (drag.way === 'start') {
        // A sound does not begin before its own beginning.
        const least = was.row === 'sound' ? Math.max(0, was.start - (was.into ?? 0)) : 0
        const start = Math.min(endOf(was) - SHORTEST, Math.max(least, at))
        now = { ...was, start, duration: endOf(was) - start, ...intoAfter(was, start - was.start, film) }
      } else {
        const most = was.row === 'sound' ? (film.media[was.media!]?.seconds ?? Infinity) - (was.into ?? 0) : Infinity
        now = { ...was, duration: Math.min(most, Math.max(SHORTEST, at - was.start)) }
      }
      if (now.peak !== undefined) now = { ...now, peak: Math.min(now.peak, now.duration) }
    }
    setDrag({ ...drag, now, moved: true })
  }
  const letGo = () => {
    setDrag(null)
    if (drag && !drag.moved && !state.playing && drag.was.row === 'camera' && shotAt(film, bench.time)?.id !== drag.id) {
      // What a shot is of is seen, and changed, only while it is on.
      bench.seek(Math.min(film.seconds, seenAt(drag.was)))
    }
    if (!drag?.moved) return
    const { start, duration, into, peak } = drag.now
    try {
      bench.perform([{ do: 'change', id: drag.id, set: { start, duration, ...(into === undefined ? {} : { into }), ...(peak === undefined ? {} : { peak }) } }, ...around(film, drag.was, drag.now)], 'move')
    } catch (error) {
      onError(error)
    }
  }

  const [from, to] = [(view.left - 80) / scale, (view.left + view.width) / scale]
  const every = EVERY.find(each => each * scale >= MARKS_APART) ?? EVERY.at(-1)!
  const ticks = []
  for (let at = Math.max(0, Math.floor(from / every)) * every; at <= Math.min(film.seconds, to); at += every) ticks.push(at)
  const width = GUTTER + film.seconds * scale + 24

  return (
    <section className="timeline" aria-label={words.timeline}>
      <Grip box={box} high={high} onHigh={setHigh} />
      <header>
        <div>
          <IconButton icon="toStart" name={words.toStart} tipAt="start" onClick={() => bench.seek(0)} />
          <IconButton icon={state.playing ? 'pause' : 'play'} name={state.playing ? words.pause : words.play} command="play" tipAt="start" onClick={() => { if (state.playing) bench.pause(); else bench.play().catch(onError) }} />
          {pulse && <IconButton icon="metronome" name={words.tickBeats} pressed={state.ticking} tipAt="start" onClick={() => bench.tickBeats(!state.ticking)} />}
          <span className="time"><span ref={readout}>0:00.00</span><i>/ {clock(film.seconds, film.action !== undefined && !film.action.lines)}</i></span>
        </div>
        <div>
          <span className="dotted"><IconButton icon="remark" name={copy.remarks} tip={copy.remarksTip} command="remark" pressed={marking} onClick={onMark} /><RemarkDot all={remarks} /></span>
          <IconButton icon="less" name={words.zoomOut} disabled={zoom === null} onClick={() => zoomTo(scale / 1.6, view.width / 2)} />
          <IconButton icon="add" name={words.zoomIn} disabled={scale >= WIDEST} onClick={() => zoomTo(scale * 1.6, view.width / 2)} />
        </div>
      </header>
      <div className="rows" ref={box} style={high === null ? undefined : { maxHeight: `min(${high}px, 70vh)` }} onScroll={see}>
        <div className="inside" style={{ width }}>
          <div className="ruler" onPointerDown={seekFrom} onContextMenu={event => openMenu(event, null)}>
            <span className="corner" />
            {ticks.map(at => <span key={at} style={{ left: GUTTER + at * scale }}>{every < 1 ? clock(at, true) : clock(at, false)}</span>)}
          </div>
          {beats.length > 0 && <BeatMarks beats={beats} opens={opens} scale={scale} from={from} to={to} />}
          {lines.map(line => {
            const inLine = film.segments.filter(line.holds)
            const shown = inLine.map(segment => (drag?.id === segment.id ? drag.now : segment)).filter(segment => segment.id === drag?.id || (endOf(segment) >= from && segment.start <= to))
            return (
              <div key={line.key} className={line.tall || inLine.some(segment => halfOf(segment, inLine)) ? 'line tall' : 'line'} onPointerDown={event => { if (event.target === event.currentTarget) { onChoose(null); seekFrom(event) } }} onContextMenu={event => openMenu(event, line.key)}>
                <b><Icon name={line.icon} size={14} />{line.name}</b>
                {inLine.length === 0 && empty[line.key] && <span className="empty">{empty[line.key]}</span>}
                {shown.map(segment => (
                  <button
                    key={segment.id}
                    type="button"
                    className={`segment ${segment.row}${halfOf(segment, inLine)}${segment.source === 'auto' && !segment.locked ? '' : ' own'}${fixed(segment) ? ' fixed' : ''}`}
                    style={{ left: GUTTER + segment.start * scale, width: Math.max(3, segment.duration * scale - 1) }}
                    aria-pressed={segment.id === chosen}
                    title={titleOf(film, segment)}
                    onPointerDown={event => take(event, segment)}
                    onPointerMove={dragTo}
                    onPointerUp={letGo}
                    onPointerCancel={() => setDrag(null)}
                    onLostPointerCapture={() => setDrag(null)}
                    onClick={() => onChoose(segment.id)}
                    onContextMenu={event => {
                      onChoose(segment.id)
                      menuAt(event, menuOf({ segment }), event.currentTarget)
                    }}
                  >
                    {segment.kind === 'video' && <Rounds long={film.media[segment.media!]?.seconds} segment={segment} scale={scale} from={from} to={to} />}
                    {segment.row === 'sound' && <Wave sound={bench.sounds.get(segment.media!)} segment={segment} scale={scale} from={from} to={to} />}
                    {segment.duration * scale > 18 && <em>{segment.row === 'camera' ? <ShotIcon kind={segment.kind} size={13} /> : segment.part && <MoveIcon part={segment.part} kind={segment.kind} size={13} />}{((!segment.part && segment.row !== 'camera') || segment.duration * scale > roomOf(titleOf(film, segment))) && <span>{titleOf(film, segment)}</span>}</em>}
                  </button>
                ))}
              </div>
            )
          })}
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

/** Those that go on at once on one row, one above the other: each hand, and the wind under a light. */
function halfOf(segment: Segment, others: readonly Segment[]): string {
  const lane = laneOf(segment)
  if (segment.part !== 'gesture' && segment.part !== 'light') return ''
  if (!others.some(other => laneOf(other) !== lane && other.start < endOf(segment) && segment.start < endOf(other))) return ''
  return segment.side === 'R' || segment.kind === 'wind' ? ' lower' : ' upper'
}

/** How wide (px) a segment is that has room for its picture and `title`. */
const roomOf = (title: string) => 32 + [...title].reduce((sum, letter) => sum + (letter > '\u2E80' ? 11 : 6.5), 0)

function titleOf(film: Film, segment: Segment): string {
  if (segment.name !== undefined) return segment.text ? `${segment.name} ${segment.text}` : segment.name
  if (segment.media !== undefined) return film.media[segment.media]?.name ?? ''
  if (segment.row === 'caption') return segment.text ?? ''
  if (segment.row === 'camera') return shotName(segment)
  if (segment.part === 'light' && segment.kind !== 'wind') return copy.lights[segment.kind as keyof typeof copy.lights] ?? segment.kind
  const name = kindName(segment.kind, segment.part)
  return segment.part === 'gesture' ? words.withSide(name, segment.side ?? 'both') : name
}

/** Where a video begins again within its segment. */
function Rounds({ long = 0, segment, scale, from, to }: { long?: number, segment: Segment, scale: number, from: number, to: number }) {
  // Nearer to each other they would be a grey field.
  if (!(long * scale >= 6)) return null
  const first = segment.start - (segment.into ?? 0)
  let marks = ''
  for (let round = Math.max(1, Math.ceil((from - first) / long)); first + round * long < Math.min(endOf(segment) - 0.05, to); round += 1) marks += `M${Math.round((first + round * long - segment.start) * scale) + 0.5} 0v99`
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
