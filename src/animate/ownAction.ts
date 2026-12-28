// One of the user's own actions put in a film: what she does in it, from a time on.

import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import type { Who } from './cast.ts'
import { actionAt } from './adding.ts'
import { done } from './commands.ts'
import { newId } from './document.ts'
import { roomFor } from './room.ts'

/** A name for a recording that `film` has none of, nor of the `more` after it. */
export function newRecording({ recordings }: Pick<Film, 'recordings'>, more = 0): string {
  let number = Object.keys(recordings ?? {}).length + 1
  for (let left = more; ; number += 1) if (!recordings || !Object.hasOwn(recordings, `r${number}`)) if (left-- === 0) return `r${number}`
}

/**
 * The steps that put `action` in the film for `who` from `time` on, or once what someone put there is over (actionAt).
 * `now`: the film as it is of them alone. None of its segments is called as one of `used`, which gets their ids.
 */
export function putIn(now: Film, action: Film, time: number, who: Who, used: Set<string>): { steps: Step[], ids: string[], start: number } {
  const { segments, start, seconds, steps } = actionAt(now, action, time)
  // What was recorded for it comes along, under a name the film has none of.
  const names = new Map<string, string>()
  for (const { recording } of segments) if (recording !== undefined && !names.has(recording)) names.set(recording, newRecording(now, names.size))
  const brought = [...names].map(([of, id]): Step => ({ do: 'recording', id, recording: action.recordings![of] }))
  const adds = segments.map((segment): Asked & { id: string } => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return { ...segment, id, ...(who === undefined ? {} : { who }), ...(segment.recording === undefined ? {} : { recording: names.get(segment.recording)! }) }
  })
  let left = now
  const room = adds.filter(({ part }) => part === 'performance').flatMap(each => {
    const steps = roomFor(left, { ...each, amount: 1, source: 'hand' }, used)
    left = done(left, steps, 'hand')
    for (const { id } of left.segments) used.add(id)
    return steps
  })
  return { steps: [...(seconds > now.seconds ? [{ do: 'film' as const, set: { seconds } }] : []), ...steps, ...brought, ...room, ...adds.map((segment): Step => ({ do: 'add', segment }))], ids: adds.map(({ id }) => id), start }
}
