// A piece's picture, drawn over in another program: taken out as a PNG, and put back when it is done.

import type { PieceRow, Playback, Redrawn } from './edits'
import type { StudioHost } from './host'
import { useState } from 'react'
import { Button, Field, IconButton, Link } from './controls'
import { copy } from './copy'
import { KeptPicture } from './KeptPicture'
import { PieceThumb } from './PieceThumb'

/** Asks for a place or a file, does it and tells what came of it. */
export interface Redraw {
  take: (row: PieceRow, layers: readonly string[]) => void
  put: (row: PieceRow, layer: string) => void
  /** Asks for the files of all its layers together. */
  putAll: (row: PieceRow) => void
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
  /** Has `layers` as the package does again. */
  onBack: (layers: readonly string[]) => void
}) {
  if (layers.length === 0) return null
  const isHand = (layer: string) => row.arms?.[row.layers.indexOf(layer)].hand === true
  const word = (layer: string) => (row.arms ? (isHand(layer) ? copy.handOnly : copy.armOnly) : copy.layerShort(row.layers.indexOf(layer) + 1))
  const drawn = layers.filter(layer => redrawn?.[layer])
  const buttons = (layer: string) => (
    <>
      <Button tip={row.arms ? copy.redrawTakeArmTip : copy.redrawTakeTip} tipAt="above" onClick={() => redraw.take(row, [layer])}>{copy.redrawTake}</Button>
      <Button tip={copy.redrawPutTip} tipAt="above" onClick={() => redraw.put(row, layer)}>{copy.redrawPutBack}</Button>
    </>
  )
  if (layers.length === 1) return <Field name={copy.redraw} icon="redraw" inline><div className="redraw">{buttons(layers[0])}{redrawn?.[layers[0]] && <Link onClick={() => onBack(layers)}>{copy.redrawBack}</Link>}</div></Field>
  return (
    <Field name={copy.redraw} icon="redraw">
      <ul className="layers">
        {!row.arms && (
          <li className="redraw">
            <span className="name">{copy.redrawAll}</span>
            <Button name={copy.setTo(copy.redrawAll, copy.redrawTake)} tip={copy.redrawTakeAllTip} tipAt="above" onClick={() => redraw.take(row, layers)}>{copy.redrawTake}</Button>
            <Button name={copy.setTo(copy.redrawAll, copy.redrawPutBack)} tip={copy.redrawPutAllTip} tipAt="above" onClick={() => redraw.putAll(row)}>{copy.redrawPutBack}</Button>
            {drawn.length > 0 && <IconButton icon="rest" name={copy.redrawBack} onClick={() => onBack(drawn)} />}
          </li>
        )}
        {layers.map(layer => (
          <li key={layer} className="redraw">
            <span className="picture">{redrawn?.[layer] ? <KeptPicture host={host} image={redrawn[layer].image} /> : <LayerThumb playback={playback} atlasUrl={atlasUrl} layer={layer} />}</span>
            <span className="name">{word(layer)}</span>
            {buttons(layer)}
            {drawn.length > 0 && <IconButton icon="rest" name={copy.redrawBack} disabled={!redrawn?.[layer]} onClick={() => onBack([layer])} />}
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
