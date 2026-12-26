// In front of or behind what a piece is put: which of the other pieces and her own parts, and on which side of it.

import { Segments, Select } from './controls'
import { copy } from './copy'

export type Place = { above: string } | { below: string }

/** What a piece may be put in front of or behind: its target and its name. */
export interface Reference {
  target: string
  name: string
}

/** `free`: it may also stay as the package has it, which is undefined. */
export function PlaceSelect({ place, references, free, onChange }: { place: Place | undefined, references: readonly Reference[], free?: boolean, onChange: (place: Place | undefined) => void }) {
  const side = place && 'below' in place ? 'below' : 'above'
  const target = place === undefined ? '' : 'above' in place ? place.above : place.below
  const put = (side: 'above' | 'below', target: string) => onChange(target === '' ? undefined : side === 'above' ? { above: target } : { below: target })
  return (
    <div className="place">
      <Select name={copy.placeOf} value={target} onChange={target => put(side, target)}>
        {free && <option value="">{copy.placeNone}</option>}
        {/* An AI may put it by one that is not listed: told as it is, not as the first of the list. */}
        {target !== '' && !references.some(each => each.target === target) && <option value={target}>{target}</option>}
        {references.map(({ target, name }) => <option key={target} value={target}>{name}</option>)}
      </Select>
      {place && <Segments name={copy.place} value={side} choices={[{ value: 'above', name: copy.inFront }, { value: 'below', name: copy.behind }]} onPick={side => put(side, target)} />}
    </div>
  )
}
