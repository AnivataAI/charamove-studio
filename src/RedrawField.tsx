// A piece's picture, drawn over in another program: taken out as a PNG, and put back when it is done.

import type { PieceRow, Playback, Redrawn } from './edits'
import type { StudioHost } from './host'
import { useState } from 'react'
import { Button, Field, Link } from './controls'
import { copy } from './copy'
import { KeptPicture } from './KeptPicture'
import { PieceThumb } from './PieceThumb'

/** Asks for a place or a file, does it and tells what came of it. */
export interface Redraw {
  take: (row: PieceRow, layer: string) => void
  put: (row: PieceRow, layer: string) => void
}

export function RedrawField({ host, playback, atlasUrl, row, layers = row.layers, redrawn, redraw, onBack }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  row: PieceRow
  /** Those of its layers offered; all of them unless told. */
  layers?: readonly string[]
  redrawn: Record<string, Redrawn> | undefined
  redraw: Redraw
  onBack: (layer: string) => void
}) {
  if (layers.length === 0) return null
  const isHand = (layer: string) => row.arms?.[row.layers.indexOf(layer)].hand === true
  const word = (layer: string) => (row.arms ? (isHand(layer) ? copy.handOnly : copy.armOnly) : copy.layerOf(row.layers.indexOf(layer) + 1))
  const buttons = (layer: string) => (
    <>
      <Button tip={row.arms ? copy.redrawTakeArmTip : copy.redrawTakeTip} tipAt="above" onClick={() => redraw.take(row, layer)}>{copy.redrawTake}</Button>
      <Button tip={copy.redrawPutTip} tipAt="above" onClick={() => redraw.put(row, layer)}>{copy.redrawPutBack}</Button>
      {redrawn?.[layer] && <Link onClick={() => onBack(layer)}>{copy.redrawBack}</Link>}
    </>
  )
  if (layers.length === 1) return <Field name={copy.redraw} icon="redraw" inline><div className="redraw">{buttons(layers[0])}</div></Field>
  return (
    <Field name={copy.redraw} icon="redraw">
      <ul className="layers">
        {layers.map(layer => (
          <li key={layer} className="redraw">
            <span className="picture">{redrawn?.[layer] ? <KeptPicture host={host} image={redrawn[layer].image} /> : <LayerThumb playback={playback} atlasUrl={atlasUrl} layer={layer} />}</span>
            <span className="name">{word(layer)}</span>
            {buttons(layer)}
          </li>
        ))}
      </ul>
      {layers.some(isHand) && <p className="hint">{copy.redrawHand}</p>}
    </Field>
  )
}

function LayerThumb({ playback, atlasUrl, layer }: { playback: Playback, atlasUrl: string, layer: string }) {
  const [layers] = useState([layer])
  return <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={layers} />
}
