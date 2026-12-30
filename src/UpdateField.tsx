// A newer version of the studio: that there is one, on the top bar, and what is done about it: in a sheet of its own from there, and in the settings.

import type { ReactNode } from 'react'
import type { Updates } from './updates'
import { Button } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'
import { mac } from './system'
import { useAtWork, useUpdates } from './updates'

export function UpdateMark({ updates, onOpen }: { updates: Updates, onOpen: () => void }) {
  const { state, version } = useUpdates(updates)
  if (state !== 'there' && state !== 'taking' && state !== 'taken') return null
  return <Button tip={state === 'taken' ? copy.updateTaken(version) : copy.updateThere(version)} onClick={onOpen}>{copy.update}</Button>
}

export function UpdateSheet({ updates, onClose }: { updates: Updates, onClose: () => void }) {
  const { state } = useUpdates(updates)
  return <Sheet title={copy.update} held={state === 'opening'} onClose={onClose}><UpdateField updates={updates} /></Sheet>
}

export function UpdateField({ updates, lead }: { updates: Updates, /** What stands before it, on its line. */ lead?: ReactNode }) {
  const { state, version, notes, share, problem } = useUpdates(updates)
  const cutting = useAtWork()
  if (state === 'unset') return lead ? <div className="update-now">{lead}</div> : null
  const known = state === 'there' || state === 'taking' || state === 'taken' || state === 'opening'
  const taken = state === 'taken' || state === 'opening'
  return (
    <div className="update">
      <div className="update-now">
        {lead}
        <span className={known ? '' : 'hint'} role="status">
          {state === 'newest' ? copy.updateNewest : state === 'taking' ? copy.updateTaking(Math.floor(share * 100)) : taken ? copy.updateTaken(version) : known ? copy.updateThere(version) : ''}
        </span>
        {taken
          ? <Button main busy={state === 'opening'} disabled={cutting} onClick={() => void updates.open()}>{copy.updateOpen}</Button>
          : known
            ? <Button main busy={state === 'taking'} onClick={() => void updates.take()}>{copy.updateTake}</Button>
            : <Button busy={state === 'looking'} onClick={() => void updates.look()}>{copy.updateLook}</Button>}
      </div>
      {state === 'taking' && <div className="progress share"><i style={{ width: `${share * 100}%` }} /></div>}
      {known && notes.trim() !== '' && <p className="hint update-notes" tabIndex={0}>{notes.trim()}</p>}
      {taken && cutting && <p className="hint">{copy.updateAtWork}</p>}
      {problem && <p className="note" role="alert">{copy.updateErrors[problem === 'update-place' && !mac ? 'update-place-elsewhere' : problem] ?? copy.updateErrors['update-failed']}</p>}
    </div>
  )
}
