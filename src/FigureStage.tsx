// The figure, live: one player stage on a canvas, drawn every frame, with the draft's preview on it
// and a click telling which package layer is under the pointer.

import type { Anime25DBasicFigure, Anime25DDriver, FigureLight } from '@myriad-you/figure-player'
import type { Anime25DEditPreview } from '@myriad-you/figure-player/workbench'
import { Anime25DBasicDriving, Anime25DStage } from '@myriad-you/figure-player'
import type { ReactNode } from 'react'
import type { Playback } from './edits'
import type { Hand, Reach } from './reach'
import type { Point } from './skeleton'
import type { Arms } from './worn'
import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { lightAtlasOf, shades } from './lightAtlas'
import { shaken } from './looking'
import { middleSeen, placeSeen, seenOn } from './worn'

interface Props {
  /** The package's manifest, its playback inside. */
  manifest: Record<string, unknown>
  /** Its atlas, as a URL the page may fetch. */
  atlasUrl: string
  preview: Anime25DEditPreview | null
  /** How she is held, over how she stands: a new object only when it changes. */
  pose: Partial<Anime25DDriver>
  /** The hands held elsewhere than the package holds them, and by how much. */
  reaching: readonly { hand: Hand, by: Required<Reach> }[]
  /** The light on her; null is none. */
  light: FigureLight | null
  /** Goes up by one for each shake. */
  shakes: number
  /** Which layers a click may pick. */
  pickable: (layerName: string) => boolean
  onPick?: (layerName: string | null) => void
  /** An added piece was pressed on. */
  onPickAddition?: (target: string) => void
  /** Moves an added piece the pointer drags to (`x`, `y`), canvas pixels; absent, they are not dragged. */
  onMoveAddition?: (target: string, x: number, y: number) => void
  onError: (error: unknown) => void
  /** Drawn over the figure, its box the canvas's (a tool painting on the figure). */
  overlay?: ReactNode
  /** As `overlay`, but only looked at: the pointer goes through to the figure. */
  marks?: ReactNode
  /** The figure stands on the ground: kept clear of what floats at the stage's foot. */
  stands?: boolean
  /** Set to the stage's arms while there is one. */
  arms?: RefObject<Arms | null>
  /** Told once the figure has been drawn a while, to take its portrait. */
  onShown?: (canvas: HTMLCanvasElement) => void
}

/** How opaque a pixel of an added piece must be for a press on it to take it (of 255). */
const GRAB_ALPHA = 32
/** How far (CSS pixels) the pointer must go before a press becomes a drag. */
const DRAG_START = 3
/** How many frames are drawn before `onShown`: by then the figure has settled where it stands. */
const SETTLED = 20

export function FigureStage({ manifest, atlasUrl, preview, pose, reaching, light, shakes, pickable, onPick, onPickAddition, onMoveAddition, onError, overlay, marks, stands, arms, onShown }: Props) {
  /** Where the canvas is in its parent, for the overlay. */
  const [box, setBox] = useState<{ left: number, top: number, width: number, height: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Anime25DStage<Anime25DBasicFigure> | null>(null)
  const drivingRef = useRef<Anime25DBasicDriving | null>(null)
  /** Settles once her atlas is in. */
  const loadedRef = useRef<Promise<void> | null>(null)
  /** The stage given its light atlas. */
  const shadedRef = useRef<Anime25DStage<Anime25DBasicFigure> | null>(null)
  /** The driving as it is made, under every pose. */
  const restRef = useRef<Anime25DDriver | null>(null)
  /** When the shake going on began (`performance.now()`). */
  const shakenAt = useRef<number | null>(null)
  /** Shaken: what is drawn over her would not sit on her. */
  const [swinging, setSwinging] = useState(false)
  /** The shakes there were when this stage was made, or since: only one more is a shake of this figure. */
  const counted = useRef(shakes)
  const latest = useRef({ preview, pose, reaching, pickable, onPick, onPickAddition, onMoveAddition, onError, onShown })
  latest.current = { preview, pose, reaching, pickable, onPick, onPickAddition, onMoveAddition, onError, onShown }
  /** The piece being dragged: where the press was on the canvas, and where the piece was then; `worn`: on a raised arm, its middle as it was seen and the bone it goes with. */
  const drag = useRef<{ name: string, from: { x: number, y: number }, at: { x: number, y: number }, worn: { middle: Point, bone: number } | null, client: { x: number, y: number }, moved: boolean, frame: number, to: { x: number, y: number } | null } | null>(null)
  /** Set when a drag ends, so the click that follows does not pick a layer. */
  const dragged = useRef(false)

  /** The topmost added piece drawn at a client point (at its place on the canvas, not as she leans, but on a raised arm where that has it). */
  const additionAt = (clientX: number, clientY: number) => {
    const point = stageRef.current?.canvasPointAtClient(clientX, clientY)
    const additions = latest.current.onMoveAddition ? latest.current.preview?.added ?? [] : []
    if (!point) return null
    for (let index = additions.length - 1; index >= 0; index -= 1) {
      const { name, image, x, y } = additions[index]
      const piece = placed(additions[index])
      const seen = seenOn(stageRef.current!, piece)
      const [atX, atY] = seen ? seen.hanging([point.x, point.y]) : [point.x, point.y]
      const px = Math.floor(atX - x)
      const py = Math.floor(atY - y)
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue
      if (image.pixels[(py * image.width + px) * 4 + 3] >= GRAB_ALPHA) return { name, point, at: { x, y }, worn: seen && { middle: middleSeen(piece, seen), bone: seen.bone } }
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
    const observer = new ResizeObserver(() => {
      fit()
      // Sub-pixel, as the stage lays the figure out: the overlay is to sit on it exactly.
      const rect = canvas.getBoundingClientRect()
      const parent = canvas.parentElement!.getBoundingClientRect()
      setBox({ left: rect.left - parent.left, top: rect.top - parent.top, width: rect.width, height: rect.height })
    })
    observer.observe(canvas.parentElement!)
    observer.observe(canvas)
    stageRef.current = stage
    if (arms) arms.current = stage
    drivingRef.current = driving
    restRef.current = { ...driving.target }
    fit()
    const loaded = stage.loadAtlas(atlasUrl)
    loadedRef.current = loaded
    loaded.then(() => {
      if (gone) return
      show(stage, latest.current.preview, latest.current.onError)
      let drawn = 0
      const tick = (now: number) => {
        if (shakenAt.current !== null) {
          const swung = shaken(latest.current.pose, (now - shakenAt.current) / 1000)
          if (!swung) {
            shakenAt.current = null
            setSwinging(false)
          }
          driving.set({ ...restRef.current, ...(swung ?? latest.current.pose) })
        }
        reachOut(stage, latest.current.reaching)
        stage.tick(Math.min(0.1, (now - last) / 1000))
        last = now
        drawn += 1
        if (drawn === SETTLED && shakenAt.current !== null) drawn -= 1
        else if (drawn === SETTLED) latest.current.onShown?.(canvas)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, error => { if (!gone) latest.current.onError(error) })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      if (drag.current) cancelAnimationFrame(drag.current.frame)
      drag.current = null
      observer.disconnect()
      stage.dispose()
      stageRef.current = null
      if (arms) arms.current = null
      loadedRef.current = null
      shadedRef.current = null
      drivingRef.current = null
      shakenAt.current = null
      setSwinging(false)
    }
  }, [manifest, atlasUrl])

  useEffect(() => { if (stageRef.current) show(stageRef.current, preview, latest.current.onError) }, [preview])
  useEffect(() => { drivingRef.current?.set({ ...restRef.current, ...pose }) }, [pose, manifest, atlasUrl])
  useEffect(() => { stageRef.current?.setLight(light, { immediate: true }) }, [light, manifest, atlasUrl])
  const shaded = shades(light)
  useEffect(() => {
    const stage = stageRef.current
    if (!shaded || !stage || shadedRef.current === stage) return
    let gone = false
    // Hers only once her atlas is in: a package taken in starts without one. Until then, and when it cannot be made,
    // the light goes by her outline alone.
    Promise.all([lightAtlasOf(manifest.anime25dPlayback as Playback, atlasUrl), loadedRef.current]).then(([atlas]) => {
      if (gone) return
      stage.setLightAtlas(atlas)
      shadedRef.current = stage
    }).catch(() => {})
    return () => { gone = true }
  }, [shaded, manifest, atlasUrl])
  useEffect(() => {
    if (shakes === counted.current) return
    counted.current = shakes
    shakenAt.current = performance.now()
    setSwinging(true)
  }, [shakes])

  return (
    <div className={stands ? 'figure-area stands' : 'figure-area'}>
      <canvas
        ref={canvasRef}
        className="figure-canvas"
        onPointerDown={event => {
          dragged.current = false
          if (event.button !== 0) return
          const hit = additionAt(event.clientX, event.clientY)
          if (!hit) return
          latest.current.onPickAddition?.(hit.name)
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { name: hit.name, from: hit.point, at: hit.at, worn: hit.worn, client: { x: event.clientX, y: event.clientY }, moved: false, frame: 0, to: null }
        }}
        onPointerMove={event => {
          const held = drag.current
          if (!held) {
            event.currentTarget.style.cursor = additionAt(event.clientX, event.clientY) ? 'grab' : ''
            return
          }
          // A hand's tremble on a press is not a drag (canvas pixels are finer than the screen's).
          if (!held.moved && Math.hypot(event.clientX - held.client.x, event.clientY - held.client.y) < DRAG_START) return
          const point = stageRef.current?.canvasPointAtClient(event.clientX, event.clientY)
          if (!point) return
          const [dx, dy] = [point.x - held.from.x, point.y - held.from.y]
          if (held.worn) {
            const piece = latest.current.preview?.added?.find(each => each.name === held.name)
            const put = piece && placeSeen(stageRef.current!, placed(piece), [held.worn.middle[0] + dx, held.worn.middle[1] + dy], held.worn.bone)
            if (!put) return
            held.worn.bone = put.bone
            held.to = { x: put.x, y: put.y }
          } else {
            held.to = { x: Math.round(held.at.x + dx), y: Math.round(held.at.y + dy) }
          }
          held.moved = true
          event.currentTarget.style.cursor = 'grabbing'
          // One move a frame: each makes the piece's layer anew.
          cancelAnimationFrame(held.frame)
          const to = held.to
          held.frame = requestAnimationFrame(() => latest.current.onMoveAddition?.(held.name, to.x, to.y))
        }}
        onPointerUp={event => {
          const held = drag.current
          if (!held) return
          drag.current = null
          dragged.current = held.moved
          event.currentTarget.style.cursor = ''
          // Where it ends is put now, not a frame later (by when the figure may be another).
          cancelAnimationFrame(held.frame)
          if (held.to) latest.current.onMoveAddition?.(held.name, held.to.x, held.to.y)
        }}
        onPointerCancel={event => {
          if (drag.current) cancelAnimationFrame(drag.current.frame)
          drag.current = null
          event.currentTarget.style.cursor = ''
        }}
        onClick={event => {
          if (dragged.current) {
            dragged.current = false
            return
          }
          if (!latest.current.onPick || additionAt(event.clientX, event.clientY)) return
          const layer = stageRef.current?.pickPackageLayer(event.clientX, event.clientY, picked => latest.current.pickable(picked.name))
          latest.current.onPick(layer?.name ?? null)
        }}
      />
      {marks && box && !swinging && <div className="stage-overlay marks" style={box}>{marks}</div>}
      {overlay && box && <div className="stage-overlay" style={box}>{overlay}</div>}
    </div>
  )
}

/** An added piece as ./worn.ts takes one. */
function placed({ mount, x, y, image }: NonNullable<Anime25DEditPreview['added']>[number]) {
  return { mount: mount ?? '', x, y, width: image.width, height: image.height }
}

/** Holds the hands of `reaching` where they are moved to; the others do what they are asked to. */
function reachOut(stage: Anime25DStage<Anime25DBasicFigure>, reaching: Props['reaching']) {
  for (const side of ['L', 'R'] as const) {
    const moved = reaching.find(each => each.hand.side === side)
    // Null until its arm is made, a while after the atlas is in.
    const own = moved && stage.armGestureAim(side, moved.hand.gesture)
    stage.aimArm(side, own ? { ...own, out: own.out + moved.by.out, up: own.up + moved.by.up, forward: own.forward + moved.by.forward, swivel: (own.swivel ?? 0) + moved.by.swivel } : null)
  }
}

/** Puts `preview` on the stage; one it refuses (an addition it cannot draw) is told, not thrown. */
function show(stage: Anime25DStage<Anime25DBasicFigure>, preview: Anime25DEditPreview | null, onError: (error: unknown) => void) {
  try {
    stage.previewEdits(preview)
  } catch (error) {
    onError(error)
  }
}
