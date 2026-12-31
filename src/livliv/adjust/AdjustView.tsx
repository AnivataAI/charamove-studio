// The character being adjusted, as it will be: turned by dragging, its layers chosen by clicking, and shown with one of
// its faces, a mouth and a light. None of that is kept.

import type { PointerEvent } from 'react'
import type { Changes } from './changes'
import type { Light, Seen } from './stage'
import type { Opened } from './write'
import { useEffect, useRef, useState } from 'react'
import { words } from '../../animate/copy'
import { MOUTH_SHAPES } from '../../animate/mouthShapes'
import { Button, Select } from '../../controls'
import { copy, language } from '../../copy'
import { faceName, ownFacesOf } from '../toggles'
import { said } from './copy'
import { AdjustStage, STRAIGHT } from './stage'

const LIGHTS: readonly Light[] = ['off', 'site', 'backlight', 'warm', 'cool', 'dramatic', 'sunset']
/** The mouths LivLiv's player tells apart. */
const MOUTHS = MOUTH_SHAPES.filter(mouth => mouth !== 'narrow')
const within = (value: number) => Math.max(-1, Math.min(1, value))
/** Kept once she was turned or a layer clicked: it need not be told again. */
const TOLD = 'livliv-adjust-told'
/** So far (pixels) the pointer may go for a press to be a click. */
const STILL = 4

export function AdjustView({ opened, changes, moving, onLayer, onWrong }: {
  opened: Opened
  changes: Changes
  /** It is in front, and moves. */
  moving: boolean
  onLayer: (id: string) => void
  onWrong: (error: unknown) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<AdjustStage | null>(null)
  const wrong = useRef(onWrong)
  wrong.current = onWrong
  const [seen, setSeen] = useState<Seen>(STRAIGHT)
  const [told, setTold] = useState(() => localStorage.getItem(TOLD) !== null)
  const from = useRef<{ x: number, y: number, dragged: boolean } | null>(null)

  useEffect(() => {
    const made = stage.current = new AdjustStage(canvas.current!, error => wrong.current(error))
    return () => {
      stage.current = null
      made.dispose()
    }
  }, [])
  useEffect(() => { setSeen(STRAIGHT) }, [opened])
  useEffect(() => { stage.current?.show(opened, changes) }, [opened, changes])
  useEffect(() => { if (stage.current) stage.current.seen = seen }, [seen])
  useEffect(() => {
    if (!moving) return
    let last = performance.now()
    let asked = requestAnimationFrame(function draw(now) {
      asked = requestAnimationFrame(draw)
      stage.current?.draw(Math.min(0.05, Math.max(0.001, (now - last) / 1000)), now / 1000)
      last = now
    })
    return () => cancelAnimationFrame(asked)
  }, [moving])

  const at = (event: PointerEvent<HTMLCanvasElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - left) / width, y: (event.clientY - top) / height }
  }
  const look = (more: Partial<Seen>) => setSeen(seen => ({ ...seen, ...more }))
  return (
    <>
      <canvas
        ref={canvas}
        className="adjust-canvas"
        onPointerDown={event => {
          from.current = { x: event.clientX, y: event.clientY, dragged: false }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          const start = from.current
          if (!start) return
          start.dragged ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL
          const { x, y } = at(event)
          if (start.dragged) look({ x: within((x - 0.5) * 2.4), y: within((0.45 - y) * 2.4) })
        }}
        onPointerUp={event => {
          const start = from.current
          from.current = null
          if (!told) {
            localStorage.setItem(TOLD, '1')
            setTold(true)
          }
          const { x, y } = at(event)
          const id = start && !start.dragged ? stage.current?.layerAt(x, y) : null
          if (id) onLayer(id)
        }}
        onPointerCancel={() => { from.current = null }}
      />
      <div className="stage-foot">
        <div className="float adjust-look">
          {(seen.x !== 0 || seen.y !== 0) && <Button quiet onClick={() => look({ x: 0, y: 0 })}>{said.straight}</Button>}
          <Select name={words.rows.face} value={seen.face ?? ''} onChange={id => look({ face: id || null })}>
            <option value="">{words.rows.face} {copy.faces.rest}</option>
            {ownFacesOf(opened.file.model).map(({ id, labels }) => <option key={id} value={id}>{words.rows.face} {faceName(id, labels, language)}</option>)}
          </Select>
          <Select name={words.rows.mouth} value={seen.mouth} onChange={mouth => look({ mouth: mouth as Seen['mouth'] })}>
            {MOUTHS.map(mouth => <option key={mouth} value={mouth}>{words.rows.mouth} {words.kinds[mouth]}</option>)}
          </Select>
          <Select name={said.light} value={seen.light} onChange={light => look({ light: light as Light })}>
            {LIGHTS.map(light => <option key={light} value={light}>{said.light} {copy.lights[light]}</option>)}
          </Select>
        </div>
      </div>
      {!told && <p className="hint adjust-how">{said.how}</p>}
    </>
  )
}
