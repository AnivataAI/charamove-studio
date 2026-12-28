// What an AI works on: the film itself, or a plan of it (plan.ts) that the user has yet to take. The same tools do
// both: they read the film there is here and change it here, and in a plan only what is otherwise is written down.

import type { Bench } from './bench.ts'
import type { Step } from './commands.ts'
import type { Film } from './document.ts'
import type { By, FilmStore } from './filmStore.ts'
import { done, touchedBetween } from './commands.ts'
import { NotDone } from './notDone.ts'
import { IN_PLAN, planned, replanned } from './plan.ts'

export interface Works {
  readonly film: Film
  readonly rev: number
  readonly opening: string
  /** It is still the one that is open. */
  readonly open: boolean
  /** Throws Conflict; see FilmStore.refuseStale. */
  refuseStale: FilmStore['refuseStale']
  /** Throws where the code of the scene `id` is not to be changed from here. */
  refuseScene: (id: string) => void
  /** Throws where it cannot have such steps. */
  refuseSteps: (steps: readonly Step[]) => void
  perform: (steps: readonly Step[], label: string, more: { by: By, read?: number }) => void
}

export class FilmWorks implements Works {
  constructor(protected readonly bench: Bench, protected readonly store: FilmStore) {}

  get film(): Film { return this.store.film }
  get rev(): number { return this.store.rev }
  get opening(): string { return this.store.opening }
  get open(): boolean { return this.bench.state.store === this.store }

  refuseStale(read: number, by: By, touched?: readonly string[]): void {
    this.store.refuseStale(read, by, touched)
  }

  refuseScene(_id: string): void {}

  refuseSteps(_steps: readonly Step[]): void {}

  perform(steps: readonly Step[], label: string, more: { by: By, read?: number }): void {
    this.bench.perform(steps, label, more)
  }
}

/** What a plan is made of. */
const PLANNED: readonly Step['do'][] = ['add', 'change', 'remove', 'split', 'scene', 'redo']
/** What is heard is the song, and the mouth goes by it. */
const AS_HEARD = 'The rows sound and mouth are as they are heard: a plan does not change them. Do that without plan. Nothing was done.'
const HEARD: readonly string[] = ['sound', 'mouth']

export class PlanWorks extends FilmWorks {
  constructor(bench: Bench, store: FilmStore) {
    super(bench, store)
    this.refuseNone()
  }

  private refuseNone(): void {
    if (!this.store.film.plan) throw new NotDone('not_found', 'There is no plan: the user has taken it or put it away, or none was made. plan_film makes one. Nothing was done.')
  }

  override get film(): Film { return planned(this.store.film) }

  /** The user may leave parts out, or have them in again, meanwhile: that stays. */
  override refuseStale(read: number, by: By, touched?: readonly string[]): void {
    this.refuseNone()
    this.store.refuseStale(read, by, (touched ?? []).filter(id => !id.startsWith('film.')).flatMap(id => [id, `${IN_PLAN}${id}`]))
  }

  override refuseScene(id: string): void {
    if (this.store.film.scenes?.[id]) throw new NotDone('cannot_do', `Scene ${id} is the film’s own, and stays as it is while the user looks at the plan. Write a new one (code, or from) and put it there instead. Nothing was done.`)
  }

  override refuseSteps(steps: readonly Step[]): void {
    if (steps.some(step => step.do === 'add' && HEARD.includes(step.segment.row as never))) throw new NotDone('cannot_do', AS_HEARD)
    const wrong = steps.find(step => !PLANNED.includes(step.do))
    if (wrong) throw new NotDone('cannot_do', `A plan has segments and scenes only: ${wrong.do} is of the film itself. Do that without plan. Nothing was done.`)
  }

  override perform(steps: readonly Step[], label: string, { by, read }: { by: By, read?: number }): void {
    this.refuseNone()
    this.refuseSteps(steps)
    const { film } = this.store
    const was = planned(film)
    const next = done(was, steps, 'agent')
    const touched = touchedBetween(was, next)
    if (read !== undefined) this.refuseStale(read, by, touched)
    const rows = new Set([...was.segments, ...next.segments].filter(({ id }) => touched.includes(id)).map(({ row }) => row))
    if (HEARD.some(row => rows.has(row as never))) throw new NotDone('cannot_do', AS_HEARD)
    this.bench.perform([{ do: 'plan', plan: replanned(film, next) }], label, { by, also: touched.map(id => `${IN_PLAN}${id}`) })
  }
}
