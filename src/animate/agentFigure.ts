// What an AI does with the figure that is open to be changed (../figureDesk.ts): reads her pieces,
// changes them in the draft the user sees, looks at her as a save would make her, and saves her on
// this computer. Nothing here reaches the site.

import type { Change, Draft } from '../edits.ts'
import type { FigureDesk, FigureHands, FigureOut } from '../figureDesk.ts'
import type { Clash } from '../figureLog.ts'
import type { Figure, StudioHost } from '../host.ts'
import type { Held, Pose } from '../looking.ts'
import type { FigureStep } from './figureSteps.ts'
import type { By } from './filmStore.ts'
import { touchedBetween } from '../figureLog.ts'
import { AT_REST, canGesture, gesturesOf, handFor, headOf } from '../looking.ts'
import { drawSheet } from './figureSheet.ts'
import { canDo, figureDone } from './figureSteps.ts'
import { NotDone } from './notDone.ts'

/** How long (ms) the user is waited for. */
const HELD = 10_000

interface Asked { head?: 'straight' | Pose, face?: Held['face'], gesture?: Held['gesture'], hand?: Held['hand'] }
interface Look { poses?: readonly Asked[], view?: 'whole' | 'face' | 'piece', piece?: string, saved?: boolean, size?: number }
interface Done { data: Record<string, unknown>, image?: { type: string, data: string } }

/** As much of her as tells whether what was changed sits right, when nothing is asked for. */
const USUAL: readonly Asked[] = [{ head: 'straight' }, { head: 'turn-left' }, { head: 'turn-right' }, { head: 'pitch-down' }]

/** Why a step of the draft would be left out by a save; the others say it by their own names. */
const WHY: Record<string, string> = {
  'holds-others': 'Another piece is drawn only inside of it: take that off too.',
  'target-missing': 'It is not there any more, or what it was to be put by is not.',
  'out-of-range': 'It cannot go so far to the front or the back.',
  'too-many-parts': 'She has as many moving parts as there can be.',
}

const BUSY = {
  'moving': 'The user is doing something with the figure just now. Try again in a few seconds.',
  'under-a-sheet': 'The user has something open over the figure. Try again once they have closed it.',
  'painting': 'The user has painted on the figure that is open and not finished it. Ask them to finish or undo it.',
}

const revOf = ({ log }: FigureHands) => `${log.opening}.${log.rev}`

function refuseCut(by: By) {
  if (by.signal?.aborted) throw new Error('cut')
}

export class AgentFigure {
  /** Looks go one after another: what one is drawn from is gone when the next is made. */
  private looking: Promise<unknown> = Promise.resolve()

  constructor(private readonly host: StudioHost, private readonly desk: FigureDesk | null) {}

  private out(): { hands: FigureHands, out: FigureOut } {
    const hands = this.desk?.hands
    const out = hands?.read()
    if (!hands || !out) throw new NotDone('cannot_do', 'No figure is open to be changed. Open one with open_figure.')
    return { hands, out }
  }

  private async free(by: By, other = false) {
    const busy = await this.desk?.free(HELD, other)
    if (busy) throw new NotDone(busy === 'painting' ? 'cannot_do' : 'busy', BUSY[busy])
    refuseCut(by)
  }

  /** The revision `base` names of the figure as she is open now. */
  private read({ log }: FigureHands, out: FigureOut, base: string): number {
    const [opening, rev] = base.split('.')
    if (opening !== log.opening || !(Number(rev) >= 1 && Number(rev) <= log.rev)) throw new NotDone('changed_meanwhile', 'base_rev is not of the figure that is open now, or she was opened again since. Read her again with get_figure, by her key. Nothing was done.', { figure: out.figure.key, rev: `${log.opening}.${log.rev}` })
    return Number(rev)
  }

  /** Which figure is open, in short. */
  shortly(): Record<string, unknown> | null {
    const hands = this.desk?.hands
    const out = hands?.read()
    return hands && out ? { key: out.figure.key, source_name: out.name, rev: revOf(hands), unsaved: out.unsaved } : null
  }

  /** The key of the figure that is open and the package she is shown as. */
  get opened(): { key: string, name: string, version: string, versions: readonly string[] } | null {
    const out = this.desk?.hands?.read()
    return out ? { key: out.figure.key, name: out.name, version: out.version, versions: out.figure.versions } : null
  }

  /** What there is to change of the figure that is open. */
  async told(): Promise<Record<string, unknown>> {
    const { hands, out } = this.out()
    const { rows, draft, editable, unsaved, loose, figure } = out
    const rev = revOf(hands)
    const { opening, lately } = hands.log
    if (!editable) return { can_be_changed: false, how: 'She was changed elsewhere, on a package that is not here: she can only be looked at.' }
    // The package's own, which is not what a piece painted over is turned from.
    const colours = new Map(await Promise.all(rows.map(async row => [row.target, canDo(row).includes('colour') && !draft.changes[row.target]?.redrawn ? await out.colourOf(row).then(colour => colour ?? 'grey', () => undefined) : undefined] as const)))
    // Those that can be changed are among the pieces already.
    const changeable = new Set(rows.filter(row => canDo(row).length > 0).map(({ target }) => target))
    return {
      rev,
      unsaved,
      ...(figure.site ? { on_the_site: true } : {}),
      ...(loose ? { not_saved_yet: 'The user has moved bones, which neither a save nor look_figure takes in yet. They stay in the draft.' } : {}),
      pieces: rows.map(row => {
        const change = draft.changes[row.target]
        return {
          id: row.target, source_name: out.called(row), kind: row.role, ...(row.side ? { side: row.side } : {}),
          ...(colours.get(row.target) ? { own_colour: colours.get(row.target) } : {}),
          can: canDo(row).filter(what => what !== (change?.removed ? 'take_off' : 'put_on')),
          ...(row.arms || row.holdsSkin ? {} : { motion: row.mixedParts ? 'several' : row.motion?.motion ?? 'none' }),
          ...(row.mixedParts ? { how: 'Its parts hang from different places: motion can only be none, or reset.' } : {}),
          ...(change ? { changed: plain(change) } : {}),
        }
      }),
      order_by: out.references.filter(name => !changeable.has(name)),
      ...((draft.added?.length ?? 0) > 0 ? { added_by_the_user: draft.added!.map(({ target, label }) => ({ id: target, source_name: label })) } : {}),
      lately: lately.map(({ rev, by, label, touched, back }) => ({ rev: `${opening}.${rev}`, by: by.name ?? 'the user', label, ...(back ? { taken_back: true } : {}), touched: touched.slice(0, 8) })),
    }
  }

  /** `free`: whether the user can be taken from the film, where they may have begun to move something meanwhile. */
  async open(figure: Figure, by: By, free: () => Promise<boolean>): Promise<Done> {
    const hands = this.desk?.hands
    if (!hands) throw new NotDone('busy', 'The studio is still opening. Try again in a few seconds.')
    const other = this.opened?.key !== figure.key
    await this.free(by, other)
    if (other) await hands.open(figure, by.signal)
    const away = await free()
    refuseCut(by)
    if (away) this.desk!.onShow()
    return { data: { key: figure.key, source_name: this.out().out.name, ...await this.told() } }
  }

  async edit({ base_rev, label, dry_run = false, steps }: { base_rev: string, label: string, dry_run?: boolean, steps: FigureStep[] }, by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    if (!out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
    const read = this.read(hands, out, base_rev)
    const done = (draft: Draft) => figureDone(draft, out.rows, out.references, steps)
    const after = done(out.draft)
    const touched = touchedBetween(out.draft, after)
    refuseClash(out, hands.log.since(read, by, touched))
    if (!dry_run && touched.length > 0) hands.change(by, label.trim() || 'change', done)
    const names = new Map(out.rows.map(row => [row.target, out.called(row)]))
    return {
      data: {
        rev: revOf(hands),
        ...(dry_run ? { dry_run: true } : {}),
        changed: touched.map(id => ({ id, source_name: names.get(id), ...(after.changes[id] ? { changed: plain(after.changes[id]) } : { changed: null }) })),
        how: touched.length === 0 ? 'Nothing is otherwise than it was.' : dry_run ? 'Nothing was changed.' : 'Look at her with look_figure.',
      },
    }
  }

  look(asked: Look): Promise<Done> {
    const looked = this.looking.then(() => this.picture(asked))
    this.looking = looked.catch(() => {})
    return looked
  }

  private async picture({ poses = USUAL, view = 'whole', piece, saved = false, size = 1200 }: Look): Promise<Done> {
    const { hands, out } = this.out()
    const layers = view === 'piece' ? out.rows.find(({ target }) => target === piece)?.layers : undefined
    if (view === 'piece' && !layers) throw new NotDone(piece === undefined ? 'bad_value' : 'not_found', piece === undefined ? 'piece is needed for the view piece.' : `There is no piece ${piece}. get_figure lists them.`)
    const gestures = gesturesOf(out.playback)
    const helds = poses.map(({ head = 'straight', face = 'rest', gesture = 'rest', hand }): Held => {
      const by = hand ?? handFor(gestures, gesture, 'both')
      if (by === null || !canGesture(gestures, gesture, by)) throw new NotDone('cannot_do', `The gesture ${gesture} was not drawn for ${hand === undefined || hand === 'both' ? 'both hands' : `the hand ${hand}`}. Drawn: L ${gestures.L.join(', ') || 'none'}; R ${gestures.R.join(', ') || 'none'}.`)
      return { ...AT_REST, ...(head === 'straight' ? {} : headOf(head)), face, gesture, hand: by }
    })
    const names = poses.map(({ head = 'straight', face, gesture }) => [head, face, gesture].filter(name => name && name !== 'rest').join(', '))
    const rev = revOf(hands)
    const { id, leftOut, notes } = saved ? { id: out.version, leftOut: [], notes: [] } : await hands.made()
    const image = await drawSheet(this.host, id, helds, names, { view, layers, playback: out.playback, size })
    return { data: { rev, showing: saved || !out.unsaved ? 'as she is saved' : 'with what is unsaved', pictures: names, ...toldOf(leftOut, notes) }, image }
  }

  async save({ base_rev, name }: { base_rev: string, name?: string }, by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    if (!out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
    refuseClash(out, hands.log.since(this.read(hands, out, base_rev), by))
    const made = await hands.save(by, name)
    if (!made) throw new NotDone('cannot_do', 'Nothing of her is unsaved.')
    const { figure, leftOut, notes, known } = made
    return {
      data: {
        rev: revOf(hands), key: figure.key, source_name: figure.name, version: figure.versions[figure.shown ?? figure.versions.length - 1], versions: figure.versions.length, ...toldOf(leftOut, notes),
        how: out.figure.site
          ? `She is saved on this computer, ${known ? 'as a new version of the figure that was here already' : 'as a figure'} under key. The site still has her as before, and the draft of the site’s stays open: the user presses save there to have it on the site.`
          : 'A film goes on with the version it was given: open_project with her key puts this one in.',
      },
    }
  }

  async undo(by: By): Promise<Done> {
    await this.free(by)
    const { hands, out } = this.out()
    const own = hands.log.own(by)
    if (!own) throw new NotDone('cannot_do', 'There is no change of yours to her left to undo.')
    refuseClash(out, own.clash)
    hands.back(by, own.label, own.without)
    own.taken()
    return { data: { rev: revOf(hands), undone: own.label } }
  }
}

function refuseClash({ figure }: FigureOut, clash: readonly Clash[]) {
  if (clash.length > 0) throw new NotDone('changed_meanwhile', 'The same was changed since you read her. Read her again with get_figure, by her key, and decide from what is there now; when in doubt, ask the user. Nothing was done.', { figure: figure.key, changed: clash.slice(0, 20) })
}

function toldOf(leftOut: readonly { do: string, piece: string, why: string }[], notes: readonly string[]): Record<string, unknown> {
  return { ...(leftOut.length > 0 ? { not_done: leftOut.map(({ why, ...each }) => ({ ...each, why, ...(WHY[why] ? { how: WHY[why] } : {}) })) } : {}), ...(notes.length > 0 ? { notes } : {}) }
}

/** A change for an AI to read, in the words of edit_figure. */
function plain({ removed, name, recolor, order, motion, redrawn }: Change): Record<string, unknown> {
  return {
    ...(removed ? { taken_off: true } : {}),
    ...(name === undefined ? {} : { source_name: name }),
    ...(recolor ? { colour: { hue: recolor.hue, saturation: recolor.saturation, lightness: recolor.lightness, ...(recolor.tint ? { tint: recolor.tint.color, tint_strength: recolor.tint.strength } : {}) } } : {}),
    ...(order ? { order } : {}),
    ...(motion === undefined ? {} : { motion: motion === null ? 'none' : { motion: motion.motion, stiffness: motion.stiffness, weight: motion.weight } }),
    ...(redrawn ? { drawn_over_by_the_user: true } : {}),
  }
}
