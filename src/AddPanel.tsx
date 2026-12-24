// Adding pieces to a figure: taken from another figure, or from a picture. Each is one `add` step
// (docs/edit-record.md §4.5); once added it is changed like any other (./AddedEditor.tsx).

import type { Added, AddedClass, Playback } from './edits'
import type { Figure, KeptImage, StudioHost, Taken } from './host'
import { useEffect, useRef, useState } from 'react'
import { Button, Segments, Select } from './controls'
import { copy } from './copy'
import { nameOf } from './site'
import { Icon } from './Icon'
import { ADDED_CLASSES, defaultMount, mountsFor, mountTarget, newPieceId, pieceRows, sitsOnHead } from './edits'
import { current } from './host'
import { rowName } from './names'
import { PieceThumb } from './PieceThumb'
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

export function AddPanel({ host, figures, figure, onTake, onPicture, onError }: {
  host: StudioHost
  figures: Figure[]
  /** The figure open. */
  figure: Figure
  onTake: (from: Figure, target: string, name: string) => void
  onPicture: () => void
  onError: (error: unknown) => void
}) {
  const [from, setFrom] = useState<'figure' | 'picture'>('figure')
  return (
    <>
      <header><h2>{copy.add}</h2></header>
      <div className="panel-body">
        <Segments name={copy.addFrom} value={from} choices={[{ value: 'figure', name: copy.fromFigure }, { value: 'picture', name: copy.fromPicture }]} onPick={setFrom} />
        {from === 'figure'
          ? <TakeFrom host={host} figures={figures} figure={figure} onTake={onTake} onError={onError} />
          : (
              <div className="field">
                <Button onClick={onPicture}>{copy.pickPicture}</Button>
                <p className="hint">{copy.pictureHow}</p>
              </div>
            )}
      </div>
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
    <div className="field">
      <Select name={copy.pickFigure} value={key} onChange={setKey}>
        {choices.map(each => <option key={each.key} value={each.key}>{nameOf(each)}</option>)}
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
    </div>
  )
}
