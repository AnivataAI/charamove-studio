// The ownership brush (docs/edit-record.md §4.6): paint over the figure what the import put in the
// wrong layer (a brooch left in the blouse, a clip in the fringe), say what it is, and it becomes a
// piece of its own, or joins a piece the figure has. Each is one `assign` step.

import type { RefObject } from 'react'
import type { AddedClass, Assigned, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import { useEffect, useRef, useState } from 'react'
import { paintedPoints, rankSources, type Source } from './ownership'
import { copy } from './copy'
import { ADDED_CLASSES, defaultMount, mountsFor, newPieceId } from './edits'

export interface BrushTool {
  radius: number
  erase: boolean
}

/** The package canvas's size (`exact`), and in whole pixels (the mask's). */
export function maskSize(playback: Playback): { width: number, height: number, exact: { width: number, height: number } } {
  const canvas = (playback as { pixelCanvas?: { width: number, height: number } }).pixelCanvas
  const exact = { width: canvas?.width ?? 1, height: canvas?.height ?? 1 }
  return { width: Math.ceil(exact.width), height: Math.ceil(exact.height), exact }
}

/** The mask being painted, over the figure (one canvas pixel to one package canvas pixel). */
export function BrushOverlay({ mask, size, tool, onPainted }: {
  mask: RefObject<HTMLCanvasElement | null>
  size: ReturnType<typeof maskSize>
  tool: BrushTool
  onPainted: () => void
}) {
  const last = useRef<{ x: number, y: number } | null>(null)

  const paint = (clientX: number, clientY: number) => {
    const canvas = mask.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = (clientX - rect.left) * size.width / rect.width
    const y = (clientY - rect.top) * size.height / rect.height
    const context = canvas.getContext('2d')!
    context.globalCompositeOperation = tool.erase ? 'destination-out' : 'source-over'
    context.fillStyle = context.strokeStyle = 'rgb(255, 64, 112)'
    context.lineWidth = tool.radius * 2
    context.lineCap = 'round'
    context.beginPath()
    if (last.current) {
      context.moveTo(last.current.x, last.current.y)
      context.lineTo(x, y)
      context.stroke()
    } else {
      context.arc(x, y, tool.radius, 0, Math.PI * 2)
      context.fill()
    }
    last.current = { x, y }
  }

  return (
    <canvas
      ref={mask}
      className="brush-mask"
      width={size.width}
      height={size.height}
      // One mask pixel to one canvas pixel: its whole last column and row run past the canvas's edge.
      style={{ width: `${100 * size.width / size.exact.width}%`, height: `${100 * size.height / size.exact.height}%` }}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        last.current = null
        paint(event.clientX, event.clientY)
      }}
      onPointerMove={event => { if (last.current) paint(event.clientX, event.clientY) }}
      onPointerUp={() => {
        if (!last.current) return
        last.current = null
        onPainted()
      }}
      onPointerCancel={() => { last.current = null }}
    />
  )
}

/** The painted pixels' bounding box and a PNG of it, or null when nothing is painted (alpha ≥ 128). */
async function cutMask(canvas: HTMLCanvasElement): Promise<{ x: number, y: number, png: Uint8Array } | null> {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 128) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) return null
  const cut = new OffscreenCanvas(right - left + 1, bottom - top + 1)
  const context = cut.getContext('2d')!
  context.drawImage(canvas, -left, -top)
  // Only what the edit program reads: in (opaque) or out (clear).
  const pixels = context.getImageData(0, 0, cut.width, cut.height)
  for (let index = 3; index < pixels.data.length; index += 4) pixels.data[index] = pixels.data[index] >= 128 ? 255 : 0
  context.putImageData(pixels, 0, 0)
  const blob = await cut.convertToBlob({ type: 'image/png' })
  return { x: left, y: top, png: new Uint8Array(await blob.arrayBuffer()) }
}

/** The atlas's pixels, read once, to tell which layer draws what was painted. */
function useAtlasAlpha(atlasUrl: string) {
  const loaded = useRef<{ url: string, read: Promise<ImageData> } | null>(null)
  return () => {
    if (loaded.current?.url !== atlasUrl) {
      const read = (async () => {
        const bitmap = await createImageBitmap(await (await fetch(atlasUrl)).blob(), { premultiplyAlpha: 'none' })
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', { willReadFrequently: true })!
        context.drawImage(bitmap, 0, 0)
        bitmap.close()
        return context.getImageData(0, 0, context.canvas.width, context.canvas.height)
      })()
      loaded.current = { url: atlasUrl, read }
    }
    return loaded.current.read
  }
}

/** What the painted pixels become. */
export function BrushPanel({ host, playback, atlasUrl, rows, taken, mask, painted, tool, onTool, onDone, onCancel, onError }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  rows: readonly PieceRow[]
  /** Piece ids already made (added or moved into), not to be made again. */
  taken: readonly { target: string }[]
  mask: RefObject<HTMLCanvasElement | null>
  /** Changes each time a stroke ends. */
  painted: number
  tool: BrushTool
  onTool: (tool: BrushTool) => void
  onDone: (assigned: Assigned) => void
  onCancel: () => void
  onError: (error: unknown) => void
}) {
  const atlasAlpha = useAtlasAlpha(atlasUrl)
  const [sources, setSources] = useState<Source[]>([])
  const [from, setFrom] = useState<string | null>(null)
  const [into, setInto] = useState<'new' | string>('new')
  const [kind, setKind] = useState<AddedClass>('objects')
  const [label, setLabel] = useState('')
  const [mount, setMount] = useState(() => defaultMount('objects', playback) ?? '')
  const [working, setWorking] = useState(false)
  /** False once the panel is gone (the figure changed while a mask was being kept). */
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  useEffect(() => {
    const canvas = mask.current
    if (!canvas || painted === 0) return
    let gone = false
    const { width, height } = canvas
    const points = paintedPoints({ width, height, data: canvas.getContext('2d')!.getImageData(0, 0, width, height).data })
    atlasAlpha().then(atlas => {
      if (gone) return
      const ranked = rankSources(playback, points, (x, y) => atlas.data[(y * atlas.width + x) * 4 + 3] ?? 0, atlas)
      setSources(ranked)
      setFrom(old => (old && ranked.some(source => source.layer === old) ? old : ranked[0]?.layer ?? null))
    }, onError)
    return () => { gone = true }
    // The atlas reader and the error handler need not run it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [painted, playback])

  const mounts = mountsFor(kind, playback)
  // Pixels join a piece by its id or a coarse class (§4.6), not a layer of a package split the old way.
  const joinable = rows.filter(row => !row.holdsSkin && (row.target.includes(':') || row.target === row.role))

  const make = async () => {
    const canvas = mask.current
    if (!canvas || !from) return
    setWorking(true)
    try {
      const cut = await cutMask(canvas)
      if (!cut) return
      const { image, left, top } = await host.keepPicture(cut.png)
      if (!alive.current) return
      const x = cut.x + left
      const y = cut.y + top
      if (into === 'new') {
        const worn = mounts.includes(mount) ? mount : defaultMount(kind, playback)
        const target = newPieceId(kind, worn ?? 'torso', playback, taken, 'split')
        onDone({ target, label: label.trim() || copy.addedKinds[kind], from, mask: image.hash, x, y, ...(worn ? { mount: worn } : {}) })
      } else {
        onDone({ target: into, from, mask: image.hash, x, y })
      }
    } catch (error) {
      onError(error)
    } finally {
      setWorking(false)
    }
  }

  return (
    <section className="brush-panel">
      <h3>{copy.brush}</h3>
      <p className="hint">{copy.brushHow}</p>
      <div className="row">
        <label>
          {copy.brushSize}
          <input type="range" min={2} max={80} value={tool.radius} onChange={event => onTool({ ...tool, radius: Number(event.target.value) })} />
        </label>
        <label>
          <input type="checkbox" checked={tool.erase} onChange={event => onTool({ ...tool, erase: event.target.checked })} />
          {copy.eraser}
        </label>
      </div>
      {sources.length > 0 && (
        <label>
          {copy.takenFrom}
          <select value={from ?? ''} onChange={event => setFrom(event.target.value)}>
            {sources.map(source => <option key={source.layer} value={source.layer}>{copy.sourceName(source.role, source.layer)}</option>)}
          </select>
        </label>
      )}
      {painted > 0 && sources.length === 0 && <p className="hint">{copy.nothingUnder}</p>}
      <label>
        {copy.becomes}
        <select value={into} onChange={event => setInto(event.target.value)}>
          <option value="new">{copy.newPiece}</option>
          {joinable.map(row => <option key={row.target} value={row.target}>{copy.joins(row.label ?? copy.roles[row.role])}</option>)}
        </select>
      </label>
      {into === 'new' && (
        <>
          <input value={label} maxLength={64} placeholder={copy.addedKinds[kind]} aria-label={copy.pieceName} onChange={event => setLabel(event.target.value)} />
          <label>
            {copy.kind}
            <select
              value={kind}
              onChange={event => {
                const next = event.target.value as AddedClass
                setKind(next)
                setMount(old => (mountsFor(next, playback).includes(old) ? old : defaultMount(next, playback) ?? ''))
              }}
            >
              {ADDED_CLASSES.map(each => <option key={each} value={each}>{copy.addedKinds[each]}</option>)}
            </select>
          </label>
          <label>
            {copy.wornOn}
            <select value={mount} onChange={event => setMount(event.target.value)}>
              {mounts.map(each => <option key={each} value={each}>{copy.mounts[each] ?? each}</option>)}
            </select>
          </label>
        </>
      )}
      <div className="row">
        <button type="button" className="primary" disabled={working || !from || (into === 'new' && mounts.length === 0)} onClick={make}>{copy.brushMake}</button>
        <button
          type="button"
          disabled={working}
          onClick={() => {
            mask.current?.getContext('2d')!.clearRect(0, 0, mask.current.width, mask.current.height)
            setSources([])
            setFrom(null)
          }}
        >
          {copy.brushClear}
        </button>
        <button type="button" disabled={working} onClick={onCancel}>{copy.brushCancel}</button>
      </div>
    </section>
  )
}
