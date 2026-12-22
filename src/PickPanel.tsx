// Changing the pieces a figure has: the list of them, and below it the one chosen.

import type { Added, Change, Draft, PieceRow, Playback } from './edits'
import type { Tool } from './Dock'
import type { StudioHost } from './host'
import type { Redraw } from './RedrawField'
import { useEffect, useMemo, useRef } from 'react'
import { Button, Caps, Field, HueSlider, Link, Select, Slider } from './controls'
import { TintField } from './TintField'
import { copy } from './copy'
import { NO_SHIFT, shownLayers } from './edits'
import { Icon } from './Icon'
import { KeptPicture } from './KeptPicture'
import { MotionField } from './MotionField'
import { rowName } from './names'
import { PieceThumb, useLook } from './PieceThumb'
import { withLayer } from './redraw'
import { RedrawField } from './RedrawField'

const GROUPS: { name: 'head' | 'body' | 'arms' | 'legs', roles: readonly PieceRow['role'][] }[] = [
  { name: 'head', roles: ['headwear', 'earwear'] },
  { name: 'body', roles: ['topwear', 'neckwear', 'objects'] },
  { name: 'arms', roles: ['handwear'] },
  { name: 'legs', roles: ['bottomwear', 'legwear', 'footwear'] },
]

/** The rows as the list shows them, top to bottom of the figure. */
export function listed(rows: readonly PieceRow[]): PieceRow[] {
  return GROUPS.flatMap(group => rows.filter(row => group.roles.includes(row.role)))
}

/** What a changed colour starts from while the piece's own is being read. */
const GREY: [number, number, number] = [150, 110, 200]

export function PickPanel({ host, playback, atlasUrl, rows, draft, chosen, references, canJoint, redraw, onChoose, onChooseAdded, onChange, onClearUnmatched, onTool }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  rows: readonly PieceRow[]
  draft: Draft
  chosen: PieceRow | null
  /** What a piece may be put in front of or behind. */
  references: { target: string, name: string }[]
  canJoint: boolean
  redraw: Redraw
  onChoose: (target: string) => void
  onChooseAdded: (target: string) => void
  /** `key`: which control it came from, so a slider dragged is one step to undo. */
  onChange: (target: string, change: Change, key?: string) => void
  onClearUnmatched: () => void
  onTool: (tool: Tool) => void
}) {
  const changes = Object.keys(draft.changes).length
  const added = draft.added ?? []
  const unmatched = draft.unmatched.length > 0 && (
    <p className="note">{copy.unmatched(draft.unmatched.length)} <Link onClick={onClearUnmatched}>{copy.clearUnmatched}</Link></p>
  )

  if (rows.every(row => row.arms) && added.length === 0) {
    const ways: { tool: Tool, name: string, how: string }[] = [
      { tool: 'brush', name: copy.noPiecesBrush, how: copy.noPiecesBrushHow },
      { tool: 'add', name: copy.noPiecesAdd, how: copy.noPiecesAddHow },
      ...(canJoint ? [{ tool: 'joint' as const, name: copy.noPiecesJoint, how: copy.noPiecesJointHow }] : []),
    ]
    return (
      <>
        <header><div><h2>{copy.pick}</h2></div><p className="hint">{copy.noPieces}</p></header>
        <div className="panel-body" style={{ gap: 8 }}>
          {ways.map(way => (
            <button key={way.tool} type="button" className="way" onClick={() => onTool(way.tool)}>
              <Icon name={way.tool} />
              <span><b>{way.name}</b><span className="hint">{way.how}</span></span>
              <Caps command={way.tool} />
            </button>
          ))}
          {unmatched}
        </div>
      </>
    )
  }

  return (
    <>
      <header>
        <div><h2>{copy.pick}</h2>{changes > 0 && <span className="mark">{copy.changedCount(changes)}</span>}</div>
        <p className="hint">{copy.pickHow}</p>
      </header>
      <div className="pieces">
        {GROUPS.map(group => {
          const own = rows.filter(row => group.roles.includes(row.role))
          return own.length > 0 && (
            <section key={group.name}>
              <h3 className="hint">{copy.groups[group.name]}</h3>
              <ul>
                {own.map(row => (
                  <li key={row.target}>
                    <Row playback={playback} atlasUrl={atlasUrl} row={row} change={draft.changes[row.target]} chosen={row === chosen} onChoose={() => onChoose(row.target)} />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        {added.length > 0 && (
          <section>
            <h3 className="hint">{copy.groups.added}</h3>
            <ul>{added.map(piece => <li key={piece.target}><AddedRow host={host} piece={piece} onChoose={() => onChooseAdded(piece.target)} /></li>)}</ul>
          </section>
        )}
        {unmatched}
      </div>
      {chosen && (
        <PieceEditor
          key={chosen.target}
          host={host}
          playback={playback}
          atlasUrl={atlasUrl}
          row={chosen}
          change={draft.changes[chosen.target]}
          references={references}
          redraw={redraw}
          onChange={(change, key) => onChange(chosen.target, change, key)}
        />
      )}
    </>
  )
}

function Row({ playback, atlasUrl, row, change, chosen, onChoose }: { playback: Playback, atlasUrl: string, row: PieceRow, change: Change | undefined, chosen: boolean, onChoose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const shown = useMemo(() => shownLayers(row), [row])
  // Chosen on the figure or with the arrow keys: brought into sight.
  useEffect(() => { if (chosen) button.current?.scrollIntoView({ block: 'nearest' }) }, [chosen])
  return (
    <button ref={button} type="button" className={change?.removed ? 'row gone' : 'row'} aria-pressed={chosen} onClick={onChoose}>
      <span className="picture"><PieceThumb playback={playback} atlasUrl={atlasUrl} layers={shown} recolor={change?.recolor} /></span>
      <span className="name">{rowName(row)}</span>
      {change && <span className="mark">{change.removed ? copy.removed : copy.changed}</span>}
    </button>
  )
}

function AddedRow({ host, piece, onChoose }: { host: StudioHost, piece: Added, onChoose: () => void }) {
  return (
    <button type="button" className="row" onClick={onChoose}>
      <span className="picture"><KeptPicture host={host} image={piece.image} /></span>
      <span className="name">{piece.label}</span>
      <span className="mark added">{copy.added}</span>
    </button>
  )
}

/** Where a piece is put, as a value of the select, and back. */
export function placeValue(place: { above: string } | { below: string } | undefined): string {
  return place === undefined ? '' : 'above' in place ? `above:${place.above}` : `below:${place.below}`
}

export function placeOf(value: string): { above: string } | { below: string } | undefined {
  if (value === '') return undefined
  return value.startsWith('above:') ? { above: value.slice(6) } : { below: value.slice(6) }
}

/** In front of or behind each of `references`. */
export function PlaceOptions({ references }: { references: readonly { target: string, name: string }[] }) {
  return references.map(reference => (
    <optgroup key={reference.target} label={reference.name}>
      <option value={`above:${reference.target}`}>{copy.above(reference.name)}</option>
      <option value={`below:${reference.target}`}>{copy.below(reference.name)}</option>
    </optgroup>
  ))
}

function PieceEditor({ host, playback, atlasUrl, row, change, references, redraw, onChange }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  row: PieceRow
  change: Change | undefined
  references: { target: string, name: string }[]
  redraw: Redraw
  onChange: (change: Change, key?: string) => void
}) {
  const shown = useMemo(() => shownLayers(row), [row])
  const look = useLook(playback, atlasUrl, shown)
  const recolor = change?.recolor ?? NO_SHIFT
  const setColour = (key: 'hue' | 'saturation' | 'lightness', value: number) => onChange({ ...change, recolor: { ...recolor, [key]: value } }, `colour ${key}`)
  return (
    <section className="chosen-piece" aria-label={rowName(row)}>
      <header>
        <span className="picture large"><PieceThumb playback={playback} atlasUrl={atlasUrl} layers={shown} size={42} recolor={change?.recolor} /></span>
        {row.label === undefined || change?.removed
          ? <h2>{rowName(row)}</h2>
          : (
              <input
                className="input title"
                value={change?.name ?? row.label}
                maxLength={64}
                placeholder={row.ownLabel ?? row.label}
                aria-label={copy.pieceName}
                onChange={event => onChange({ ...change, name: event.target.value === (row.ownLabel ?? row.label) ? undefined : event.target.value }, 'name')}
                // Return while a word is being chosen in an input method is the input method's.
                onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) event.currentTarget.blur() }}
                onBlur={() => { if (change?.name?.trim() === '') onChange({ ...change, name: undefined }, 'name') }}
              />
            )}
        {!row.holdsSkin && (
          <Button tip={change?.removed ? undefined : copy.removeTip} command="remove" onClick={() => onChange({ ...change, removed: !change?.removed })}>
            {change?.removed ? copy.restore : copy.remove}
          </Button>
        )}
      </header>
      {row.holdsSkin && !row.arms && <p className="hint">{copy.holdsSkin}</p>}
      {!row.holdsSkin && !change?.removed && (
        <>
          <Field name={copy.color} aside={change?.recolor && <Link onClick={() => onChange({ ...change, recolor: undefined })}>{copy.reset}</Link>}>
            <div>
              <HueSlider name={copy.hue} value={recolor.hue} colour={look?.colour ?? GREY} onChange={value => setColour('hue', value)} />
              <Slider name={copy.saturation} min={-100} max={100} middle value={recolor.saturation} onChange={value => setColour('saturation', value)} />
              <Slider name={copy.lightness} min={-100} max={100} middle value={recolor.lightness} onChange={value => setColour('lightness', value)} />
              <TintField tint={recolor.tint} onChange={(tint, key) => onChange({ ...change, recolor: { ...recolor, tint } }, key)} />
            </div>
          </Field>
          <Field name={copy.place}>
            <Select name={copy.place} value={placeValue(change?.order)} onChange={value => onChange({ ...change, order: placeOf(value) })}>
              <option value="">{copy.placeNone}</option>
              <PlaceOptions references={references} />
            </Select>
          </Field>
          <MotionField row={row} motion={change?.motion} onChange={(motion, key) => onChange({ ...change, motion }, key)} />
        </>
      )}
      {!change?.removed && <RedrawField host={host} playback={playback} atlasUrl={atlasUrl} row={row} redrawn={change?.redrawn} redraw={redraw} onBack={layer => onChange(withLayer(change, layer, undefined))} />}
    </section>
  )
}
