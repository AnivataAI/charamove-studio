// Marking a place in a picture and saying what is to be changed there, for an AI to do (./remarks.ts): the
// boxes over the picture, the words beside the one chosen, and the bar that lists them. The figure's stage
// and the film's both have it.

import type { MouseEvent, PointerEvent } from 'react'
import type { Area, Remark } from './remarks'
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { words as spoken } from './animate/copy'
import { Button, IconButton, Link, Tip } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { addRemark, areaOf, changeRemark, dropRemarks, onRemarks, remarksOf } from './remarks'
import { Zoom } from './zoom'
import { Passing } from './motion'

export function useRemarks(about: string): readonly Remark[] {
  const all = useSyncExternalStore(onRemarks, () => remarksOf(about))
  return useMemo(() => all.filter(({ plan }) => plan === undefined), [all])
}

/** What was asked of a film's plan, which is no place in the picture. */
export function usePlanRemarks(about: string): readonly Remark[] {
  const all = useSyncExternalStore(onRemarks, () => remarksOf(about))
  return useMemo(() => all.filter(({ plan }) => plan !== undefined), [all])
}

/** Whether there is something to do, or something was done: a dot on what opens them. */
export function RemarkDot({ all }: { all: readonly Remark[] }) {
  return all.length === 0 ? null : <i className={all.some(({ done }) => done) ? 'dot good' : 'dot'} />
}

/** Dragged less than this (CSS pixels) it is a click. */
const LEAST = 6

const placed = ({ x, y, w, h }: Area) => ({ left: `${100 * x}%`, top: `${100 * y}%`, width: `${100 * w}%`, height: `${100 * h}%` })

/** What is being written keeps the keyboard while this is pressed: it is put down by what the press does, not before it. */
const keepsKeyboard = (event: MouseEvent) => event.preventDefault()

/** What a place is of besides its box: how she is held and what is there, or when in the film it is. */
export type Seen = Pick<Remark, 'held' | 'pieces' | 'at'>

/** Over the picture, its box the picture's. `seen`: whether what a remark is of is what is seen now. */
export function RemarksOverlay({ about, seen, chosen, onChoose, onBegin, onBox }: {
  about: string
  seen: (remark: Remark) => boolean
  chosen: number | null
  onChoose: (id: number | null) => void
  /** A box is begun: what is seen is to stay as it is. */
  onBegin?: () => void
  /** A box is drawn: what is seen there now. `box` is where it is on the screen. */
  onBox: (box: DOMRect) => Seen
}) {
  const over = useRef<HTMLDivElement>(null)
  const from = useRef<{ x: number, y: number, clientX: number, clientY: number } | null>(null)
  const [dragged, setDragged] = useState<Area | null>(null)
  /** Drawn, and what is to be changed there not said yet. */
  const [asked, setAsked] = useState<{ area: Area, of: Seen } | null>(null)
  const all = useRemarks(about)
  const shown = all.filter(seen)
  const one = shown.find(({ id }) => id === chosen)
  const now = useRef(chosen)
  now.current = chosen
  // Another is gone to: what is written of this one is put down.
  useEffect(() => { if (chosen !== null) setAsked(null) }, [chosen])

  const at = (event: { clientX: number, clientY: number }) => {
    const { left, top, width, height } = over.current!.getBoundingClientRect()
    return { x: (event.clientX - left) / width, y: (event.clientY - top) / height }
  }
  const end = (event: PointerEvent) => {
    const began = from.current
    from.current = null
    setDragged(null)
    if (!began || event.type === 'pointercancel') return
    if (Math.abs(event.clientX - began.clientX) < LEAST || Math.abs(event.clientY - began.clientY) < LEAST) return
    const area = areaOf(began, at(event))
    const { left, top, width, height } = over.current!.getBoundingClientRect()
    setAsked({ area, of: onBox(new DOMRect(left + area.x * width, top + area.y * height, area.w * width, area.h * height)) })
  }
  return (
    <div
      ref={over}
      className="remarks"
      onPointerDown={event => {
        if (event.button !== 0 || event.target !== event.currentTarget) return
        event.currentTarget.setPointerCapture(event.pointerId)
        from.current = { ...at(event), clientX: event.clientX, clientY: event.clientY }
        onChoose(null)
        onBegin?.()
      }}
      onPointerMove={event => { if (from.current) setDragged(areaOf(from.current, at(event))) }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {shown.map(({ id, area, words, done }) => (
        <div key={id} className={`remark${id === chosen ? ' chosen' : ''}${done ? ' done' : ''}`} style={placed(area)}>
          <button type="button" aria-label={copy.remarkNamed(id, words)} aria-pressed={id === chosen} onMouseDown={keepsKeyboard} onClick={() => onChoose(id === chosen ? null : id)}>{done ? '✓' : id}</button>
        </div>
      ))}
      {(dragged ?? asked) && <div className="remark chosen" style={placed(dragged ?? asked!.area)} />}
      {asked && !dragged && (
        <Said
          key={JSON.stringify(asked.area)}
          over={over}
          area={asked.area}
          onSay={words => {
            if (words) addRemark(about, { words, area: asked.area, ...asked.of })
            setAsked(null)
          }}
          onLeave={() => setAsked(null)}
        />
      )}
      {one && !asked && !dragged && (
        <Said
          key={`${one.id}${one.done ? ' done' : ''}`}
          over={over}
          area={one.area}
          remark={one}
          onSay={words => {
            // Done meanwhile by its old words, it is still to be done by these.
            if (words && words !== one.words) changeRemark(about, one.id, { words, done: undefined })
            // Not the other one that was gone to instead.
            if (now.current === one.id) onChoose(null)
          }}
          onLeave={() => onChoose(null)}
          onDrop={() => { dropRemarks(about, ({ id }) => id === one.id); onChoose(null) }}
          onAgain={() => { changeRemark(about, one.id, { done: undefined }); onChoose(null) }}
        />
      )}
    </div>
  )
}

/** How far (CSS pixels) it stays from the stage's top and foot, where the bars are. */
const [TOP, FOOT, SIDE] = [60, 88, 12]

/** The words of one, beside its box: put down as soon as they are left. */
function Said({ over, area, remark, onSay, onLeave, onDrop, onAgain }: {
  over: { current: HTMLDivElement | null }
  area: Area
  remark?: Remark
  onSay: (words: string) => void
  onLeave: () => void
  onDrop?: () => void
  onAgain?: () => void
}) {
  const card = useRef<HTMLDivElement>(null)
  const [words, setWords] = useState(remark?.words ?? '')
  const zoom = useContext(Zoom)
  /** Left once only: what takes it away takes the keyboard from it too. */
  const left = useRef(false)
  const leave = (then: () => void) => {
    if (left.current) return
    left.current = true
    then()
  }
  // Taken away as it is written, by a figure changed or another place gone to: what is there is put down.
  const latest = useRef(() => {})
  latest.current = () => { if (words.trim() && words !== (remark?.words ?? '')) leave(() => onSay(words.trim())) }
  useEffect(() => {
    if (remark?.done) card.current?.focus()
    return () => latest.current()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Under its box, or over it, wherever there is room for it in what is seen of the stage.
  useLayoutEffect(() => {
    const place = () => {
      const [element, picture] = [card.current!, over.current!]
      const [stage, whole] = [picture.closest('.stage')!.getBoundingClientRect(), picture.getBoundingClientRect()]
      const { offsetWidth: wide, offsetHeight: high } = element
      const [top, bottom] = [whole.top + area.y * whole.height, whole.top + (area.y + area.h) * whole.height]
      const foot = stage.bottom - (stage.height > 420 ? FOOT : SIDE)
      const y = bottom + 8 + high <= foot ? bottom + 8 : top - 8 - high >= stage.top + TOP ? top - 8 - high : foot - high
      const x = Math.max(stage.left + SIDE, Math.min(stage.right - SIDE - wide, whole.left + area.x * whole.width))
      element.style.left = `${x - whole.left}px`
      element.style.top = `${Math.max(stage.top + TOP, y) - whole.top}px`
    }
    place()
    const resized = new ResizeObserver(place)
    resized.observe(over.current!)
    resized.observe(card.current!)
    // A panel slid in or out (motion.tsx), and the picture with it.
    const stage = over.current!.closest('.stage')
    stage?.addEventListener('shifted', place)
    return () => {
      resized.disconnect()
      stage?.removeEventListener('shifted', place)
    }
  }, [area, over, zoom])

  return (
    <Passing
      ref={card}
      className="float remark-said"
      tabIndex={-1}
      // A press on its buttons is not leaving the words.
      onMouseDown={event => { if ((event.target as Element).closest('button')) event.preventDefault() }}
      onBlur={event => {
        // Not when another window is gone to.
        if (remark?.done || !document.hasFocus() || card.current?.contains(event.relatedTarget)) return
        leave(() => onSay(words.trim()))
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key === 'Escape') {
          event.stopPropagation()
          leave(onLeave)
        } else if (event.key === 'Backspace' || event.key === 'Delete') {
          // Not the piece or the segment that is chosen.
          event.stopPropagation()
        } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          // Not also of the tool that is out.
          event.stopPropagation()
          leave(() => onSay(words.trim()))
        }
      }}
    >
      {remark?.done
        ? (
            <>
              <p>{remark.words}</p>
              <p className="hint">{copy.remarkDone(remark.by ?? 'AI')}{remark.said && <><br />{remark.said}</>}</p>
              <div>
                <Link onClick={() => leave(onAgain!)}>{copy.remarkAgain}</Link>
                <Link onClick={() => leave(onDrop!)}>{spoken.remove}</Link>
              </div>
            </>
          )
        : (
            <div>
              <input className="input" autoFocus maxLength={500} aria-label={copy.remarkWords} placeholder={copy.remarkWords} value={words} onChange={event => setWords(event.target.value)} />
              <Button main disabled={!words.trim()} onClick={() => leave(() => onSay(words.trim()))}>{remark ? copy.save : copy.remarkAdd}</Button>
              {onDrop && <Link onClick={() => leave(onDrop)}>{spoken.remove}</Link>}
            </div>
          )}
    </Passing>
  )
}

/** Over the stage while places are marked: how it goes, and each of them, to be gone to. */
export function RemarksBar({ about, chosen, onChoose, onLeave, onConnect }: {
  about: string
  chosen: number | null
  onChoose: (remark: Remark) => void
  onLeave: () => void
  /** Connects an AI, while none is. */
  onConnect: (() => void) | null
}) {
  const all = useRemarks(about)
  const open = all.some(({ done }) => !done)
  const row = useRef<HTMLDivElement>(null)
  const { length } = all
  useEffect(() => { row.current?.scrollTo({ left: row.current.scrollWidth }) }, [length])
  return (
    <Passing className="float remarks-bar" role="toolbar" aria-label={copy.remarks} onPointerDown={event => event.stopPropagation()}>
      <span className="hint">{open ? copy.remarksAsk : copy.remarksHow}</span>
      {onConnect && <Link onClick={onConnect}>{spoken.agents}</Link>}
      {length > 0 && (
        <div className="numbers" ref={row}>
          {all.map(remark => (
            <button key={remark.id} type="button" className={remark.done ? 'done' : undefined} aria-label={copy.remarkNamed(remark.id, remark.words)} aria-pressed={remark.id === chosen} title={remark.words} onMouseDown={keepsKeyboard} onClick={() => onChoose(remark)}>{remark.done ? '✓' : remark.id}</button>
          ))}
        </div>
      )}
      {all.some(({ done }) => done) && <Link onClick={() => dropRemarks(about, ({ done }) => done === true)}>{copy.remarksClear}</Link>}
      <IconButton icon="close" name={copy.remarksLeave} command="leave" onClick={onLeave} />
    </Passing>
  )
}

/** What opens them at the figure's stage: a word under its icon, as the bar beside it has them. */
export function RemarksOpener({ about, open, onOpen }: { about: string, open: boolean, onOpen: () => void }) {
  const all = useRemarks(about)
  return (
    <button type="button" className="look" aria-pressed={open} onClick={onOpen}>
      <Icon name="remark" />
      <em>{copy.remarks}</em>
      <RemarkDot all={all} />
      <Tip text={copy.remarksTip} command="remark" at="above" />
    </button>
  )
}
