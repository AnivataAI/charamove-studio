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
  onError: (error: unknown) => void
}

export function FigureStage({ manifest, atlasUrl, preview, headYaw, pickable, onPick, onError }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Anime25DStage<Anime25DBasicFigure> | null>(null)
  const drivingRef = useRef<Anime25DBasicDriving | null>(null)
  const latest = useRef({ preview, pickable, onPick, onError })
  latest.current = { preview, pickable, onPick, onError }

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
      onClick={event => {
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
