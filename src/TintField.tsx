// The colour a piece is dyed in: a row of common ones, one of your own, and how deep.

import type { Tint } from './edits'
import { Slider } from './controls'
import { copy } from './copy'

const COLOURS = Object.keys(copy.tints)

/** What a colour of one's own starts from: put as soon as the well is opened, as taking the one offered is no change to it. */
const OWN = '#c8b4dc'

export function TintField({ tint, onChange }: { tint: Tint | undefined, onChange: (tint: Tint | undefined, key?: string) => void }) {
  const own = tint !== undefined && !COLOURS.includes(tint.color)
  const dye = (color: string, key?: string) => onChange({ color: color.toLowerCase(), strength: tint?.strength ?? 100 }, key)
  return (
    <>
      <div className="tint">
        <span>{copy.tint}</span>
        <div className="swatches" role="group" aria-label={copy.tint}>
          <button type="button" className="swatch none" title={copy.tintNone} aria-label={copy.tintNone} aria-pressed={!tint} onClick={() => tint && onChange(undefined)} />
          {COLOURS.map(color => (
            <button key={color} type="button" className="swatch" style={{ background: color }} title={copy.tints[color]} aria-label={copy.tints[color]} aria-pressed={tint?.color === color} onClick={() => dye(color)} />
          ))}
          <label className={own ? 'swatch own chosen' : 'swatch own'} style={own ? { background: tint.color } : undefined} title={copy.tintOwn}>
            <input type="color" aria-label={copy.tintOwn} value={tint?.color ?? OWN} onClick={() => { if (!tint) dye(OWN, 'tint') }} onChange={event => dye(event.target.value, 'tint')} />
          </label>
        </div>
      </div>
      {tint && (
        <>
          {/* Not down to 0: that is no dye, and the row would be gone from under the pointer. */}
          <Slider name={copy.tintStrength} min={1} max={100} value={Math.max(1, tint.strength)} onChange={strength => onChange({ ...tint, strength }, 'tint strength')} />
          <p className="hint">{copy.tintHint}</p>
        </>
      )}
    </>
  )
}
