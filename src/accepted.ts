// Whether a site takes every change made here: its edit program may be older than the studio's.

import type { Step } from './edits'

/** The kinds of change in `steps` that a site taking `accepted` does not know, each once. */
export function lacking(steps: readonly Step[], accepted: readonly string[]): string[] {
  const kinds = steps.flatMap(step => (step.op === 'recolor' && step.tint ? ['recolor', 'tint'] : [step.op]))
  return [...new Set(kinds)].filter(kind => !accepted.includes(kind))
}
