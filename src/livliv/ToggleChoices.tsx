// What a LivLiv character can put on or take off: each by itself, and of those of a group one at most.

import type { ToggleSlot } from './toggles'
import { words } from '../animate/copy'
import { Segments } from '../controls'
import { language } from '../copy'
import { line } from './about'
import { nameIn } from './toggles'

export function ToggleChoices({ slots, states, disabled = false, onSet }: {
  slots: readonly ToggleSlot[]
  /** Which are on (./toggles.ts: statesOf). */
  states: Readonly<Record<string, boolean>>
  disabled?: boolean
  onSet: (patch: Record<string, boolean>) => void
}) {
  const groups = new Map<string | ToggleSlot, ToggleSlot[]>()
  for (const slot of slots) groups.set(slot.group ?? slot, [...groups.get(slot.group ?? slot) ?? [], slot])
  return (
    <div className="livliv-toggles">
      {[...groups].map(([group, those]) => typeof group === 'string'
        ? (
            <Segments
              key={`g:${group}`}
              name={line(group, 64) || words.rows.toggle}
              value={those.find(({ id }) => states[id])?.id ?? ''}
              choices={[{ value: '', name: words.livlivAccessoriesNone, disabled }, ...those.map(({ id, labels }) => ({ value: id, name: nameIn(id, labels, language), disabled }))]}
              onPick={id => onSet(id === '' ? Object.fromEntries(those.map(({ id }) => [id, false])) : { [id]: true })}
            />
          )
        : (
            <label key={group.id} className="livliv-toggle-row">
              <input type="checkbox" className="check" checked={states[group.id]} disabled={disabled} onChange={event => onSet({ [group.id]: event.target.checked })} />
              <span>{nameIn(group.id, group.labels, language)}</span>
            </label>
          ))}
    </div>
  )
}
