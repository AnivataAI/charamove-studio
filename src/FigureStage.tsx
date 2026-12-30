// The figure, live: one player stage on a canvas, drawn every frame, with the draft's preview on it
// and a click telling which package layer is under the pointer. Another package of hers (a trial, a
// version) takes seconds to be made ready: the one before is drawn until it is.

import type { Anime25DBasicFigure, Anime25DDriver, FigureLight } from '@myriad-you/figure-player'
import type { Anime25DEditPreview } from '@myriad-you/figure-player/workbench'
import { Anime25DBasicDriving, Anime25DStage } from '@myriad-you/figure-player'
import type { MouseEvent, ReactNode } from 'react'
import type { Playback } from './edits'
import type { Playing } from './playing'
import type { Hand, Posing, Reach } from './reach'
import type { Arms } from './worn'
import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { lightAtlasOf, shades } from './lightAtlas'
import { moveDrawings } from './drawings'
import { lookingTo, shaken } from './looking'
import type { LookValues, Move } from './moves'
import type { Way } from './shifts'
import { steadied } from './faces'
import { drawingsOf } from './looks'
import { addedBy, secondsOf, smooth, withAdded } from './moves'
import { shifting, shiftSeconds, startOf, turnsAt } from './shifts'
import { IconButton, Tip } from './controls'
import { copy } from './copy'
import type { Nearer } from './useView'
import { useView } from './useView'
import { drawnFor, MOST_ZOOM, Zoom } from './zoom'
import type { Boned } from './usePieceBones'
import type { Seeing } from './follow'
import { OnStage } from './onStage'
import { aimMoved } from './reach'
import { gone, seenOn } from './worn'

interface Props {
  /** The package's manifest, its playback inside. */
  manifest: Record<string, unknown>
  /** Its atlas, as a URL the page may fetch. */
  atlasUrl: string
  preview: Anime25DEditPreview | null
  /** How she is held, over how she stands: a new object only when it changes. */
  pose: Partial<Anime25DDriver>
  /** The same, so many seconds after she began to, where she goes on moving; and the face that does. */
  living?: { face: string, at: (seconds: number) => Partial<Anime25DDriver> } | null
  /** Her mouth is held in a shape: a drawn one gives way to it. */
  says?: boolean
  /** The hands held elsewhere than the package holds them, and by how much. */
  reaching: readonly { hand: Hand, by: Required<Reach> }[]
  /** The light on her; null is none. */
  light: FigureLight | null
  /** A small move to do once; another one, also of the same kind, is another object. */
  doing?: { readonly move: Move } | null
  /** Which face she wears, and how she gets to another; without a way she is in it at once. The same face with another `again` is gone to once more, from her plain one. */
  worn?: { readonly face: string, readonly again: number, readonly way: Way | null, /** How she would be with none. */ readonly plain: Partial<Anime25DDriver> }
  /** She looks where the pointer is. */
  follows?: boolean
  /** Goes up by one for each shake. */
  shakes: number
  /** Which layers a click may pick. */
  pickable: (layerName: string) => boolean
  onPick?: (layerName: string | null) => void
  /** What can be done with what was pressed on is asked for: an added piece by its target, or a package layer by its name. */
  onMenu?: (event: MouseEvent<HTMLElement>, on: { added: string } | { layer: string }) => void
  /** An added piece was pressed on. */
  onPickAddition?: (target: string) => void
  /** Moves an added piece the pointer drags to (`x`, `y`), canvas pixels; absent, they are not dragged. */
  onMoveAddition?: (target: string, dx: number, dy: number) => void
  onError: (error: unknown) => void
  /** Her graphics were taken: she is to be made anew, on another canvas. */
  onLost?: () => void
  /** Drawn over the figure, its box the canvas's (a tool painting on the figure). */
  overlay?: ReactNode
  /** `overlay` is there also while another figure is made ready: words are being written in it. */
  overlayStays?: boolean
  /** As `overlay`, but only looked at: the pointer goes through to the figure. */
  marks?: ReactNode
  /** The figure stands on the ground: kept clear of what floats at the stage's foot. */
  stands?: boolean
  /** Set to the stage's arms and bones while there is one. */
  arms?: RefObject<Arms & Posing & Boned & Seeing & Playing | null>
  /** Set to what looks nearer or farther at her while she is there. */
  looks?: RefObject<((how: Nearer) => boolean) | null>
  /** Set to what tells what of her is seen at a point of the screen, while she is there. */
  seenAt?: RefObject<((x: number, y: number) => { added: string } | { layer: string } | null) | null>
  /** Told once the package has been drawn a while, to take its portrait. */
  onShown?: (canvas: HTMLCanvasElement) => void
}

/** How opaque a pixel of an added piece must be for a press on it to take it (of 255). */
const GRAB_ALPHA = 32
/** How far (CSS pixels) the pointer must go before a press becomes a drag. */
const DRAG_START = 3
/** Where a drag with the left button moves what is looked at: on her, about her, and between her bones; not where it draws or moves something. */
const PULLED = '.stage, .figure-area, .figure-canvas, .joints:not(.turn-box)'
/** How many frames are drawn before `onShown`: by then the figure has settled where it stands. */
const SETTLED = 20
/** How long (ms) apart the package before is drawn while the next is made ready: drawn at every frame, the next takes about twice as long. */
const WAITING_MS = 100
/** How long (ms) after she last came nearer she is drawn as finely as she is seen. */
const FINE_AFTER = 160
/** After so long (ms) a drawn face has gone. */
const FADED = 900
/** How long (ms) what a move still added takes to go when another begins. */
const LEAVES = 200

/** What of `driver` a face may be: her hands are raised, and all that is no number is switched, at once. */
const faceIn = (driver: object): LookValues => Object.fromEntries(Object.entries(driver).filter(([name, value]) => typeof value === 'number' && !name.startsWith('hand')))

export function FigureStage({ manifest, atlasUrl, preview, pose, living = null, says = false, reaching, light, doing = null, worn, follows = false, shakes, pickable, onPick, onMenu, onPickAddition, onMoveAddition, onError, onLost, overlay, overlayStays, marks, stands, arms, looks, seenAt, onShown }: Props) {
  const areaRef = useRef<HTMLDivElement>(null)
  /** Where the canvas is in its parent, for the overlay. */
  const [box, setBox] = useState<{ left: number, top: number, width: number, height: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Anime25DStage<Anime25DBasicFigure> | null>(null)
  const drivingRef = useRef<Anime25DBasicDriving | null>(null)
  const packages = useRef(new OnStage<Anime25DEditPreview | null, Props['reaching']>())
  /** The package drawn (its manifest), and one that could not be. */
  const [on, setOn] = useState<Props['manifest'] | null>(null)
  const [failed, setFailed] = useState<Props['manifest'] | null>(null)
  const waiting = on !== manifest
  /** How large she is when all of her is in sight. */
  const whole = useRef<{ width: number, height: number } | null>(null)
  const { view, look } = useView(areaRef, stands === true, () => whole.current, event => event.target instanceof Element && event.target.matches(PULLED) && !(event.target === canvasRef.current && additionAt(event.clientX, event.clientY)))
  const zoom = useRef(1)
  /** How near she is drawn finely for. */
  const fine = useRef(1)
  if (looks) looks.current = look
  const frame = useRef(0)
  /** How many frames the package asked for has been drawn. */
  const drawn = useRef(0)
  /** The package whose light atlas the stage has. */
  const shadedRef = useRef<OnStage<unknown, unknown>['on']>(null)
  const shaded = shades(light)
  /** The driving as it is made, under every pose. */
  const restRef = useRef<Anime25DDriver | null>(null)
  /** When the shake going on began (`performance.now()`). */
  const shakenAt = useRef<number | null>(null)
  /** When she began the face that lives, and how its drawings were when it was over (`performance.now()`). */
  const livesFrom = useRef(0)
  const movedAt = useRef(0)
  /** The small move going on, and when it began. */
  const doneAt = useRef<{ move: Move, at: number } | null>(null)
  const lastDone = useRef(doing)
  /** On her way to another face: from how she was, since when, and how. */
  const changing = useRef<{ from: LookValues, at: number, way: Way } | null>(null)
  /** What was still added by a move that another took the place of, and since when that goes. */
  const leaving = useRef<{ by: LookValues, at: number } | null>(null)
  /** How she is held, without what a move or a shake adds. */
  const under = useRef<LookValues | null>(null)
  const wore = useRef(worn)
  /** Shaken: what is drawn over her would not sit on her. */
  const [swinging, setSwinging] = useState(false)
  /** The shakes there were when this stage was made, or since: only one more is a shake of this figure. */
  const counted = useRef(shakes)
  const latest = useRef({ manifest, preview, pose, living, worn, says, follows, shaded, waiting, pickable, onPick, onPickAddition, onMoveAddition, onError, onLost, onShown })
  latest.current = { manifest, preview, pose, living, worn, says, follows, shaded, waiting, pickable, onPick, onPickAddition, onMoveAddition, onError, onLost, onShown }
  /** The piece being dragged: where the press was on the canvas, and how far it is moved since. */
  const drag = useRef<{ name: string, from: { x: number, y: number }, client: { x: number, y: number }, moved: boolean, frame: number, to: { x: number, y: number } | null } | null>(null)
  /** Set when a drag ends, so the click that follows does not pick a layer. */
  const dragged = useRef(false)

  /** The topmost added piece drawn at a client point (at its place on the canvas, not as she leans, but on a raised arm where that has it). */
  const additionAt = (clientX: number, clientY: number) => {
    const point = stageRef.current?.canvasPointAtClient(clientX, clientY)
    // Not while another package is drawn: the pieces are not where the draft has them.
    const additions = latest.current.onMoveAddition && !latest.current.waiting ? latest.current.preview?.added ?? [] : []
    if (!point) return null
    for (let index = additions.length - 1; index >= 0; index -= 1) {
      const { name, image, mount, x, y } = additions[index]
      const piece = { mount: mount ?? '', x, y, width: image.width, height: image.height }
      if (gone(stageRef.current!, piece)) continue
      const seen = seenOn(stageRef.current!, piece)
      const [atX, atY] = seen ? seen.hanging([point.x, point.y]) : [point.x, point.y]
      const px = Math.floor(atX - x)
      const py = Math.floor(atY - y)
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue
      if (image.pixels[(py * image.width + px) * 4 + 3] >= GRAB_ALPHA) return { name, point }
    }
    return null
  }

  if (seenAt) {
    seenAt.current = (x, y) => {
      const hit = additionAt(x, y)
      const layer = hit ? null : stageRef.current?.pickPackageLayer(x, y, picked => latest.current.pickable(picked.name))
      return hit ? { added: hit.name } : layer ? { layer: layer.name } : null
    }
  }

  /** The light atlas of the package drawn, when the light goes by one. */
  const shade = () => {
    const stage = stageRef.current
    const on = packages.current.on
    if (!stage || !on || !latest.current.shaded || shadedRef.current === on) return
    // Until it is made, and when it cannot be, the light goes by her outline alone.
    lightAtlasOf(on.manifest.anime25dPlayback as Playback, on.atlasUrl).then(atlas => {
      if (stageRef.current !== stage || packages.current.on !== on || shadedRef.current === on) return
      stage.setLightAtlas(atlas)
      shadedRef.current = on
    }).catch(() => {})
  }

  // The stage, made with the first package; the next ones are taken in on it, the one before drawn until each is ready.
  useEffect(() => {
    const canvas = canvasRef.current!
    const one = packages.current.ask({ manifest, atlasUrl, preview, reaching })
    if (drag.current) cancelAnimationFrame(drag.current.frame)
    drag.current = null
    setFailed(null)
    const { anime25dPlayback } = manifest as { anime25dPlayback: never }
    let stage: Anime25DStage<Anime25DBasicFigure>
    let ready: Promise<void>
    if (stageRef.current) {
      stage = stageRef.current
      ready = stage.replaceLivePackage(anime25dPlayback, manifest as never, atlasUrl)
    } else {
      const driving = new Anime25DBasicDriving()
      try {
        stage = new Anime25DStage(canvas, anime25dPlayback, manifest as never, driving, driving.shared)
      } catch (error) {
        setFailed(manifest)
        latest.current.onError(error)
        return
      }
      stageRef.current = stage
      // The driving keeps it to itself: the stage's own snapshot is without it.
      if (arms) arms.current = Object.assign(stage, { deviation: () => driving['envelopeResult'].transferredEnergy })
      drivingRef.current = driving
      restRef.current = { ...driving.target }
      fit()
      ready = stage.loadAtlas(atlasUrl)
    }
    // Made at once, to be there when she is.
    if (latest.current.shaded) lightAtlasOf(manifest.anime25dPlayback as Playback, atlasUrl).catch(() => {})
    ready.then(() => {
      if (stageRef.current !== stage) return
      packages.current.took(one)
      // Before the next frame: she is never drawn with the preview of the one before.
      show(stage, one.preview, latest.current.onError)
      fit()
      // One made for the package before may have come as this one was taken.
      stage.setLightAtlas(null)
      shade()
      drawn.current = 0
      setOn(one.manifest)
      if (frame.current === 0) frame.current = requestAnimationFrame(tick)
    }, error => {
      // One that another took the place of is no failure.
      if (stageRef.current !== stage || packages.current.asked !== one) return
      setFailed(manifest)
      latest.current.onError(error)
    })
  }, [manifest, atlasUrl])

  const fit = () => {
    // Taken off the page, the canvas is gone a moment before the stage is.
    const box = canvasRef.current?.parentElement?.getBoundingClientRect()
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!box || !stage || !canvas) return
    const { pixelCanvas } = (latest.current.manifest as { anime25dPlayback: { pixelCanvas: { width: number, height: number } } }).anime25dPlayback
    const drawn = drawnFor(pixelCanvas, box, fine.current, window.devicePixelRatio)
    stage.resize(box.width * drawn.zoom, box.height * drawn.zoom, drawn.ratio)
    whole.current = { width: Number.parseFloat(canvas.style.width) / drawn.zoom, height: Number.parseFloat(canvas.style.height) / drawn.zoom }
    canvas.style.width = `${whole.current.width * zoom.current}px`
    canvas.style.height = `${whole.current.height * zoom.current}px`
  }
  // Stretched while she comes nearer, and drawn finely once she stops: each other size is a canvas made anew.
  useLayoutEffect(() => {
    zoom.current = view.zoom
    fit()
    if (fine.current === view.zoom) return
    const timer = setTimeout(() => {
      fine.current = view.zoom
      fit()
    }, FINE_AFTER)
    return () => clearTimeout(timer)
  }, [view.zoom])

  /** `pose` as she is on her way to it, with what she does once added; null where neither goes on. The frame that ends one still says so. */
  const posedAt = (pose: Partial<Anime25DDriver>, now: number): Partial<Anime25DDriver> | null => {
    const [change, once] = [changing.current, doneAt.current]
    under.current = faceIn({ ...restRef.current, ...pose })
    if (!change && !once && !leaving.current) return null
    let set = pose
    if (change) {
      const since = (now - change.at) / 1000
      const plain = { ...restRef.current, ...latest.current.worn?.plain } as Record<string, unknown>
      if (since < shiftSeconds(change.way)) set = { ...pose, ...shifting(change.from, faceIn({ ...restRef.current, ...pose }), change.way, since, 1, name => plain[name] as number) }
      else if (since >= startFor(change.way)) changing.current = null
    }
    under.current = faceIn({ ...restRef.current, ...set })
    if (change) set = withAdded(set, startedBy(now))
    if (once) {
      if ((now - once.at) / 1000 >= secondsOf(once.move)) {
        doneAt.current = null
        if (shakenAt.current === null) setSwinging(false)
      }
      set = withAdded(set, onceBy(now))
    }
    if (leaving.current) {
      set = withAdded(set, leftBy(now))
      if (now - leaving.current.at >= LEAVES) leaving.current = null
    }
    return set
  }
  /** How long she starts for as she goes `way`, seconds. */
  const startFor = (way: Way) => { const start = startOf(way); return start ? secondsOf(start) : 0 }
  /** What is added at `now` by her start as she changes, by the move going on, and by the one before it. */
  const startedBy = (now: number): LookValues => { const [change, start] = [changing.current, changing.current && startOf(changing.current.way)]; return change && start ? addedBy(start, (now - change.at) / 1000) : {} }
  const onceBy = (now: number): LookValues => (doneAt.current ? addedBy(doneAt.current.move, (now - doneAt.current.at) / 1000) : {})
  const leftBy = (now: number): LookValues => { const left = leaving.current; return left ? Object.fromEntries(Object.entries(left.by).map(([name, by]) => [name, by * (1 - smooth((now - left.at) / LEAVES))])) : {} }
  /** `by`, still added as something else begins, goes to nothing from now on. */
  const leave = (by: LookValues, now: number) => {
    const all: Record<string, number> = { ...leftBy(now) }
    for (const [name, value] of Object.entries(by)) all[name] = (all[name] ?? 0) + value
    if (Object.values(all).some(value => value !== 0)) leaving.current = { by: all, at: now }
  }

  /** Where the pointer is on the screen; null once it has left. */
  const pointer = useRef<{ x: number, y: number } | null>(null)
  useEffect(() => {
    if (!follows) return
    const move = ({ clientX: x, clientY: y }: PointerEvent) => { pointer.current = { x, y } }
    const leave = () => { pointer.current = null }
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      leave()
    }
  }, [follows])
  /** The same from her face, −1 to 1 as far as the stage goes. */
  const pointed = () => {
    const [at, canvas] = [pointer.current, canvasRef.current?.getBoundingClientRect()]
    const stage = canvasRef.current?.closest('.stage')?.getBoundingClientRect() ?? canvas
    if (!at || !canvas || !stage) return null
    const { pixelCanvas: { width, height }, anchors } = (latest.current.manifest as { anime25dPlayback: { pixelCanvas: { width: number, height: number }, anchors?: { face?: { x0: number, x1: number, y0: number, y1: number } } } }).anime25dPlayback
    const { x0, x1, y0, y1 } = anchors?.face ?? { x0: 0, x1: width, y0: 0, y1: height / 2 }
    return { x: (at.x - canvas.left - (x0 + x1) / 2 / width * canvas.width) / (stage.width / 2), y: (at.y - canvas.top - (y0 + y1) / 2 / height * canvas.height) / (stage.height / 2) }
  }

  const last = useRef(0)
  const tick = (now: number) => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const { on } = packages.current
    if (!stage || !canvas || !on) return
    frame.current = requestAnimationFrame(tick)
    // In the workspace behind: she waits.
    if (canvas.closest('[inert]')) {
      last.current = now
      return
    }
    // Looked at again, she may have lost them behind: WebKit has a page keep so many, and takes back what was long not drawn on.
    if (canvas.getContext('webgl2')?.isContextLost()) {
      cancelAnimationFrame(frame.current)
      return latest.current.onLost?.()
    }
    if (latest.current.waiting && now - last.current < WAITING_MS) return
    const lived = latest.current.living
    const by = lived ? lived.at((now - livesFrom.current) / 1000) : latest.current.pose
    const to = latest.current.follows ? pointed() : null
    const pose = to ? lookingTo(by, to) : by
    const set = posedAt(pose, now)
    const drawings = lived && steadied(latest.current.manifest.anime25dPlayback as object, drawingsOf([{ kind: lived.face, seconds: (now - livesFrom.current) / 1000, share: 1 }]))
    const mouth = latest.current.says ? 0 : 1
    if (drawings) {
      movedAt.current = now
      moveDrawings(drivingRef.current!, drawings, mouth)
    } else if (now - movedAt.current > FADED && !changing.current) {
      // It fades as it was; only then are its drawings as they were made.
      moveDrawings(drivingRef.current!, null, mouth)
    }
    if (shakenAt.current !== null) {
      const swung = shaken(set ?? pose, (now - shakenAt.current) / 1000)
      if (!swung) {
        shakenAt.current = null
        setSwinging(false)
      }
      drivingRef.current!.set({ ...restRef.current, ...(swung ?? set ?? pose) } as Anime25DDriver)
    } else if (lived || set) drivingRef.current!.set({ ...restRef.current, ...(set ?? pose) } as Anime25DDriver)
    reachOut(stage, on.reaching)
    stage.tick(Math.min(0.1, (now - last.current) / 1000))
    last.current = now
    // Told of the package asked for only: `onShown` is about that one.
    if (on.manifest === latest.current.manifest) {
      drawn.current += 1
      if (drawn.current === SETTLED && (shakenAt.current !== null || doneAt.current !== null || changing.current !== null || leaving.current !== null)) drawn.current -= 1
      else if (drawn.current === SETTLED) latest.current.onShown?.(canvas)
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const observer = new ResizeObserver(() => {
      if (!canvasRef.current) return
      fit()
      // Sub-pixel, as the stage lays the figure out: the overlay is to sit on it exactly.
      const rect = canvas.getBoundingClientRect()
      const parent = canvas.parentElement!.getBoundingClientRect()
      setBox({ left: rect.left - parent.left, top: rect.top - parent.top, width: rect.width, height: rect.height })
    })
    observer.observe(canvas.parentElement!)
    observer.observe(canvas)
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      if (drag.current) cancelAnimationFrame(drag.current.frame)
      drag.current = null
      observer.disconnect()
      stageRef.current?.dispose()
      stageRef.current = null
      if (arms) arms.current = null
      if (looks) looks.current = null
      if (seenAt) seenAt.current = null
      packages.current = new OnStage()
      shadedRef.current = null
      drivingRef.current = null
      shakenAt.current = null
      doneAt.current = null
      changing.current = null
      leaving.current = null
      setSwinging(false)
      setOn(null)
    }
  }, [])

  useEffect(() => { if (packages.current.change(manifest, { preview }) && stageRef.current) show(stageRef.current, preview, latest.current.onError) }, [preview])
  useEffect(() => { packages.current.change(manifest, { reaching }) }, [reaching])
  useEffect(() => {
    const [driving, was] = [drivingRef.current, wore.current]
    wore.current = worn
    const other = worn && was && (worn.face !== was.face || worn.again !== was.again)
    if (other) {
      // Gone to once more, she begins at her plain face.
      const now = performance.now()
      const from = worn.face === was.face ? { ...restRef.current, ...worn.plain } : under.current ?? driving?.target
      leave(startedBy(now), now)
      changing.current = worn.way && from ? { from: faceIn(from), at: now, way: worn.way } : null
      livesFrom.current = now + (worn.way ? turnsAt(worn.way) * 1000 : 0)
    }
    if (!worn?.way) changing.current = null
    if (!changing.current && !doneAt.current && !leaving.current) driving?.set({ ...restRef.current, ...pose })
  }, [pose, worn, manifest, atlasUrl])
  const livingFace = living?.face
  useEffect(() => {
    if (!livingFace || changing.current) return
    livesFrom.current = performance.now()
  }, [livingFace, manifest])
  useEffect(() => { stageRef.current?.setLight(light, { immediate: true }) }, [light, manifest, atlasUrl])
  useEffect(shade, [shaded])
  useEffect(() => {
    if (doing === lastDone.current) return
    lastDone.current = doing
    if (!doing) return
    const now = performance.now()
    leave(onceBy(now), now)
    doneAt.current = { move: doing.move, at: now }
    setSwinging(true)
  }, [doing])
  useEffect(() => {
    if (shakes === counted.current) return
    counted.current = shakes
    shakenAt.current = performance.now()
    setSwinging(true)
  }, [shakes])

  return (
    <Zoom value={view.zoom}>
    <div ref={areaRef} className={stands ? 'figure-area stands' : 'figure-area'} style={{ translate: `${view.x}px ${view.y}px` }}>
      <canvas
        ref={canvasRef}
        className="figure-canvas"
        style={{ visibility: waiting && failed === manifest ? 'hidden' : undefined }}
        onPointerDown={event => {
          dragged.current = false
          if (event.button !== 0) return
          const hit = additionAt(event.clientX, event.clientY)
          if (!hit) return
          latest.current.onPickAddition?.(hit.name)
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { name: hit.name, from: hit.point, client: { x: event.clientX, y: event.clientY }, moved: false, frame: 0, to: null }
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
          held.moved = true
          held.to = { x: point.x - held.from.x, y: point.y - held.from.y }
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
        onContextMenu={event => {
          if (!onMenu || waiting) return
          const hit = additionAt(event.clientX, event.clientY)
          const layer = hit ? null : stageRef.current?.pickPackageLayer(event.clientX, event.clientY, picked => pickable(picked.name))
          if (hit) onMenu(event, { added: hit.name })
          else if (layer) onMenu(event, { layer: layer.name })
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
      {marks && box && !swinging && !waiting && <div className="stage-overlay marks" style={box}>{marks}</div>}
      {overlay && box && (!waiting || overlayStays) && <div className="stage-overlay" style={box}>{overlay}</div>}
    </div>
    {waiting && failed !== manifest && <div className="float preparing" role="status"><i className="spin" />{copy.preparing}</div>}
    <div className="float zoom-bar">
      <IconButton icon="less" name={copy.zoomOut} command="farther" disabled={view.zoom <= 1} onClick={() => look('farther')} />
      <button type="button" className="button quiet" disabled={view.zoom <= 1} onClick={() => look('whole')}>{Math.round(view.zoom * 100)}%<Tip text={copy.zoomWhole} command="whole" /></button>
      <IconButton icon="add" name={copy.zoomIn} command="closer" disabled={view.zoom >= MOST_ZOOM} onClick={() => look('closer')} />
    </div>
    </Zoom>
  )
}

/** Holds the hands of `reaching` where they are moved to; the others do what they are asked to. */
function reachOut(stage: Anime25DStage<Anime25DBasicFigure>, reaching: Props['reaching']) {
  for (const side of ['L', 'R'] as const) {
    const moved = reaching.find(each => each.hand.side === side)
    // Null until its arm is made, a while after the atlas is in.
    const own = moved && stage.armGestureAim(side, moved.hand.gesture)
    stage.aimArm(side, own ? aimMoved(own, moved.by) : null)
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
