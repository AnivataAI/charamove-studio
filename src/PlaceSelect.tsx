// In front of or behind what a piece is put: a select over the other pieces and her own parts.

import { Select } from './controls'
import { copy } from './copy'

export type Place = { above: string } | { below: string }

/** What a piece may be put in front of or behind: its target and its name. */
export interface Reference {
  target: string
  name: string
}

const valueOf = (place: Place | undefined) => (place === undefined ? '' : 'above' in place ? `above:${place.above}` : `below:${place.below}`)

/** `free`: it may also stay as the package has it, which is undefined. */
export function PlaceSelect({ place, references, free, onChange }: { place: Place | undefined, references: readonly Reference[], free?: boolean, onChange: (place: Place | undefined) => void }) {
  return (
    <Select name={copy.place} value={valueOf(place)} onChange={value => onChange(value === '' ? undefined : value.startsWith('above:') ? { above: value.slice(6) } : { below: value.slice(6) })}>
      {free && <option value="">{copy.placeNone}</option>}
      {references.map(reference => (
        <optgroup key={reference.target} label={reference.name}>
          <option value={`above:${reference.target}`}>{copy.above(reference.name)}</option>
          <option value={`below:${reference.target}`}>{copy.below(reference.name)}</option>
        </optgroup>
      ))}
    </Select>
  )
}
