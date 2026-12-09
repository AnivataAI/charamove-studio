// The figure, live: one player stage on a canvas, drawn every frame, with the draft's preview on it
// and a click telling which package layer is under the pointer.

import type { Anime25DBasicFigure } from '@myriad-you/figure-player'
import type { Anime25DEditPreview } from '@myriad-you/figure-player/workbench'
import { Anime25DBasicDriving, Anime25DStage } from '@myriad-you/figure-player'
import { useEffect, useRef } from 'react'

interface Props {
  /** The package's manifest, its playback inside. */
  manifest: Record<string, unknown>
  /** Its atlas, as a URL the page may fetch. */
  atlasUrl: string
  preview: Anime25DEditPreview | null
  /** How far the head is turned, −1…1. */
  headYaw: number
  /** Which layers a click may pick. */
  pickable: (layerName: string) => boolean
  onPick: (layerName: string | null) => void
  /** Moves an added piece the pointer drags to (`x`, `y`), canvas pixels; absent, they are not dragged. */
  onMoveAddition?: (target: string, x: number, y: number) => void
  onError: (error: unknown) => void
}

/** How opaque a pixel of an added piece must be for a press on it to take it (of 255). */
const GRAB_ALPHA = 32

export function FigureStage({ manifest, atlasUrl, preview, headYaw, pickable, onPick, onMoveAddition, onError }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Anime25DStage<Anime25DBasicFigure> | null>(null)
  const drivingRef = useRef<Anime25DBasicDriving | null>(null)
  const latest = useRef({ preview, pickable, onPick, onMoveAddition, onError })
  latest.current = { preview, pickable, onPick, onMoveAddition, onError }
  /** The piece being dragged: where the press was on the canvas, and where the piece was then. */
  const drag = useRef<{ name: string, from: { x: number, y: number }, at: { x: number, y: number }, moved: boolean, frame: number } | null>(null)
  /** Set when a drag ends, so the click that follows does not pick a layer. */
  const dragged = useRef(false)

  /** The topmost added piece drawn at a client point (at its place on the canvas, not as she leans). */
  const additionAt = (clientX: number, clientY: number) => {
    const point = stageRef.current?.canvasPointAtClient(clientX, clientY)
    const additions = latest.current.onMoveAddition ? latest.current.preview?.added ?? [] : []
    if (!point) return null
    for (let index = additions.length - 1; index >= 0; index -= 1) {
      const { name, image, x, y } = additions[index]
      const px = Math.floor(point.x - x)
      const py = Math.floor(point.y - y)
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue
      if (image.pixels[(py * image.width + px) * 4 + 3] >= GRAB_ALPHA) return { name, point, at: { x, y } }
    }
    return null
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const driving = new Anime25DBasicDriving()
    let frame = 0
    let gone = false
    let last = performance.now()
    let made: Anime25DStage<Anime25DBasicFigure>
    try {
      made = new Anime25DStage(canvas, (manifest as { anime25dPlayback: never }).anime25dPlayback, manifest as never, driving, driving.shared)
    } catch (error) {
      latest.current.onError(error)
      return
    }
    const stage = made
    const fit = () => {
      const box = canvas.parentElement!.getBoundingClientRect()
      stage.resize(box.width, box.height, window.devicePixelRatio)
    }
    const observer = new ResizeObserver(fit)
    observer.observe(canvas.parentElement!)
    stageRef.current = stage
    drivingRef.current = driving
    fit()
    stage.loadAtlas(atlasUrl).then(() => {
      if (gone) return
      show(stage, latest.current.preview, latest.current.onError)
      const tick = (now: number) => {
        stage.tick(Math.min(0.1, (now - last) / 1000))
        last = now
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, error => { if (!gone) latest.current.onError(error) })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      stage.dispose()
      stageRef.current = null
      drivingRef.current = null
    }
  }, [manifest, atlasUrl])

  useEffect(() => { if (stageRef.current) show(stageRef.current, preview, latest.current.onError) }, [preview])
  useEffect(() => { drivingRef.current?.set({ headYaw }) }, [headYaw, manifest])

  return (
    <canvas
      ref={canvasRef}
      className="figure-canvas"
      onPointerDown={event => {
        if (event.button !== 0) return
        const hit = additionAt(event.clientX, event.clientY)
        if (!hit) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { name: hit.name, from: hit.point, at: hit.at, moved: false, frame: 0 }
      }}
      onPointerMove={event => {
        const held = drag.current
        if (!held) {
          event.currentTarget.style.cursor = additionAt(event.clientX, event.clientY) ? 'grab' : ''
          return
        }
        const point = stageRef.current?.canvasPointAtClient(event.clientX, event.clientY)
        if (!point) return
        const x = Math.round(held.at.x + point.x - held.from.x)
        const y = Math.round(held.at.y + point.y - held.from.y)
        held.moved ||= x !== held.at.x || y !== held.at.y
        event.currentTarget.style.cursor = 'grabbing'
        // One move a frame: each makes the piece's layer anew.
        cancelAnimationFrame(held.frame)
        held.frame = requestAnimationFrame(() => latest.current.onMoveAddition?.(held.name, x, y))
      }}
      onPointerUp={event => {
        const held = drag.current
        if (!held) return
        drag.current = null
        dragged.current = held.moved
        event.currentTarget.style.cursor = ''
      }}
      onPointerCancel={() => { drag.current = null }}
      onClick={event => {
        if (dragged.current) {
          dragged.current = false
          return
        }
        const layer = stageRef.current?.pickPackageLayer(event.clientX, event.clientY, picked => latest.current.pickable(picked.name))
        latest.current.onPick(layer?.name ?? null)
      }}
    />
  )
}

/** Puts `preview` on the stage; one it refuses (an addition it cannot draw) is told, not thrown. */
function show(stage: Anime25DStage<Anime25DBasicFigure>, preview: Anime25DEditPreview | null, onError: (error: unknown) => void) {
  try {
    stage.previewEdits(preview)
  } catch (error) {
    onError(error)
  }
}
