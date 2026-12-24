// Who changed what of the figure that is open, since it was opened: an AI's change is not to go over
// one the user has made since it looked, and it takes back only its own. The history of steps back
// (./history.ts) is the page's; this only watches the draft it gives.

import type { By } from './animate/filmStore'
import type { Draft } from './edits'

interface Made {
  rev: number
  by: By
  label: string
  before: Draft
  after: Draft
  touched: string[]
  /** It is an AI taking back a change of its own. */
  back: boolean
}

/** One that another has changed: the piece, or a field of the draft that is of no piece (`draft.added`). */
export interface Clash { id: string, by: string, label: string }

const HAND: By = { source: 'hand' }
const KEPT = 400
const same = (a: By, b: By) => a.source === b.source && a.id === b.id

/** Two values alike whatever the order their fields were given in: what a save gives back has them sorted, and does not say what was made still by hand. */
function alike(a: unknown, b: unknown): boolean {
  const sorted = (value: unknown) => JSON.stringify(value, (_, inner) => (inner && typeof inner === 'object' && !Array.isArray(inner)
    ? Object.fromEntries(Object.entries(inner).filter(([name, each]) => each !== undefined && name !== 'boneless').sort(([x], [y]) => (x < y ? -1 : 1)))
    : inner)) ?? 'null'
  return a === b || sorted(a ?? null) === sorted(b ?? null)
}

/** The pieces changed between two drafts, and the other fields that were. */
export function touchedBetween(before: Draft, after: Draft): string[] {
  if (before === after) return []
  const pieces = new Set([...Object.keys(before.changes), ...Object.keys(after.changes)])
  const fields = new Set([...Object.keys(before), ...Object.keys(after)] as (keyof Draft)[])
  return [
    ...[...pieces].filter(target => !alike(before.changes[target], after.changes[target])),
    ...[...fields].filter(name => name !== 'changes' && !alike(before[name], after[name])).map(name => `draft.${name}`),
  ]
}

export class FigureLog {
  /** Counts the states of the draft since the figure was opened; `opening` tells one time of that from another. */
  rev = 1
  opening = ''
  private of: string | null = null
  private draft: Draft | null = null
  private made: Made[] = []
  private readonly taken = new Set<number>()
  private now: { by: By, label: string, back: boolean } = { by: HAND, label: '', back: false }

  /** Told of the draft as it is, whenever it may have changed; `of`: the figure and the package it is made on. */
  see(of: string | null, draft: Draft): void {
    if (of !== this.of || !this.draft) {
      this.of = of
      this.draft = draft
      this.made = []
      this.taken.clear()
      this.rev = 1
      this.opening = Math.random().toString(36).slice(2, 6).padEnd(4, '0')
      return
    }
    if (draft === this.draft) return
    const before = this.draft
    this.draft = draft
    const touched = touchedBetween(before, draft)
    if (touched.length === 0) return
    this.rev += 1
    this.made = [...this.made, { rev: this.rev, ...this.now, before, after: draft, touched }].slice(-KEPT)
  }

  /** What `work` changes, `by` has changed. */
  as<T>(by: By, label: string, work: () => T, back = false): T {
    this.now = { by, label, back }
    try {
      return work()
    } finally {
      this.now = { by: HAND, label: '', back: false }
    }
  }

  /** The AI's change that made `draft`, if one did: what a step back takes back. */
  byAgent(draft: Draft): { name: string, label: string } | null {
    const made = this.made.findLast(({ after }) => after === draft)
    return made?.by.source === 'agent' ? { name: made.by.name ?? 'AI', label: made.label } : null
  }

  get lately(): readonly { rev: number, by: By, label: string, touched: string[], back: boolean }[] {
    return this.made.slice(-8)
  }

  /** What of `touched` others than `by` have changed after revision `read`; without `touched`, all they have. */
  since(read: number, by: By, touched?: readonly string[]): Clash[] {
    const later = this.made.filter(made => made.rev > read)
    // Older than what is remembered: whatever is touched may have been changed.
    if (this.made.length === KEPT && read < this.made[0].rev - 1) return (touched ?? this.made.at(-1)!.touched).map(id => this.lastOn(id))
    const others = new Set(later.filter(made => !same(made.by, by)).flatMap(({ touched }) => touched))
    return (touched ? touched.filter(id => others.has(id)) : [...others]).map(id => this.lastOn(id))
  }

  /** The last change `by` made that still stands (the user may have stepped back over it), and the draft without it; `clash` when another has changed the same since. */
  own(by: By): { label: string, clash: Clash[], without: (draft: Draft) => Draft, taken: () => void } | null {
    const made = this.made.findLast(made => same(made.by, by) && !made.back && !this.taken.has(made.rev) && !made.touched.every(id => alike(this.draft!.changes[id], made.before.changes[id])))
    if (!made) return null
    const since = touchedBetween(made.after, this.draft!)
    return {
      label: made.label,
      clash: made.touched.filter(id => since.includes(id)).map(id => this.lastOn(id)),
      without: draft => {
        const changes = { ...draft.changes }
        for (const id of made.touched) {
          if (made.before.changes[id]) changes[id] = made.before.changes[id]
          else delete changes[id]
        }
        return { ...draft, changes }
      },
      taken: () => { this.taken.add(made.rev) },
    }
  }

  private lastOn(id: string): Clash {
    const made = this.made.findLast(({ touched }) => touched.includes(id))
    return { id, by: made?.by.name ?? 'the user', label: made?.label ?? '' }
  }
}
