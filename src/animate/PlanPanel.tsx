// A plan that an AI laid before the user (plan.ts), in the place of what there is to change: the parts of the song with what
// each would look like, which of them go in, and what is still to be otherwise.

import type { Bench, BenchState } from './bench'
import type { Film, Scene, Segment } from './document'
import type { PartNow } from './plan'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, IconButton } from '../controls'
import { copy } from '../copy'
import { addRemark, dropRemarks, ofFilm } from '../remarks'
import { usePlanRemarks } from '../RemarkStage'
import { words } from './copy'
import { endOf } from './document'
import { partsNow, planned, takenIn, withPart } from './plan'
import { clock } from './Timeline'

const WHOLE = { x: 0, y: 0, w: 1, h: 1 }
/** What each is drawn as large as, in the picture's own pixels, and how long (ms) nothing is changed before they are. */
const [WIDE, HIGH, SETTLED] = [156, 104, 500]
/** What goes on for less than this (s) into a part is of the going over to it. */
const LITTLE = 2

/** What there is of the picture at a moment: the same things while it looks the same. */
type There = readonly (Film['fades'] | Film['figure'] | Film['others'] | Film['stand'] | Film['captions'] | Film['lettering'] | Segment | Scene | string | number)[]
const thereAt = (film: Film, at: number): There => [
  at, film.figure, film.others, film.stand, film.captions, film.lettering, film.fades, film.frame.width, film.frame.height, film.frame.background, film.order?.join(),
  ...film.segments.filter(segment => segment.row !== 'sound' && at >= segment.start && at < endOf(segment)).flatMap(segment => [segment, ...(segment.scene ? [film.scenes?.[segment.scene]] : [])]),
]
const alike = (a: There | undefined, b: There) => a?.length === b.length && b.every((each, index) => each === a[index])

/** Where `part` is gone to: its beginning, or once what goes over from the one before it is over. */
const goesTo = (film: Film, { from, to }: PartNow): number => {
  const over = film.segments.filter(segment => segment.row === 'front' && segment.start < from && endOf(segment) > from && endOf(segment) - from < LITTLE)
  return Math.min((from + to) / 2, Math.max(from, ...over.map(endOf)))
}
const seenAt = (part: PartNow) => part.at ?? (part.from + part.to) / 2

/** The pictures of the parts, kept while the film is open. */
class Pictures {
  private readonly had = new Map<string, { there: There, picture: HTMLCanvasElement }>()
  private film = ''
  private going = false
  private wanted: { film: Film, parts: readonly PartNow[], tell: () => void } | null = null

  constructor(private readonly bench: Bench) {}

  of(film: Film, part: PartNow): HTMLCanvasElement | null {
    return this.film === film.id ? this.had.get(part.id)?.picture ?? null : null
  }

  /** Draws those of `parts` that look otherwise by now, telling of each; what is asked for meanwhile comes after. An error leaves them as they were. */
  async draw(film: Film, parts: readonly PartNow[], tell: () => void): Promise<void> {
    this.wanted = { film, parts, tell }
    if (this.going) return
    this.going = true
    try {
      while (this.wanted) {
        const { film, parts, tell } = this.wanted
        this.wanted = null
        // One that failed is tried once more; what was asked for meanwhile is drawn all the same.
        await this.drawn(film, parts, tell).catch(() => (this.wanted ? undefined : this.drawn(film, parts, tell))).catch(error => { console.error(error) })
      }
    } finally {
      this.going = false
    }
  }

  private async drawn(film: Film, parts: readonly PartNow[], tell: () => void): Promise<void> {
    if (this.film !== film.id) this.had.clear()
    this.film = film.id
    const other = parts.map(part => ({ part, there: thereAt(film, seenAt(part)) })).filter(({ part, there }) => !alike(this.had.get(part.id)?.there, there))
    if (other.length === 0) return
    const { width, height } = film.frame
    const near = Math.min(WIDE / width, HIGH / height)
    await this.bench.looker.look(this.bench, {
      times: other.map(({ part }) => Math.min(film.seconds - 0.001, seenAt(part))), view: 'whole', size: 2000, instead: film,
      each: (index, frame) => {
        const picture = document.createElement('canvas')
        picture.width = Math.round(width * near)
        picture.height = Math.round(height * near)
        const context = picture.getContext('2d')!
        context.imageSmoothingQuality = 'high'
        context.drawImage(frame, 0, 0, picture.width, picture.height)
        if (this.film === film.id) this.had.set(other[index].part.id, { there: other[index].there, picture })
        tell()
      },
    })
  }
}
const pictures = new WeakMap<Bench, Pictures>()
const picturesOf = (bench: Bench): Pictures => pictures.get(bench) ?? pictures.set(bench, new Pictures(bench)).get(bench)!

function Picture({ of }: { of: HTMLCanvasElement | null }) {
  const here = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!of || !here.current) return
    here.current.width = of.width
    here.current.height = of.height
    here.current.getContext('2d')!.drawImage(of, 0, 0)
  }, [of])
  return <span className="picture">{of && <canvas ref={here} />}</span>
}

export function PlanPanel({ bench, state, film, chosen, onChoose, onTaken, onError }: {
  bench: Bench
  state: BenchState
  /** The film itself, with its plan. */
  film: Film
  /** The part that is looked at, by id. */
  chosen: string | null
  onChoose: (id: string | null) => void
  onTaken: () => void
  onError: (error: unknown) => void
}) {
  const plan = film.plan!
  const parts = useMemo(() => partsNow(film), [film])
  const all = usePlanRemarks(ofFilm(film.id))
  const part = parts.find(({ id }) => id === chosen)
  const [said, setSaid] = useState('')
  const [, drawn] = useState(0)
  const shots = picturesOf(bench)
  const next = planned(film)
  const still = !state.playing && !state.exporting && !state.loading && !state.joining
  useEffect(() => {
    if (!still) return
    let off = false
    const settled = setTimeout(() => { shots.draw(next, parts, () => { if (!off) drawn(count => count + 1) }).catch(error => console.error(error)) }, SETTLED)
    return () => {
      off = true
      clearTimeout(settled)
    }
  }, [shots, next, parts, still])
  const act = (steps: () => Parameters<Bench['perform']>[0], label: string) => {
    try {
      bench.perform(steps(), label)
      return true
    } catch (error) {
      onError(error)
      return false
    }
  }
  const go = (part: PartNow) => {
    onChoose(part.id === chosen ? null : part.id)
    if (part.id !== chosen) bench.seek(goesTo(next, part))
  }
  const ask = () => {
    const words = said.trim()
    if (!words) return
    addRemark(ofFilm(film.id), { words, area: WHOLE, at: part ? seenAt(part) : 0, plan: part?.id ?? true })
    setSaid('')
  }
  const nameOf = ({ from, to, name }: PartNow) => `${clock(from, false)}–${clock(to, false)}${name ? ` ${name}` : ''}`
  const notes = (of: (plan: string | true) => boolean) => all.filter(({ plan }) => of(plan!)).map(remark => (
    <p key={remark.id} className={remark.done ? 'asked done' : 'asked'}>
      <span>{remark.done && '✓ '}{remark.words}{remark.done && remark.said && <small>{remark.said}</small>}</span>
      <IconButton icon="close" name={words.planUnsay} tipAt="end" onClick={() => dropRemarks(ofFilm(film.id), ({ id }) => id === remark.id)} />
    </p>
  ))
  const known = new Set<string | true>(parts.map(({ id }) => id))
  return (
    <aside className="panel film-panel plan-panel" aria-label={words.plan}>
      <header>
        <h2 title={plan.title}>{plan.title}</h2>
        {plan.idea && <p className="hint">{plan.idea}</p>}
      </header>
      <div className="panel-body">
        <ul>
          {parts.map(part => (
            <li key={part.id} className={`${part.id === chosen ? 'chosen' : ''}${part.on ? '' : ' out'}`}>
              <button type="button" aria-pressed={part.id === chosen} onClick={() => go(part)}>
                <Picture of={shots.of(film, part)} />
                <span>
                  <small>{nameOf(part)}</small>
                  <b>{part.picture}</b>
                  {part.why && <small>{part.why}</small>}
                  {part.changed && <small className="changed">{words.planChanged}</small>}
                </span>
              </button>
              <input type="checkbox" className="check" aria-label={`${words.planTake} ${nameOf(part)}`} title={words.planTake} checked={part.on} onChange={event => act(() => withPart(film, part.id, event.target.checked), 'plan-part')} />
              {notes(of => of === part.id)}
            </li>
          ))}
        </ul>
        {notes(of => of === true || !known.has(of))}
      </div>
      <footer>
        {all.some(({ done }) => !done) && <p className="hint">{copy.remarksAsk}</p>}
        <form onSubmit={event => { event.preventDefault(); ask() }}>
          <input className="input" maxLength={500} aria-label={words.planSay} placeholder={part ? words.planSayOf(nameOf(part)) : words.planSay} value={said} onChange={event => setSaid(event.target.value)} />
          {said.trim() && <Button onClick={ask}>{copy.remarkAdd}</Button>}
        </form>
        <div>
          <Button wide onClick={() => act(() => [{ do: 'plan', plan: null }], 'plan-away')}>{words.planAway}</Button>
          <Button wide main disabled={!parts.some(({ on }) => on)} onClick={() => { if (act(() => takenIn(film, { her: state.her?.run }), 'plan-in')) onTaken() }}>{words.planIn}</Button>
        </div>
      </footer>
    </aside>
  )
}
