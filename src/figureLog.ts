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

/** One that another has changed: the piece, or a field of the draft that is of no piece (`draft.joints`). */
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

/** What a draft has under an id `touchedBetween` gives: a change, a piece added, or a field. */
function under(draft: Draft, id: string): unknown {
  if (id.startsWith('draft.')) return draft[id.slice(6) as keyof Draft]
  const piece = draft.added?.find(({ target }) => target === id)
  // Its picture tells how large it is; which one that was drawn from, a save does not keep.
  return draft.changes[id] ?? (piece && { ...piece, width: undefined, height: undefined, shape: undefined })
}

/** The pieces changed between two drafts, those added too, and the other fields that were. */
export function touchedBetween(before: Draft, after: Draft): string[] {
  if (before === after) return []
  const pieces = new Set([before, after].flatMap(({ changes, added = [] }) => [...Object.keys(changes), ...added.map(({ target }) => target)]))
  const fields = new Set([...Object.keys(before), ...Object.keys(after)] as (keyof Draft)[])
  return [
    ...[...pieces].filter(target => !alike(under(before, target), under(after, target))),
    ...[...fields].filter(name => name !== 'changes' && name !== 'added' && !alike(before[name], after[name])).map(name => `draft.${name}`),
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

  /**
   * `each` for every draft there was: for what is learnt of a piece later and no one has changed (its picture's size, the
   * picture it asked for, drawn). Gives `each`, the same draft for the same one, for the page's history to go through too.
   */
  through(each: (draft: Draft) => Draft): (draft: Draft) => Draft {
    const known = new Map<Draft, Draft>()
    const once = (draft: Draft) => {
      if (!known.has(draft)) known.set(draft, each(draft))
      return known.get(draft)!
    }
    if (this.draft) this.draft = once(this.draft)
    this.made = this.made.map(made => ({ ...made, before: once(made.before), after: once(made.after) }))
    return once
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
    const made = this.made.findLast(made => same(made.by, by) && !made.back && !this.taken.has(made.rev) && !made.touched.every(id => alike(under(this.draft!, id), under(made.before, id))))
    if (!made) return null
    const since = touchedBetween(made.after, this.draft!)
    return {
      label: made.label,
      clash: made.touched.filter(id => since.includes(id)).map(id => this.lastOn(id)),
      without: draft => {
        const changes = { ...draft.changes }
        const own = new Set(made.touched)
        for (const id of own) {
          if (made.before.changes[id]) changes[id] = made.before.changes[id]
          else delete changes[id]
        }
        const was = (made.before.added ?? []).filter(({ target }) => own.has(target))
        const now = draft.added ?? []
        const added = now.flatMap(piece => (own.has(piece.target) ? was.filter(({ target }) => target === piece.target) : [piece]))
        // What was taken away, where it was among the others.
        for (const piece of was) if (!added.includes(piece)) added.splice(made.before.added!.indexOf(piece), 0, piece)
        // Its bones went with it; those of one that is there go with it as it goes back.
        const bones = was.flatMap(({ target }) => (now.some(piece => piece.target === target) || !made.before.chains?.[target] ? [] : [[target, made.before.chains[target]] as const]))
        return { ...draft, changes, added: added.length > 0 ? added : undefined, ...(bones.length > 0 ? { chains: { ...draft.chains, ...Object.fromEntries(bones) } } : {}) }
      },
      taken: () => { this.taken.add(made.rev) },
    }
  }

  private lastOn(id: string): Clash {
    const made = this.made.findLast(({ touched }) => touched.includes(id))
    return { id, by: made?.by.name ?? 'the user', label: made?.label ?? '' }
  }
}
