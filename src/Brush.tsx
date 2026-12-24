// The ownership brush (docs/edit-record.md §4.6): paint over the figure what the import put in the
// wrong layer (a brooch left in the blouse, a clip in the fringe), say what it is, and it becomes a
// piece of its own, or joins a piece the figure has. Each is one `assign` step.

import type { AddedClass, Assigned, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import type { Source } from './ownership'
import type { Stroke } from './strokes'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAlive } from './alive'
import { Button, Field, Link, Segments, Select, Slider } from './controls'
import { copy } from './copy'
import { ADDED_CLASSES, defaultMount, mountsFor, newPieceId } from './edits'
import { KeptPicture } from './KeptPicture'
import { rowName } from './names'
import { paintedPoints, rankSources } from './ownership'
import { cutMask, drawStroke, drawStrokes, maskOf } from './strokes'

export interface BrushTool {
  radius: number
  erase: boolean
}

export const RADIUS = { min: 2, max: 80 }

/** The package canvas's size (`exact`), and in whole pixels (the mask's). */
export function maskSize(playback: Playback): { width: number, height: number, exact: { width: number, height: number } } {
  const canvas = (playback as { pixelCanvas?: { width: number, height: number } }).pixelCanvas
  const exact = { width: canvas?.width ?? 1, height: canvas?.height ?? 1 }
  return { width: Math.ceil(exact.width), height: Math.ceil(exact.height), exact }
}

/** What is painted, over the figure (one mask pixel to one package canvas pixel), and the brush under the pointer. */
export function BrushOverlay({ size, tool, strokes, onStroke }: {
  size: ReturnType<typeof maskSize>
  tool: BrushTool
  strokes: readonly Stroke[]
  onStroke: (stroke: Stroke) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  /** The stroke being painted. */
  const live = useRef<{ radius: number, erase: boolean, points: [number, number][] } | null>(null)
  const [ring, setRing] = useState<{ left: number, top: number, wide: number } | null>(null)

  // Also after an undo: drawn again from the strokes left.
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context) drawStrokes(context, strokes)
  }, [strokes, size.width, size.height])

  const pointAt = (event: { clientX: number, clientY: number }): [number, number] => {
    const rect = canvas.current!.getBoundingClientRect()
    return [(event.clientX - rect.left) * size.width / rect.width, (event.clientY - rect.top) * size.height / rect.height]
  }
  const paint = (event: { clientX: number, clientY: number }) => {
    const stroke = live.current
    const context = canvas.current?.getContext('2d')
    if (!stroke || !context) return
    stroke.points.push(pointAt(event))
    drawStroke(context, stroke, stroke.points.length - 1)
  }
  const follow = (event: { clientX: number, clientY: number }) => {
    const rect = canvas.current!.getBoundingClientRect()
    setRing({ left: event.clientX - rect.left, top: event.clientY - rect.top, wide: 2 * tool.radius * rect.width / size.width })
  }

  return (
    <>
      <canvas
        ref={canvas}
        className="brush-mask"
        width={size.width}
        height={size.height}
        // One mask pixel to one canvas pixel: its whole last column and row run past the canvas's edge.
        style={{ width: `${100 * size.width / size.exact.width}%`, height: `${100 * size.height / size.exact.height}%` }}
        onPointerDown={event => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          live.current = { ...tool, points: [] }
          paint(event)
        }}
        onPointerMove={event => {
          follow(event)
          paint(event)
        }}
        onPointerUp={() => {
          const stroke = live.current
          live.current = null
          if (stroke) onStroke(stroke)
        }}
        onPointerLeave={() => setRing(null)}
        onPointerCancel={() => {
          live.current = null
          const context = canvas.current?.getContext('2d')
          if (context) drawStrokes(context, strokes)
        }}
      />
      {ring && <i className="brush-ring" style={{ left: ring.left, top: ring.top, width: ring.wide, height: ring.wide }} />}
    </>
  )
}

/** The atlas's pixels, read once, to tell which layer draws what was painted. */
function useAtlasPixels(atlasUrl: string) {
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
export function BrushPanel({ host, playback, atlasUrl, rows, assigned, taken, strokes, tool, make, onTool, onMade, onClear, onCancel, onDrop, onBusy, onError }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  rows: readonly PieceRow[]
  /** What was split off so far. */
  assigned: readonly Assigned[]
  /** Piece ids already made (added or moved into), not to be made again. */
  taken: readonly { target: string }[]
  strokes: readonly Stroke[]
  tool: BrushTool
  /** Set to what Return does here. */
  make: { current: (() => void) | null }
  onTool: (tool: BrushTool) => void
  onMade: (assigned: Assigned) => void
  onClear: () => void
  onCancel: () => void
  onDrop: (index: number) => void
  onBusy: (busy: boolean) => void
  onError: (error: unknown) => void
}) {
  const atlasPixels = useAtlasPixels(atlasUrl)
  const [sources, setSources] = useState<Source[] | null>(null)
  const [from, setFrom] = useState<string | null>(null)
  const [into, setInto] = useState<'new' | string>('new')
  const [kind, setKind] = useState<AddedClass>('objects')
  const [label, setLabel] = useState('')
  const [mount, setMount] = useState(() => defaultMount('objects', playback) ?? '')
  const [working, setWorking] = useState(false)
  /** False once the panel is gone (the figure changed while a mask was being kept). */
  const alive = useAlive()

  useEffect(() => {
    if (strokes.length === 0) {
      setSources(null)
      setFrom(null)
      return
    }
    let gone = false
    const points = paintedPoints(maskOf(strokes, maskSize(playback)))
    atlasPixels().then(atlas => {
      if (gone) return
      const ranked = rankSources(playback, points, (x, y) => atlas.data[(y * atlas.width + x) * 4 + 3] ?? 0, atlas)
      setSources(ranked)
      setFrom(old => (old && ranked.some(source => source.layer === old) ? old : ranked[0]?.layer ?? null))
    }, onError)
    return () => { gone = true }
    // The atlas reader and the error handler need not run it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, playback])

  const mounts = mountsFor(kind, playback)
  // Pixels join a piece by its id or a coarse class (§4.6), not a layer of a package split the old way.
  const joinable = rows.filter(row => !row.holdsSkin && (row.target.includes(':') || row.target === row.role))
  const ready = !working && from !== null && (into !== 'new' || mounts.length > 0)

  const split = useCallback(async () => {
    if (!ready || !from) return
    setWorking(true)
    onBusy(true)
    try {
      const cut = await cutMask(maskOf(strokes, maskSize(playback)))
      if (!cut) return
      const { image, left, top } = await host.keepPicture(cut.png)
      if (!alive.current) return
      const at = { from, mask: image.hash, x: cut.x + left, y: cut.y + top }
      if (into === 'new') {
        const worn = mounts.includes(mount) ? mount : defaultMount(kind, playback)
        onMade({ target: newPieceId(kind, worn ?? 'torso', playback, taken, 'split'), label: label.trim() || copy.addedKinds[kind], ...at, ...(worn ? { mount: worn } : {}) })
      } else {
        onMade({ target: into, ...at })
      }
      // The next one starts afresh.
      setLabel('')
      setInto('new')
    } catch (error) {
      onError(error)
    } finally {
      setWorking(false)
      onBusy(false)
    }
  }, [ready, from, strokes, playback, host, alive, into, mounts, mount, kind, taken, label, onMade, onBusy, onError])

  useEffect(() => {
    make.current = ready ? split : null
    return () => { make.current = null }
  }, [make, ready, split])

  return (
    <>
      <header><h2>{copy.brush}</h2></header>
      <div className="panel-body">
        <div className="field">
          <Segments name={copy.stroke} value={tool.erase ? 'erase' : 'paint'} choices={[{ value: 'paint', name: copy.paint }, { value: 'erase', name: copy.erase }]} onPick={value => onTool({ ...tool, erase: value === 'erase' })} />
          <Slider name={copy.size} {...RADIUS} value={tool.radius} onChange={radius => onTool({ ...tool, radius })} />
        </div>
        {sources === null && <p className="hint">{copy.brushHow}</p>}
        {sources?.length === 0 && <p className="note">{copy.nothingUnder}</p>}
        {sources && sources.length > 0 && (
          <div className="lines">
            <Field name={copy.takenFrom} inline>
              <Select name={copy.takenFrom} value={from ?? ''} onChange={setFrom}>
                {sources.map((source, index) => <option key={source.layer} value={source.layer}>{index === 0 ? copy.takenMost(copy.sourceName(source.role, source.layer)) : copy.sourceName(source.role, source.layer)}</option>)}
              </Select>
            </Field>
            <Field name={copy.becomes} inline>
              <Select name={copy.becomes} value={into} onChange={setInto}>
                <option value="new">{copy.newPiece}</option>
                {joinable.map(row => <option key={row.target} value={row.target}>{copy.joins(rowName(row))}</option>)}
              </Select>
            </Field>
            {into === 'new' && (
              <>
                <Field name={copy.pieceName} inline>
                  <input className="input" value={label} maxLength={64} placeholder={copy.addedKinds[kind]} aria-label={copy.pieceName} onChange={event => setLabel(event.target.value)} />
                </Field>
                <Field name={copy.kind} inline>
                  <Select
                    name={copy.kind}
                    value={kind}
                    onChange={value => {
                      const next = value as AddedClass
                      setKind(next)
                      setMount(old => (mountsFor(next, playback).includes(old) ? old : defaultMount(next, playback) ?? ''))
                    }}
                  >
                    {ADDED_CLASSES.map(each => <option key={each} value={each}>{copy.addedKinds[each]}</option>)}
                  </Select>
                </Field>
                {mounts.length === 0
                  ? <p className="hint">{copy.noMount}</p>
                  : (
                      <Field name={copy.wornOn} inline>
                        <Select name={copy.wornOn} value={mount} onChange={setMount}>
                          {mounts.map(each => <option key={each} value={each}>{copy.mounts[each] ?? each}</option>)}
                        </Select>
                      </Field>
                    )}
              </>
            )}
          </div>
        )}
        {assigned.length > 0 && (
          <>
            <hr />
            <Field name={copy.assignedTitle}>
              <ul>
                {assigned.map((each, index) => (
                  <li key={`${each.target}:${each.mask}`} className="row">
                    <span className="picture"><KeptPicture host={host} image={each.mask} /></span>
                    <span className="name">{each.label ?? joinedName(rows, each.target)}</span>
                    <Link onClick={() => onDrop(index)}>{copy.dropAssigned}</Link>
                  </li>
                ))}
              </ul>
            </Field>
          </>
        )}
      </div>
      <footer>
        <Button quiet disabled={working} onClick={onCancel}>{copy.brushCancel}</Button>
        <Button disabled={working || strokes.length === 0} onClick={onClear}>{copy.brushClear}</Button>
        <Button main wide enter busy={working} disabled={!ready} onClick={split}>{copy.brushMake}</Button>
      </footer>
    </>
  )
}

/** The name of the piece pixels were moved into. */
function joinedName(rows: readonly PieceRow[], target: string): string {
  const row = rows.find(each => each.target === target)
  return row ? rowName(row) : target
}
