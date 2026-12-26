// Two versions of a figure held against each other: both pictures, with a frame where they are not alike,
// and all that is otherwise, piece by piece; one of them pressed, both are looked at nearer there.

import type { Box, Difference } from './differences'
import type { Draft, PieceRow, Playback } from './edits'
import type { Figure, StudioHost } from './host'
import type { Held } from './looking'
import type { Side } from './VersionList'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Select } from './controls'
import { copy, language } from './copy'
import { aspectOf, namerOf, nameOf as differenceName, valuesOf } from './differenceWords'
import { around, changedBoxes, differencesBetween, layersAt, pointsAt } from './differences'
import { draftFrom, named, withSplit } from './edits'
import { shownIndex } from './host'
import { isAtRest } from './looking'
import { drawnBounds } from './ownership'
import { lookOf } from './pictures'
import { keepPortrait, portraitOf } from './portraits'
import { Sheet } from './Sheet'
import { nameOf, versionName } from './site'
import { drawFigure } from './still'
import { piecesOf, readOf, readVersion } from './versionRead'

/** One version as it is compared. */
interface Compared {
  side: Side
  /** The package drawn. */
  picture: HTMLCanvasElement
  playback: Playback
  atlasUrl: string
  /** The package its changes were made on, and they; null: that package is not to be had. */
  base: string
  rows: readonly PieceRow[] | null
  draft: Draft
}

/** How large two pictures are at most when they are held against each other, pixels. */
const HELD_AGAINST = 640

function pixelsOf(picture: HTMLCanvasElement, scale: number): ImageData {
  const small = new OffscreenCanvas(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale))).getContext('2d', { willReadFrequently: true })!
  small.imageSmoothingQuality = 'high'
  small.drawImage(picture, 0, 0, small.canvas.width, small.canvas.height)
  return small.getImageData(0, 0, small.canvas.width, small.canvas.height)
}

const scaled = ({ x, y, w, h }: Box, by: number): Box => ({ x: x * by, y: y * by, w: w * by, h: h * by })
/** `box` with `by` of its larger side more all round, and no smaller than `least`. */
function roomier(box: Box, by: number, least: number): Box {
  const more = Math.max(box.w, box.h) * by
  const [w, h] = [Math.max(least, box.w + 2 * more), Math.max(least, box.h + 2 * more)]
  return { x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - h / 2, w, h }
}

export function CompareSheet({ host, figure, held: heldNow, base, rows, dirty, first, made, onError, onClose }: {
  host: StudioHost
  figure: Figure
  /** How she is held on the stage: so she is drawn. */
  held: Held
  /** The package the figure open is changed on, and its pieces as they are called there. */
  base: string
  rows: readonly PieceRow[]
  dirty: boolean
  /** What is compared to begin with. */
  first: readonly [Side, Side]
  /** Makes the package of the draft and gives its id, and the draft it was made of. */
  made: () => Promise<{ id: string, draft: Draft }>
  onError: (error: unknown) => string
  onClose: () => void
}) {
  const [sides, setSides] = useState(first)
  /** Both are drawn alike, whatever is done with her behind the sheet. */
  const [held] = useState(heldNow)
  const [shown, setShown] = useState<(Compared | null)[]>([null, null])
  const [failed, setFailed] = useState<string | null>(null)
  /** The difference looked at nearer, by its place in the list. */
  const [near, setNear] = useState<number | null>(null)
  const kept = useRef(new Map<Side, Promise<Compared>>())
  /** The atlases read, let go with the sheet: where a piece is drawn is looked up in them. */
  const urls = useRef<string[]>([])
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      urls.current.splice(0).forEach(url => URL.revokeObjectURL(url))
    }
  }, [])

  const latest = useRef({ made, onError })
  latest.current = { made, onError }
  useEffect(() => {
    let current = true
    const read = async (side: Side): Promise<Compared> => {
      const drafted = side === 'draft' ? await latest.current.made() : null
      const id = drafted?.id ?? side
      const how = drafted ? null : await readVersion(host, figure.key, id, figure.site !== undefined)
      const [manifest, atlasUrl] = await Promise.all([host.manifest(id), host.atlasUrl(id).then(url => {
        if (gone.current) URL.revokeObjectURL(url)
        else urls.current.push(url)
        return url
      })])
      const playback = how?.playback ?? readOf(id, manifest.anime25dPlayback as Playback).playback
      const own = how && how.base !== base ? await piecesOf(host, figure.key, how.base) : rows
      const picture = await drawFigure(manifest, atlasUrl, held)
      if (how && isAtRest(held) && !portraitOf(id)) keepPortrait(id, picture)
      return { side, picture, playback, atlasUrl, base: how?.base ?? base, rows: own, draft: drafted?.draft ?? draftFrom(how?.record, own ?? []) }
    }
    setShown(shown => shown.map((one, index) => (one?.side === sides[index] ? one : null)))
    setFailed(null)
    setNear(null)
    sides.forEach((side, index) => {
      const reading = kept.current.get(side) ?? read(side)
      kept.current.set(side, reading)
      reading.then(one => {
        if (current) setShown(shown => shown.map((other, at) => (at === index ? one : other)))
      }, (error: unknown) => {
        kept.current.delete(side)
        if (current) setFailed(latest.current.onError(error))
      })
    })
    return () => { current = false }
    // The sheet lies over the figure: nothing else of it changes while it is open.
  }, [sides])

  const [a, b] = shown
  const alike = a !== null && b !== null && a.base === b.base
  const same = alike && a.rows !== null
  const { list, pieces, called } = useMemo(() => {
    // Called as the right one calls them.
    const pieces = same ? named(withSplit(withSplit(a.rows!, b.draft.assigned), a.draft.assigned), b.draft.changes) : []
    const list = same ? differencesBetween(a.draft, b.draft, pieces) : []
    return { list, pieces, called: namerOf(pieces, same ? [a.draft, b.draft] : []) }
  }, [a, b, same])
  /** Where each is on her, once that is found: around what is drawn there in both. */
  const [places, setPlaces] = useState<(Box | null)[]>([])
  useEffect(() => {
    setPlaces([])
    if (!same) return
    let current = true
    void Promise.all(list.map(async difference => {
      const looks = await Promise.all([a, b].map(async ({ playback, atlasUrl }) => {
        const layers = layersAt(difference, playback, pieces, held)
        return layers.length > 0 ? lookOf(playback, atlasUrl, layers) : null
      }))
      return around([...pointsAt(difference), ...looks.flatMap(look => (look ? [look.box] : []))])
    })).then(places => { if (current) setPlaces(places) }, () => {})
    return () => { current = false }
  }, [list])
  const { whole, frames } = useMemo(() => framed(a?.picture, b?.picture), [a, b])
  const at = near === null ? null : places[near]
  // Where a piece is painted, and what of it is moved from there as she is held.
  const place = at && (isAtRest(held) ? at : around([at, ...frames.filter(frame => frame.x < at.x + at.w && at.x < frame.x + frame.w && frame.y < at.y + at.h && at.y < frame.y + frame.h)]))
  const least = (a ?? b) ? Math.max((a ?? b)!.picture.width, (a ?? b)!.picture.height) / 8 : 0
  const view = place ? roomier(place, 0.35, least) : whole && roomier(whole, 0.03, 0)
  const boxes = place ? [place] : frames

  const choices: { side: Side, name: string }[] = [
    ...(dirty ? [{ side: 'draft' as const, name: copy.versionUnsaved }] : []),
    ...figure.versions.map((id, index) => ({ side: id, name: `${versionName(figure, index)}${index === shownIndex(figure) ? ` · ${figure.site ? copy.versionWorn : copy.versionNow}` : ''}` })).reverse(),
  ]
  const head = (index: 0 | 1) => (
    <Select name={index === 0 ? copy.compareLeft : copy.compareRight} value={sides[index]} onChange={side => setSides(index === 0 ? [side, sides[1]] : [sides[0], side])}>
      {choices.map(({ side, name }) => <option key={side} value={side} disabled={side === sides[1 - index]}>{name}</option>)}
    </Select>
  )
  const drawn = a !== null && b !== null
  return (
    <Sheet title={copy.compareTitle(nameOf(figure))} onClose={onClose}>
      <div className="compare">
        {([0, 1] as const).map(index => (
          <div key={index} className="compared">
            {head(index)}
            <Nearer picture={shown[index]?.picture ?? null} view={view ?? null} boxes={drawn ? boxes : []} waiting={failed === null} />
          </div>
        ))}
        <section className="differences" aria-label={copy.versionCompare}>
          <header>
            <h3>{!drawn ? '' : same && list.length > 0 ? copy.compareCount(list.length) : copy.versionCompare}</h3>
            {place && <Button quiet onClick={() => setNear(null)}>{copy.zoomWhole}</Button>}
          </header>
          {failed !== null && <p className="hint" role="alert">{failed}</p>}
          {drawn && list.length === 0 && <p className="hint">{!alike ? copy.comparePictures : !same ? copy.compareUnread : frames.length > 0 ? copy.compareSeen : copy.compareNone}</p>}
          <ul key={language}>
            {list.map((difference, index) => <Row key={index} difference={difference} rows={pieces} called={called} first={index === 0 || differenceName(list[index - 1], pieces, called) !== differenceName(difference, pieces, called)} chosen={near === index} onLook={places[index] ? () => setNear(near === index ? null : index) : undefined} />)}
          </ul>
        </section>
      </div>
    </Sheet>
  )
}

function Row({ difference, rows, called, first, chosen, onLook }: { difference: Difference, rows: readonly PieceRow[], called: (target: string) => string, first: boolean, chosen: boolean, onLook?: () => void }) {
  const [was, now] = valuesOf(difference, called)
  const said = (
    <>
      <span className="of">{aspectOf(difference)}</span>
      {[was, now].map((value, index) => (
        <span key={index} className={index === 0 ? 'was' : 'now'}>{value.colour && <i style={{ background: value.colour }} aria-hidden />}{value.text}</span>
      ))}
    </>
  )
  return (
    <li>
      {first && <b>{differenceName(difference, rows, called)}</b>}
      {onLook ? <button type="button" aria-pressed={chosen} title={copy.compareZoom} onClick={onLook}>{said}</button> : <div>{said}</div>}
    </li>
  )
}

/** Where she is in either picture, and where the two are not alike; pixels of the pictures. */
function framed(a: HTMLCanvasElement | undefined, b: HTMLCanvasElement | undefined): { whole: Box | null, frames: Box[] } {
  const pictures = [a, b].flatMap(picture => (picture ? [picture] : []))
  if (pictures.length === 0) return { whole: null, frames: [] }
  const scale = Math.min(1, HELD_AGAINST / Math.max(...pictures.flatMap(({ width, height }) => [width, height])))
  const small = pictures.map(picture => pixelsOf(picture, scale))
  const drawn = small.flatMap(pixels => drawnBounds(pixels) ?? [])
  if (drawn.length === 0) return { whole: null, frames: [] }
  const [left, top] = [Math.min(...drawn.map(({ left }) => left)), Math.min(...drawn.map(({ top }) => top))]
  const whole = scaled({ x: left, y: top, w: Math.max(...drawn.map(({ right }) => right)) - left, h: Math.max(...drawn.map(({ bottom }) => bottom)) - top }, 1 / scale)
  const [one, other] = small
  const alike = other && one.width === other.width && one.height === other.height
  return { whole, frames: alike ? changedBoxes(one.data, other.data, one.width, one.height).map(box => scaled(box, 1 / scale)) : [] }
}

/** `picture` with `view` of it as large as fits. */
function Nearer({ picture, view, boxes, waiting }: { picture: HTMLCanvasElement | null, view: Box | null, boxes: readonly Box[], waiting: boolean }) {
  const area = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const watch = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    watch.observe(area.current!)
    return () => watch.disconnect()
  }, [])
  const scale = view ? Math.min(size.width / view.w, size.height / view.h) : 0
  return (
    <div className="nearer" ref={area}>
      {!picture && waiting && <span className="hint" role="status"><span className="spin" aria-hidden />{copy.exportDrawing}</span>}
      {picture && view && (
        <div style={{ width: picture.width * scale, height: picture.height * scale, translate: `${size.width / 2 - (view.x + view.w / 2) * scale}px ${size.height / 2 - (view.y + view.h / 2) * scale}px` }}>
          <Drawn picture={picture} />
          {boxes.map((box, index) => (
            <i key={index} style={{ left: `calc(${100 * box.x / picture.width}% - 4px)`, top: `calc(${100 * box.y / picture.height}% - 4px)`, width: `calc(${100 * box.w / picture.width}% + 8px)`, height: `calc(${100 * box.h / picture.height}% + 8px)` }} />
          ))}
        </div>
      )}
    </div>
  )
}

/** The picture itself, as it was drawn. */
function Drawn({ picture }: { picture: HTMLCanvasElement }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => { box.current?.replaceChildren(picture) }, [picture])
  return <span ref={box} />
}
