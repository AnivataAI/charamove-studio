// Pieces added to a figure: from a picture, or taken from another figure, then named, worn on a
// place, moved, stacked and given a motion. Each is one `add` step (docs/edit-record.md §4.5).

import type { Added, AddedClass, Playback } from './edits'
import type { Figure, StudioHost } from './host'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useState } from 'react'
import { useAlive } from './alive'
import { copy } from './copy'
import { ADDED_CLASSES, addedRow, classOf, defaultMount, mountsFor, mountTarget, moved, newPieceId, pieceRows, sitsOnHead } from './edits'
import { current } from './host'
import { MotionField } from './MotionField'
import { shiftBetween } from './skeleton'

interface Props {
  host: StudioHost
  /** The package the edits are made on. */
  playback: Playback
  figures: Figure[]
  added: Added[]
  /** What a piece may be stacked over or under: targets and their names. */
  references: { target: string, name: string }[]
  busy: boolean
  /** Told while a picture or a piece is being fetched. */
  onBusy: (busy: boolean) => void
  onChange: (added: Added[]) => void
  /** A picture's size, learnt once it is shown: not part of the record, so not a change. */
  onSize: (target: string, width: number, height: number) => void
  onError: (error: unknown) => void
}

export function AddedPieces({ host, playback, figures, added, references, busy, onBusy, onChange, onSize, onError }: Props) {
  const [taking, setTaking] = useState(false)
  /** False once another figure is open: what was being fetched for this one is dropped. */
  const alive = useAlive()
  const width = (playback as { pixelCanvas?: { width: number } }).pixelCanvas?.width ?? 1000
  const height = (playback as { pixelCanvas?: { height: number } }).pixelCanvas?.height ?? 1000

  /** A new piece from a kept picture, worn where its class is worn unless `wanted` fits. */
  const place = (image: { hash: string, width: number, height: number }, x: number, y: number, kind: AddedClass, label: string, wanted?: string | null, motion: Added['motion'] = null) => {
    const fits = mountsFor(kind, playback)
    const mount = wanted && fits.includes(wanted) ? wanted : defaultMount(kind, playback)
    if (!mount) throw new Error(copy.noMount)
    const piece: Added = {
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
    onChange([...added, piece])
  }

  const fromPicture = async () => {
    const path = await open({ multiple: false, filters: [{ name: copy.picture, extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (typeof path !== 'string') return
    onBusy(true)
    try {
      const { image } = await host.importImage(path)
      if (!alive.current) return
      // In the middle, a third of the way down: about where the head is.
      place(image, width / 2 - image.width / 2, height / 3 - image.height / 2, 'objects', '')
    } catch (error) {
      onError(error)
    } finally {
      onBusy(false)
    }
  }

  return (
    <section className="added">
      <h3>{copy.addPiece}</h3>
      <div className="row">
        <button type="button" disabled={busy} onClick={fromPicture}>{copy.fromPicture}</button>
        <button type="button" disabled={busy} onClick={() => setTaking(!taking)}>{copy.fromFigure}</button>
      </div>
      {taking && (
        <TakeFrom
          host={host}
          figures={figures}
          busy={busy}
          onTake={async (figure, target, name) => {
            onBusy(true)
            try {
              const [taken, manifest] = await Promise.all([host.takePiece(current(figure), target), host.manifest(current(figure))])
              if (!alive.current) return
              const kind = (ADDED_CLASSES as readonly string[]).includes(taken.role) ? taken.role as AddedClass : 'objects'
              // It was drawn for that figure's canvas (docs/edit-record.md §4.8), its motion's anchor too.
              const [dx, dy] = shiftBetween(manifest.anime25dPlayback as Playback, playback, sitsOnHead(taken.role, taken.mount))
              const motion = taken.motion && { ...taken.motion, anchor: [taken.motion.anchor[0] + dx, taken.motion.anchor[1] + dy] as [number, number] }
              place(taken.image, taken.x + dx, taken.y + dy, kind, taken.label ?? name, taken.mount, motion)
              setTaking(false)
            } catch (error) {
              onError(error)
            } finally {
              onBusy(false)
            }
          }}
        />
      )}
      {added.map((piece, index) => (
        <AddedEditor
          key={piece.target}
          host={host}
          piece={piece}
          playback={playback}
          others={added.filter((_, other) => other !== index)}
          references={references}
          onChange={next => onChange(added.map((each, other) => (other === index ? next : each)))}
          onSize={(width, height) => onSize(piece.target, width, height)}
          onDrop={() => onChange(added.filter((_, other) => other !== index))}
          onError={onError}
        />
      ))}
      {added.length > 0 && <p className="hint">{copy.dragHint}</p>}
    </section>
  )
}

/** Picks a piece of a figure in the library to take. */
function TakeFrom({ host, figures, busy, onTake }: {
  host: StudioHost
  figures: Figure[]
  busy: boolean
  onTake: (figure: Figure, target: string, name: string) => void
}) {
  const [key, setKey] = useState(figures[0]?.key ?? '')
  const [rows, setRows] = useState<{ target: string, name: string }[]>([])
  const figure = figures.find(each => each.key === key)

  useEffect(() => {
    if (!figure) return
    let gone = false
    host.manifest(current(figure)).then(manifest => {
      if (gone) return
      const found = pieceRows(manifest.anime25dPlayback as Playback).filter(row => !row.holdsSkin)
      setRows(found.map(row => ({ target: row.target, name: row.label ?? `${copy.roles[row.role]}${row.ordinal ? ` ${row.ordinal}` : ''}` })))
    }, () => setRows([]))
    return () => { gone = true }
  }, [host, figure])

  return (
    <div className="take-from">
      <select value={key} onChange={event => setKey(event.target.value)} aria-label={copy.pickFigure}>
        {figures.map(each => <option key={each.key} value={each.key}>{each.name}</option>)}
      </select>
      <ul>
        {rows.map(row => (
          <li key={row.target}>
            <button type="button" className="link" disabled={busy} onClick={() => figure && onTake(figure, row.target, row.name)}>{row.name}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function AddedEditor({ host, piece, playback, others, references, onChange, onSize, onDrop, onError }: {
  host: StudioHost
  piece: Added
  playback: Playback
  others: Added[]
  references: { target: string, name: string }[]
  onChange: (next: Added) => void
  onSize: (width: number, height: number) => void
  onDrop: () => void
  onError: (error: unknown) => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const kind = classOf(piece.target)

  useEffect(() => {
    let made: string | null = null
    let gone = false
    host.imageUrl(piece.image).then(found => {
      if (gone) URL.revokeObjectURL(found)
      else setUrl((made = found))
    }, () => {})
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [host, piece.image])

  const withKind = (next: AddedClass, mount = piece.mount) => {
    const fits = mountsFor(next, playback)
    const worn = fits.includes(mount) ? mount : defaultMount(next, playback)
    // A kind this figure has nowhere to wear is not taken: the step would be refused.
    if (!worn) return onError(new Error(copy.noMount))
    onChange({ ...piece, mount: worn, target: newPieceId(next, worn, playback, others) })
  }
  const move = (dx: number, dy: number) => onChange(moved(piece, dx, dy))
  const place = 'above' in piece.place ? `above:${piece.place.above}` : `below:${piece.place.below}`
  const refName = new Map(references.map(reference => [reference.target, reference.name]))
  const mountEntries = mountsFor(kind, playback).flatMap(mount => {
    const target = mountTarget(mount, playback)
    return target ? [{ target, name: refName.get(target) ?? copy.mounts[mount] ?? copy.mounts[mount.split('@')[0]] ?? target }] : []
  })
  const stack = [...mountEntries, ...references]
    .filter((each, at, all) => all.findIndex(other => other.target === each.target) === at)

  return (
    <div className="piece-editor added-piece">
      <div className="row">
        {url && (
          <img
            src={url}
            alt=""
            className="thumb"
            onLoad={event => {
              const { naturalWidth, naturalHeight } = event.currentTarget
              if (piece.width !== naturalWidth || piece.height !== naturalHeight) onSize(naturalWidth, naturalHeight)
            }}
          />
        )}
        <input
          value={piece.label}
          maxLength={64}
          aria-label={copy.pieceName}
          onChange={event => onChange({ ...piece, label: event.target.value })}
          onBlur={() => { if (!piece.label.trim()) onChange({ ...piece, label: copy.addedName }) }}
        />
        <button type="button" className="link" onClick={onDrop}>{copy.dropAdded}</button>
      </div>
      <label>
        {copy.kind}
        <select value={kind} onChange={event => withKind(event.target.value as AddedClass)}>
          {ADDED_CLASSES.map(each => <option key={each} value={each}>{copy.addedKinds[each]}</option>)}
        </select>
      </label>
      <label>
        {copy.wornOn}
        <select value={piece.mount} onChange={event => withKind(kind, event.target.value)}>
          {[...new Set([...mountsFor(kind, playback), piece.mount])].map(mount => <option key={mount} value={mount}>{copy.mounts[mount] ?? mount}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>{copy.position}</legend>
        <div className="row nudge">
          <button type="button" onClick={() => move(-10, 0)} aria-label={copy.left}>←</button>
          <button type="button" onClick={() => move(0, -10)} aria-label={copy.up}>↑</button>
          <button type="button" onClick={() => move(0, 10)} aria-label={copy.down}>↓</button>
          <button type="button" onClick={() => move(10, 0)} aria-label={copy.right}>→</button>
          <input type="number" value={piece.x} aria-label="x" onChange={event => onChange(moved(piece, Number(event.target.value) - piece.x, 0))} />
          <input type="number" value={piece.y} aria-label="y" onChange={event => onChange(moved(piece, 0, Number(event.target.value) - piece.y))} />
        </div>
      </fieldset>
      <label>
        {copy.place}
        <select
          value={place}
          onChange={event => {
            const [side, target] = [event.target.value.slice(0, 5), event.target.value.slice(6)]
            onChange({ ...piece, place: side === 'above' ? { above: target } : { below: target } })
          }}
        >
          {stack.map(reference => (
            <optgroup key={reference.target} label={reference.name}>
              <option value={`above:${reference.target}`}>{copy.above(reference.name)}</option>
              <option value={`below:${reference.target}`}>{copy.below(reference.name)}</option>
            </optgroup>
          ))}
        </select>
      </label>
      <MotionField
        row={{ ...addedRow(piece), motion: undefined }}
        motion={piece.motion ?? null}
        onChange={motion => onChange({ ...piece, motion: motion ?? null })}
      />
    </div>
  )
}
