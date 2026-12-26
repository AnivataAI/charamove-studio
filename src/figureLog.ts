// Who changed what of the figure that is open, since it was opened: an AI's change is not to go over
// one the user has made since it looked, and it takes back only its own. The history of steps back
// (./history.ts) is the page's; this only watches the draft it gives.

import type { By } from './animate/filmStore'
import type { Draft } from './edits.ts'
import { undoneIn } from './animate/filmStore.ts'
import { areaIds, joinedLayers, renamedTo } from './edits.ts'

interface Made {
  rev: number
  by: By
  label: string
  before: Draft
  after: Draft
  touched: string[]
  /** It is an AI taking back a change of its own. */
  back: boolean
  /** It is an AI doing again what it took back. */
  again?: true
}

/** One that another has changed: the piece, or what of the draft is of no piece (`draft.joints elbowL`: one joint). */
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

/** What of a draft is kept by names of its own, each changed by itself: joints, layers, gestures. */
const NAMED = ['joints', 'chains', 'hair', 'anchors', 'arms', 'turns', 'reaches', 'assigned'] as const
type Named = (typeof NAMED)[number]
const isNamed = (of: string): of is Named => (NAMED as readonly string[]).includes(of)

/** The field of a draft an id is of, and the name in it; null for one of a piece. */
function fieldOf(id: string): { of: Named, name: string } | { of: keyof Draft, name?: undefined } | null {
  if (!id.startsWith('draft.')) return null
  const [of] = id.slice(6).split(' ', 1)
  return isNamed(of) ? { of, name: id.slice(7 + of.length) } : { of: of as keyof Draft }
}

/** Whether `target` is a piece split off in `draft`, and not one she had. */
const splitOff = ({ assigned }: Draft, target: string) => assigned?.some(each => each.target === target && each.label !== undefined) === true

/** What `draft` has of `of`, by name: what was split off by what it became, with its bones; so no bones of that, nor of a piece added, by themselves. */
function keptIn(draft: Draft, of: Named): Record<string, unknown> {
  if (of === 'assigned') return Object.fromEntries((draft.assigned ?? []).map(({ target }) => [target, { cuts: draft.assigned!.filter(each => each.target === target), bones: splitOff(draft, target) ? draft.chains?.[target] : undefined }]))
  const all = draft[of] ?? {}
  return of === 'chains' ? Object.fromEntries(Object.entries(all).filter(([layer]) => !splitOff(draft, layer) && !draft.added?.some(({ target }) => target === layer))) : all
}

/** What a draft has under an id `touchedBetween` gives: a change, a piece added with its bones, or a field. */
function under(draft: Draft, id: string): unknown {
  const field = fieldOf(id)
  if (field) return field.name === undefined ? draft[field.of] : keptIn(draft, field.of)[field.name]
  const piece = draft.added?.find(({ target }) => target === id)
  // Its picture tells how large it is; which one that was drawn from, a save does not keep.
  return draft.changes[id] ?? (piece && { ...piece, width: undefined, height: undefined, shape: undefined, bones: draft.chains?.[id] })
}

/** The pieces changed between two drafts, those added too, and the other fields that were. */
export function touchedBetween(before: Draft, after: Draft): string[] {
  if (before === after) return []
  const pieces = new Set([before, after].flatMap(({ changes, added = [] }) => [...Object.keys(changes), ...added.map(({ target }) => target)]))
  const fields = new Set([...Object.keys(before), ...Object.keys(after)] as (keyof Draft)[])
  return [
    ...[...pieces].filter(target => !alike(under(before, target), under(after, target))),
    ...[...fields].filter(name => name !== 'changes' && name !== 'added').flatMap(of => (isNamed(of) ? [...new Set([before, after].flatMap(draft => Object.keys(keptIn(draft, of))))].map(name => `draft.${of} ${name}`) : [`draft.${of}`])).filter(id => !alike(under(before, id), under(after, id))),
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

  /** As `as`, for what the page shows only later: until `work` is done. */
  async during<T>(by: By, label: string, work: () => Promise<T>): Promise<T> {
    this.now = { by, label, back: false }
    try {
      return await work()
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

  /** The last change `by` made that still stands (the user may have stepped back over it), and the draft without it; `clash` when another has changed the same since. `again`: of the last it took back instead, as long as it has changed nothing after that. */
  own(by: By, again = false): { label: string, clash: Clash[], without: (draft: Draft) => Draft, taken: () => void } | null {
    // Under another name than before the change and after it, it is the user who gave it that: it stands. Under the one from before, they stepped back.
    const renamed = ({ before, after }: Made, id: string) => {
      const name = renamedTo(after.added, this.draft!.added, id)
      return name !== null && !before.added?.some(({ target }) => target === name)
    }
    const stands = (made: Made) => !made.touched.every(id => alike(under(this.draft!, id), under(made.before, id)) && !renamed(made, id))
    const mine = this.made.filter(made => same(made.by, by))
    // One that the user stepped back over, a taking back too, is as if it was not made.
    const made = again ? undoneIn(mine.filter(made => this.taken.has(made.rev) || stands(made))).at(-1) : mine.findLast(made => !made.back && !this.taken.has(made.rev) && stands(made))
    if (!made || this.taken.has(made.rev) || !stands(made)) return null
    const now = this.draft!
    const since = touchedBetween(made.after, now)
    // A picture drawn over a layer goes by the layer as it was then: with what was split off it put back, it would be lost.
    const cut = new Set([made.before, made.after].flatMap(({ assigned = [] }) => assigned.filter(({ target }) => made.touched.includes(`draft.assigned ${target}`)).map(({ from }) => from)))
    // What it moved into a piece is a layer of that, drawn over or given bones since.
    const [had, has, ids] = [made.before, made.after, now].map(({ assigned }) => areaIds(assigned))
    const its = new Set([...has.values()].filter(id => ![...had.values()].includes(id)))
    const joined = [...joinedLayers(now.assigned)].flatMap(([each, layer]) => (its.has(ids.get(each)!) ? [layer] : []))
    for (const layer of joined) cut.add(layer)
    const redrawn = since.filter(id => [...cut].some(layer => now.changes[id]?.redrawn?.[layer] && !alike(now.changes[id].redrawn[layer], made.after.changes[id]?.redrawn?.[layer])))
    // What it split off goes back, and what was changed of that, or cut out of it, with it.
    const fresh = new Set((made.after.assigned ?? []).flatMap(({ target }) => (splitOff(made.after, target) && !splitOff(made.before, target) ? [target] : [])))
    const onSplit = since.filter(id => fresh.has(id) || joined.some(layer => id === `draft.chains ${layer}`) || (now.changes[id]?.order && fresh.has(Object.values(now.changes[id].order!)[0])) || (id.startsWith('draft.assigned ') && now.assigned?.some(({ target, from }) => id === `draft.assigned ${target}` && [...fresh, ...joined].some(piece => from === piece || from.startsWith(`${piece}.brush`)))))
    return {
      label: made.label,
      clash: [...new Set([...made.touched.filter(id => since.includes(id)), ...redrawn, ...onSplit])].map(id => this.lastOn(id)),
      without: draft => {
        const changes = { ...draft.changes }
        const own = new Set(made.touched)
        for (const id of own) {
          if (made.before.changes[id]) changes[id] = made.before.changes[id]
          else delete changes[id]
        }
        const was = (made.before.added ?? []).filter(({ target }) => own.has(target))
        const now = draft.added ?? []
        const added = now.filter(({ target }) => !own.has(target))
        // Each where it was among the others: that is how they are stacked.
        for (const piece of was) added.splice(made.before.added!.indexOf(piece), 0, piece)
        // Their bones as they were, and none of those that go.
        const chains = Object.fromEntries([
          ...Object.entries(draft.chains ?? {}).filter(([layer]) => !own.has(layer) || !now.some(({ target }) => target === layer)),
          ...was.flatMap(({ target }) => (made.before.chains?.[target] ? [[target, made.before.chains[target]] as const] : [])),
        ])
        const back: Draft = { ...draft, changes, added: added.length > 0 ? added : undefined, chains }
        for (const id of own) {
          const field = fieldOf(id)
          if (!field) continue
          if (field.name === undefined) {
            Object.assign(back, { [field.of]: made.before[field.of] })
          } else if (field.of === 'assigned') {
            const { name } = field
            // Each where it was: a later one may be cut out of what an earlier one left.
            const left = (back.assigned ?? []).filter(({ target }) => target !== name)
            for (const each of made.before.assigned?.filter(({ target }) => target === name) ?? []) left.splice(made.before.assigned!.indexOf(each), 0, each)
            back.assigned = left
            if (splitOff(made.before, name) || splitOff(made.after, name)) {
              const { [name]: _, ...others } = back.chains ?? {}
              const had = splitOff(made.before, name) ? made.before.chains?.[name] : undefined
              back.chains = had ? { ...others, [name]: had } : others
            }
          } else {
            const { [field.name]: _, ...rest } = (back[field.of] ?? {}) as Record<string, unknown>
            const was = keptIn(made.before, field.of)[field.name]
            Object.assign(back, { [field.of]: was === undefined ? rest : { ...rest, [field.name]: was } })
          }
        }
        for (const of of NAMED) if (back[of] && Object.keys(back[of]!).length === 0) back[of] = undefined
        return back
      },
      taken: () => {
        this.taken.add(made.rev)
        if (again) this.made.at(-1)!.again = true
      },
    }
  }

  private lastOn(id: string): Clash {
    const made = this.made.findLast(({ touched }) => touched.includes(id))
    return { id, by: made?.by.name ?? 'the user', label: made?.label ?? '' }
  }
}
