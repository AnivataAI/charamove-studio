// Everything that can be changed of a piece added: where it is and how large, its motion, what it is in
// front of, what it is worn on and what kind of piece it is.

import type { Added, AddedClass, Playback } from './edits'
import type { Reference } from './PlaceSelect'
import type { Shape } from './shape'
import { Button, Field, Link, NumberInput, Select, Slider } from './controls'
import { copy } from './copy'
import { ADDED_CLASSES, addedRow, classOf, defaultMount, MAX_COORDINATE, mountsFor, mountTarget, moved, newPieceId } from './edits'
import { isStill } from './boundSteps'
import { AddedMotion } from './MotionField'
import { PlaceSelect } from './PlaceSelect'
import { isPlain, SCALE, shapeOf } from './shape'
import { TitleInput } from './TitleInput'

export function AddedEditor({ piece, playback, others, references, asked, unseen, onRaise, onChange, onShape, onDrop, onError }: {
  piece: Added
  /** The package the edits are made on. */
  playback: Playback
  others: readonly Added[]
  references: readonly Reference[]
  /** The shape asked for and not drawn yet. */
  asked: Shape | undefined
  /** Why it is not to be seen now (./worn.ts). */
  unseen: 'flat' | 'below' | 'away' | null
  /** Raises the hand it is worn on. */
  onRaise: () => void
  /** `key`: which control it came from. */
  onChange: (next: Added, key?: string) => void
  /** Draws its picture again, larger, turned or mirrored. */
  onShape: (shape: Shape, key?: string) => void
  onDrop: () => void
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
  const shape = asked ?? shapeOf(piece)
  const ask = (change: Partial<Shape>, key?: string) => onShape({ ...shape, ...change }, key)
  return (
    <div className="editor panel-body" role="group" aria-label={piece.label}>
      <header>
        <TitleInput
          value={piece.label}
          placeholder={copy.addedName}
          onChange={label => onChange({ ...piece, label }, 'label')}
          onLeave={() => { if (!piece.label.trim()) onChange({ ...piece, label: copy.addedName }, 'label') }}
        />
        <Button command="remove" onClick={onDrop}>{copy.dropAdded}</Button>
      </header>
      {unseen && (
        <div className="note with-button">
          <span>{copy.unseen[unseen]}</span>
          {unseen === 'below' && <Button onClick={onRaise}>{copy.raise}</Button>}
        </div>
      )}
      <Field name={copy.position} icon="place" aside={!isPlain(shape) && <Link onClick={() => ask({ scale: 100, turn: 0, flip: false })}>{copy.resetShape}</Link>}>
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
        <div>
          <Slider name={copy.scale} min={SCALE.min} max={SCALE.max} value={shape.scale} onChange={scale => ask({ scale }, 'scale')} />
          <Slider name={copy.rotate} min={-180} max={180} middle value={shape.turn} onChange={turn => ask({ turn }, 'turn')} />
        </div>
        <label className="labelled">
          <input type="checkbox" className="check" checked={shape.flip} onChange={event => ask({ flip: event.target.checked })} />
          <span>{copy.flip}</span>
        </label>
      </Field>
      <AddedMotion row={{ ...addedRow(piece), motion: undefined }} motion={piece.motion} onChange={(motion, key) => onChange({ ...piece, motion, boneless: isStill({ motion }) || undefined }, key)} />
      <Field name={copy.place} icon="order" inline>
        <PlaceSelect place={piece.place} references={stack} onChange={place => { if (place) onChange({ ...piece, place }) }} />
      </Field>
      <Field name={copy.wornOn} icon="worn" inline>
        <Select name={copy.wornOn} value={piece.mount} onChange={value => withKind(kind, value)}>
          {[...new Set([...mountsFor(kind, playback), piece.mount])].map(mount => <option key={mount} value={mount}>{copy.mounts[mount] ?? mount}</option>)}
        </Select>
      </Field>
      <Field name={copy.kind} icon="kind" inline>
        <Select name={copy.kind} value={kind} onChange={value => withKind(value as AddedClass)}>
          {ADDED_CLASSES.map(each => <option key={each} value={each}>{copy.addedKinds[each]}</option>)}
        </Select>
      </Field>
    </div>
  )
}
