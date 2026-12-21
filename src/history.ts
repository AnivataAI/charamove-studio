// Undo and redo, as data: what was, what is, and what was undone. A run of changes to one thing (a
// slider dragged, a name typed, a piece moved) is one step back, not one for each value it passed.

export interface History<T> {
  past: readonly T[]
  present: T
  future: readonly T[]
  /** What the last change was made to, and when (ms), to tell whether the next one goes on with it. */
  last?: { key: string, at: number }
}

/** How long (ms) after a change another to the same thing still belongs to it. */
export const RUN_GAP = 1000
/** How many steps back are kept. */
export const STEPS_KEPT = 200

export function startOf<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/** `present` after a change; `key` names what was changed, for a change that may go on (none: a step of its own). */
export function changed<T>(history: History<T>, present: T, key?: string, at = 0): History<T> {
  if (Object.is(history.present, present) || JSON.stringify(history.present) === JSON.stringify(present)) return history
  const last = key === undefined ? undefined : { key, at }
  const before = history.last
  const goesOn = last && before && before.key === key && at - before.at < RUN_GAP && history.past.length > 0
  return { past: goesOn ? history.past : [...history.past, history.present].slice(-STEPS_KEPT), present, future: [], last }
}

/** The same steps, the next change a step of its own: after a save, what comes next does not go on with what was saved. */
export function settled<T>(history: History<T>): History<T> {
  return history.last ? { ...history, last: undefined } : history
}

export function undone<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future] }
}

export function redone<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) }
}

/** The same steps with `each` made to all of them: for what is learnt later and is no change (a picture's size). */
export function throughout<T>(history: History<T>, each: (value: T) => T): History<T> {
  return { ...history, past: history.past.map(each), present: each(history.present), future: history.future.map(each) }
}
