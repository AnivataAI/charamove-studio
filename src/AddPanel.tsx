// Adding pieces to a figure: taken from another figure, or from a picture, then named, worn on a
// place, moved, stacked and given a motion. Each is one `add` step (docs/edit-record.md §4.5).

import type { Added, AddedClass, Playback } from './edits'
import type { Figure, KeptImage, StudioHost, Taken } from './host'
import type { Shape } from './shape'
import { useEffect, useRef, useState } from 'react'
import { Button, Field, Link, NumberInput, Segments, Select, Slider } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { ADDED_CLASSES, addedRow, classOf, defaultMount, MAX_COORDINATE, mountsFor, mountTarget, moved, newPieceId, pieceRows, sitsOnHead } from './edits'
import { current } from './host'
import { KeptPicture } from './KeptPicture'
import { AddedMotion, Springs } from './MotionField'
import { rowName } from './names'
import { PlaceOptions, placeOf, placeValue } from './PickPanel'
import { PieceThumb } from './PieceThumb'
import { isPlain, SCALE, shapeOf } from './shape'
import { shiftBetween } from './skeleton'

/** The kinds of picture a piece can be made from. */
export const PICTURES = ['png', 'jpg', 'jpeg', 'webp']

/** A new piece from a kept picture, worn where its class is worn unless `wanted` fits. */
function newPiece(playback: Playback, added: readonly Added[], image: KeptImage, x: number, y: number, kind: AddedClass, label: string, wanted: string | null, motion: Added['motion']): Added {
  const mount = wanted && mountsFor(kind, playback).includes(wanted) ? wanted : defaultMount(kind, playback)
  if (!mount) throw new Error(copy.noMount)
  return {
    target: newPieceId(kind, mount, playback, added),
    label: label.trim() || copy.addedName,
    image: image.hash,
    width: image.width,
    height: image.height,
    x: Math.round(x),
    y: Math.round(y),
    mount,
    place: { above: mountTarget(mount, playback) ?? mount },
    motion,
  }
}

/** A piece from a picture just taken in: in the middle, a third of the way down, about where the head is. */
export function pieceFromPicture(playback: Playback, added: readonly Added[], image: KeptImage): Added {
  const { width = 1000, height = 1000 } = (playback as { pixelCanvas?: { width: number, height: number } }).pixelCanvas ?? {}
  return newPiece(playback, added, image, width / 2 - image.width / 2, height / 3 - image.height / 2, 'objects', '', null, null)
}

/** A piece taken out of another figure, moved to sit on this one as it did there (docs/edit-record.md §4.8), its motion's anchor too. */
export function pieceFromFigure(playback: Playback, added: readonly Added[], from: Playback, taken: Taken, name: string): Added {
  const kind = (ADDED_CLASSES as readonly string[]).includes(taken.role) ? taken.role as AddedClass : 'objects'
  const [dx, dy] = shiftBetween(from, playback, sitsOnHead(taken.role, taken.mount))
  const motion = taken.motion && { ...taken.motion, anchor: [taken.motion.anchor[0] + dx, taken.motion.anchor[1] + dy] as [number, number] }
  return newPiece(playback, added, taken.image, taken.x + dx, taken.y + dy, kind, taken.label ?? name, taken.mount, motion)
}

export function AddPanel({ host, playback, figures, figure, added, chosen, references, onTake, onPicture, onChoose, onChange, onShape, onDrop, onSize, onError, onDone }: {
  host: StudioHost
  /** The package the edits are made on. */
  playback: Playback
  figures: Figure[]
  /** The figure open. */
  figure: Figure
  added: Added[]
  chosen: Added | null
  /** What a piece may be stacked over or under: targets and their names. */
  references: { target: string, name: string }[]
  onTake: (from: Figure, target: string, name: string) => void
  onPicture: () => void
  onChoose: (target: string) => void
  /** `was`: the piece's target before (a new kind gives it another); `key`: which control it came from. */
  onChange: (was: string, next: Added, key?: string) => void
  /** Draws a piece's picture again, larger, turned or mirrored; `key`: which control it came from. False when it cannot be. */
  onShape: (target: string, shape: Shape, key?: string) => Promise<boolean>
  onDrop: (target: string) => void
  /** A picture's size, learnt once it is shown: not part of the record, so not a change. */
  onSize: (image: string, width: number, height: number) => void
  onError: (error: unknown) => void
  onDone: () => void
}) {
  const [from, setFrom] = useState<'figure' | 'picture'>('figure')
  return (
    <>
      <header><div><h2>{copy.add}</h2></div><p className="hint">{copy.addHow}</p></header>
      <div className="panel-body">
        <Segments name={copy.addFrom} value={from} choices={[{ value: 'figure', name: copy.fromFigure }, { value: 'picture', name: copy.fromPicture }]} onPick={setFrom} />
        {from === 'figure'
          ? <TakeFrom host={host} figures={figures} figure={figure} onTake={onTake} onError={onError} />
          : (
              <div className="field">
                <p className="hint">{copy.pictureHow}</p>
                <Button onClick={onPicture}>{copy.pickPicture}</Button>
              </div>
            )}
        {added.length > 0 && (
          <>
            <hr />
            <Field name={copy.addedTitle}>
              <ul>
                {added.map(piece => (
                  <li key={piece.target} className={piece === chosen ? 'row chosen' : 'row'}>
                    <button type="button" className="take" aria-pressed={piece === chosen} onClick={() => onChoose(piece.target)}>
                      <span className="picture"><KeptPicture host={host} image={piece.image} onSize={(width, height) => { if (piece.width !== width || piece.height !== height) onSize(piece.image, width, height) }} /></span>
                      <span className="name">{piece.label}</span>
                    </button>
                    <Link onClick={() => onDrop(piece.target)}>{copy.dropAdded}</Link>
                  </li>
                ))}
              </ul>
            </Field>
          </>
        )}
        {chosen && (
          <AddedEditor
            key={added.indexOf(chosen)}
            piece={chosen}
            playback={playback}
            others={added.filter(piece => piece !== chosen)}
            references={references}
            onChange={(next, key) => onChange(chosen.target, next, key)}
            onShape={(shape, key) => onShape(chosen.target, shape, key)}
            onError={onError}
          />
        )}
      </div>
      <footer><Button main wide enter onClick={onDone}>{added.length > 0 ? copy.addDone : copy.done}</Button></footer>
    </>
  )
}

/** The pieces of a figure in the library, to take one from. */
function TakeFrom({ host, figures, figure, onTake, onError }: { host: StudioHost, figures: Figure[], figure: Figure, onTake: (from: Figure, target: string, name: string) => void, onError: (error: unknown) => void }) {
  // The others first: a piece is most often wanted from one of them.
  const choices = [...figures.filter(each => each.key !== figure.key), ...figures.filter(each => each.key === figure.key)]
  const [key, setKey] = useState(choices[0]?.key ?? '')
  const from = figures.find(each => each.key === key)
  const id = from && current(from)
  const [source, setSource] = useState<{ id: string, playback: Playback, atlasUrl: string, rows: ReturnType<typeof pieceRows> } | null>(null)
  const told = useRef(onError)
  told.current = onError

  useEffect(() => {
    if (!id) return
    let gone = false
    let made: string | null = null
    Promise.all([host.manifest(id), host.atlasUrl(id)]).then(([manifest, atlasUrl]) => {
      if (gone) return URL.revokeObjectURL(atlasUrl)
      made = atlasUrl
      const playback = manifest.anime25dPlayback as Playback
      setSource({ id, playback, atlasUrl, rows: pieceRows(playback).filter(row => !row.holdsSkin) })
    }, error => { if (!gone) told.current(error) })
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [host, id])

  const shown = source && source.id === id ? source : null
  return (
    <Field name={copy.pickFigure}>
      <Select name={copy.pickFigure} value={key} onChange={setKey}>
        {choices.map(each => <option key={each.key} value={each.key}>{each.name}</option>)}
      </Select>
      {shown && shown.rows.length === 0 && <p className="hint">{copy.nothingToTake}</p>}
      <div className="strips">
        {shown?.rows.map(row => (
          <button key={row.target} type="button" className="row" onClick={() => from && onTake(from, row.target, rowName(row))}>
            <span className="picture"><PieceThumb playback={shown.playback} atlasUrl={shown.atlasUrl} layers={row.layers} size={28} /></span>
            <span className="name">{rowName(row)}</span>
            <span className="add" aria-hidden><Icon name="add" /></span>
          </button>
        ))}
      </div>
    </Field>
  )
}

function AddedEditor({ piece, playback, others, references, onChange, onShape, onError }: {
  piece: Added
  playback: Playback
  others: Added[]
  references: { target: string, name: string }[]
  onChange: (next: Added, key?: string) => void
  onShape: (shape: Shape, key?: string) => Promise<boolean>
  onError: (error: unknown) => void
}) {
  const kind = classOf(piece.target)
  const withKind = (next: AddedClass, mount = piece.mount) => {
    const worn = mountsFor(next, playback).includes(mount) ? mount : defaultMount(next, playback)
    // A kind this figure has nowhere to wear is not taken: the step would be refused.
    if (!worn) return onError(new Error(copy.noMount))
    onChange({ ...piece, mount: worn, target: newPieceId(next, worn, playback, others) })
  }
  const names = new Map(references.map(reference => [reference.target, reference.name]))
  const mounts = mountsFor(kind, playback).flatMap(mount => {
    const target = mountTarget(mount, playback)
    return target ? [{ target, name: names.get(target) ?? copy.mounts[mount] ?? copy.mounts[mount.split('@')[0]] ?? target }] : []
  })
  const stack = [...mounts, ...references].filter((each, index, all) => all.findIndex(other => other.target === each.target) === index)
  return (
    <>
      <div className="pair">
        <Field name={copy.pieceName}>
          <input
            className="input"
            value={piece.label}
            maxLength={64}
            placeholder={copy.addedName}
            aria-label={copy.pieceName}
            onChange={event => onChange({ ...piece, label: event.target.value }, 'label')}
            onBlur={() => { if (!piece.label.trim()) onChange({ ...piece, label: copy.addedName }, 'label') }}
          />
        </Field>
        <Field name={copy.kind}>
          <Select name={copy.kind} value={kind} onChange={value => withKind(value as AddedClass)}>
            {ADDED_CLASSES.map(each => <option key={each} value={each}>{copy.addedKinds[each]}</option>)}
          </Select>
        </Field>
      </div>
      <div className="pair">
        <Field name={copy.wornOn}>
          <Select name={copy.wornOn} value={piece.mount} onChange={value => withKind(kind, value)}>
            {[...new Set([...mountsFor(kind, playback), piece.mount])].map(mount => <option key={mount} value={mount}>{copy.mounts[mount] ?? mount}</option>)}
          </Select>
        </Field>
        <AddedMotion row={{ ...addedRow(piece), motion: undefined }} motion={piece.motion} onChange={motion => onChange({ ...piece, motion }, 'motion')} />
      </div>
      {piece.motion && piece.motion.motion !== 'rigid' && <div className="field"><Springs motion={piece.motion} onChange={motion => onChange({ ...piece, motion }, 'motion')} /></div>}
      <Field name={copy.place}>
        <Select name={copy.place} value={placeValue(piece.place)} onChange={value => { const place = placeOf(value); if (place) onChange({ ...piece, place }) }}>
          <PlaceOptions references={stack} />
        </Select>
      </Field>
      <Field name={copy.position} aside={copy.positionUnit}>
        <div className="pair">
          {(['x', 'y'] as const).map(axis => (
            <label key={axis} className="axis">
              <span>{axis.toUpperCase()}</span>
              <NumberInput
                name={`${copy.position} ${axis.toUpperCase()}`}
                className="input"
                value={piece[axis]}
                min={-MAX_COORDINATE}
                max={MAX_COORDINATE}
                onChange={value => onChange(axis === 'x' ? moved(piece, value - piece.x, 0) : moved(piece, 0, value - piece.y), 'move')}
              />
            </label>
          ))}
        </div>
      </Field>
      <ShapeField piece={piece} onShape={onShape} />
    </>
  )
}

/** How long (ms) a slider must rest before the picture is drawn again. */
const REST = 120

function ShapeField({ piece, onShape }: { piece: Added, onShape: (shape: Shape, key?: string) => Promise<boolean> }) {
  const drawn = shapeOf(piece)
  /** What the sliders say until the picture is drawn so. */
  const [asked, setAsked] = useState<Shape | null>(null)
  const shape = asked ?? drawn
  /** Which control asked: a slider dragged is one step, another control another. */
  const by = useRef<string | undefined>(undefined)
  const ask = (change: Partial<Shape>, key?: string) => {
    by.current = key
    setAsked({ ...shape, ...change })
  }
  const latest = useRef(onShape)
  latest.current = onShape
  useEffect(() => {
    if (!asked) return
    const wait = setTimeout(() => {
      void latest.current(asked, by.current).then(done => { if (!done) setAsked(now => (now === asked ? null : now)) })
    }, REST)
    return () => clearTimeout(wait)
  }, [asked])
  // Drawn as asked: the piece itself says how it is again. A slider moved on meanwhile keeps its place.
  useEffect(() => {
    const now = shapeOf(piece)
    setAsked(asked => (asked && asked.scale === now.scale && asked.turn === now.turn && asked.flip === now.flip ? null : asked))
  }, [piece])
  return (
    <Field name={copy.shape} aside={!isPlain(shape) && <Link onClick={() => ask({ scale: 100, turn: 0, flip: false })}>{copy.reset}</Link>}>
      <Slider name={copy.scale} min={SCALE.min} max={SCALE.max} value={shape.scale} onChange={scale => ask({ scale }, 'scale')} />
      <Slider name={copy.rotate} min={-180} max={180} middle value={shape.turn} onChange={turn => ask({ turn }, 'turn')} />
      <label className="labelled">
        <input type="checkbox" className="check" checked={shape.flip} onChange={event => ask({ flip: event.target.checked })} />
        <span>{copy.flip}</span>
      </label>
    </Field>
  )
}
