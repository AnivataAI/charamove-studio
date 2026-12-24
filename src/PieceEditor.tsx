// Everything that can be changed of one of her pieces: its colour, its motion, what it is in front of,
// and its picture.

import type { Change, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import type { Reference } from './PlaceSelect'
import type { Redraw } from './RedrawField'
import { useMemo } from 'react'
import { Button, Field, HueSlider, Link, Slider } from './controls'
import { copy } from './copy'
import { isHair, NO_SHIFT, shownLayers } from './edits'
import { MotionField } from './MotionField'
import { rowName } from './names'
import { useLook } from './PieceThumb'
import { PlaceSelect } from './PlaceSelect'
import { withLayer } from './redraw'
import { RedrawField } from './RedrawField'
import { TintField } from './TintField'
import { TitleInput } from './TitleInput'

/** What a changed colour starts from while the piece's own is being read. */
const GREY: [number, number, number] = [150, 110, 200]

export function PieceEditor({ host, playback, atlasUrl, row, change, references, redraw, onSplit, onChange }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  row: PieceRow
  change: Change | undefined
  references: readonly Reference[]
  redraw: Redraw
  /** Takes the brush out, to paint it off the skin. */
  onSplit: () => void
  /** `key`: which control it came from, so a slider dragged is one step to undo. */
  onChange: (change: Change, key?: string) => void
}) {
  const shown = useMemo(() => shownLayers(row), [row])
  const look = useLook(playback, atlasUrl, shown)
  const recolor = change?.recolor ?? NO_SHIFT
  const setColour = (key: 'hue' | 'saturation' | 'lightness', value: number) => onChange({ ...change, recolor: { ...recolor, [key]: value } }, `colour ${key}`)
  return (
    <div className="editor panel-body" role="group" aria-label={rowName(row)}>
      <header>
        {row.label === undefined || change?.removed
          ? <h2>{rowName(row)}</h2>
          : (
              <TitleInput
                value={change?.name ?? row.label}
                placeholder={row.ownLabel ?? row.label}
                onChange={name => onChange({ ...change, name: name === (row.ownLabel ?? row.label) ? undefined : name }, 'name')}
                onLeave={() => { if (change?.name?.trim() === '') onChange({ ...change, name: undefined }, 'name') }}
              />
            )}
        {!row.holdsSkin && (
          <Button tip={change?.removed ? undefined : copy.removeTip} command="remove" onClick={() => onChange({ ...change, removed: !change?.removed })}>
            {change?.removed ? copy.restore : copy.remove}
          </Button>
        )}
      </header>
      {isHair(row) && <p className="hint">{copy.hairPicture}</p>}
      {row.holdsSkin && !isHair(row) && <p className="hint">{copy.holdsSkin} <Link onClick={onSplit}>{copy.boneSplit}</Link></p>}
      {change?.removed && <p className="hint">{copy.removedHow}</p>}
      {!row.holdsSkin && !change?.removed && (
        <>
          <Field name={copy.color} icon="colour" aside={change?.recolor && <Link onClick={() => onChange({ ...change, recolor: undefined })}>{copy.reset}</Link>}>
            <div>
              <HueSlider name={copy.hue} value={recolor.hue} colour={look?.colour ?? GREY} onChange={value => setColour('hue', value)} />
              <Slider name={copy.saturation} min={-100} max={100} middle value={recolor.saturation} onChange={value => setColour('saturation', value)} />
              <Slider name={copy.lightness} min={-100} max={100} middle value={recolor.lightness} onChange={value => setColour('lightness', value)} />
              <TintField tint={recolor.tint} onChange={(tint, key) => onChange({ ...change, recolor: { ...recolor, tint } }, key)} />
            </div>
          </Field>
          <MotionField row={row} motion={change?.motion} onChange={(motion, key) => onChange({ ...change, motion }, key)} />
          <Field name={copy.place} icon="order" inline>
            <PlaceSelect place={change?.order} references={references} free onChange={order => onChange({ ...change, order })} />
          </Field>
        </>
      )}
      {!change?.removed && <RedrawField host={host} playback={playback} atlasUrl={atlasUrl} row={row} redrawn={change?.redrawn} redraw={redraw} onBack={layers => onChange(layers.reduce<Change | undefined>((change, layer) => withLayer(change, layer, undefined), change)!)} />}
    </div>
  )
}
