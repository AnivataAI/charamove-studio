// Where an AI reaches the figure that is open: the figure's workspace puts its hands here, and what
// an AI has done to the figure (animate/agentFigure.ts) goes through them, on the draft the user sees.

import type { Whence } from './livliv/take'
import type { By } from './animate/filmStore'
import type { Draft, PieceRow, Playback, Step } from './edits'
import type { FigureLog } from './figureLog'
import type { Copying, Figure } from './host'
import type { Laid } from './animate/figurePaint'
import type { Held } from './looking'
import type { SiteState } from './site'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** What the user has before them of the figure that is open. */
export interface OnScreen {
  /** The piece chosen to be changed. */
  chosen: string | null
  /** Which bones that are of no piece are out. */
  bones?: 'face' | 'turns' | 'arms'
  tool: 'pick' | 'add' | 'brush' | 'joint'
  /** Which package of hers is looked at. */
  showing: 'saved' | 'draft' | 'trial'
  held: Held
  /** What the studio says over her. */
  messages: readonly string[]
}

/** Where something is on her canvas, pixels. */
export interface Placed { x: number, y: number, w: number, h: number }

/** The figure that is open. */
export interface FigureOut {
  figure: Figure
  name: string
  /** The package shown. */
  version: string
  editable: boolean
  /** Something is not saved. */
  unsaved: boolean
  /** Her pieces, by the names they have in the draft. */
  rows: readonly PieceRow[]
  /** What a piece is called on the screen, hers or another figure's. */
  called: (row: PieceRow) => string
  /** The colour a piece of the package is mostly in, #rrggbb; null: it is grey, black or white. */
  colourOf: (row: PieceRow) => Promise<string | null>
  /** Where layers of the package are drawn, without what is clear about them; null: nothing of them is, or it is not known. */
  whereOf: (layers: readonly string[]) => Promise<Placed | null>
  onScreen: OnScreen
  /** What saving left out of the version shown, as the user was told. */
  leftOut: readonly string[]
  /** What one added is called that was given no name. */
  nameless: string
  /** What a piece may be put in front of or behind. */
  references: readonly string[]
  draft: Draft
  /** What she was saved with, on that same package. */
  saved: Draft
  /** The package she is changed on, with what was split off cut out. */
  playback: Playback
  /** What her base is kept by: the package she is changed on, before anything was split off. */
  base: string
  /** What `playback` is kept by: her base, or that with what was split off cut out. */
  ground: string
}

/** A step of the draft that was not done, by the edit program's word for why; `step`: the step itself. */
export interface LeftOut { do: string, piece: string, why: string, step?: Step }

/** Pictures of layers written to be drawn over, each with one of all of her there to draw by; `held`: the layers that cannot be, for the pieces they hold part of. */
export interface LayersOut { written: { layer: string, path: string, guide: string }[], held: { layer: string, pieces: string[] }[] }

/** What is done with figures beside changing one. */
export type Managed =
  | { do: 'rename', figure: Figure, name: string }
  | { do: 'aside', figure: Figure, aside: boolean }
  /** Of the one that is open, on this computer. */
  | { do: 'use', version: string }
  | { do: 'discard' }
  | { do: 'import', path: string }
  /** A LivLiv character made a figure of. */
  | { do: 'convert', whence: Whence }

/** What is the user's to say yes to: it cannot be taken back, is seen by others, or costs them. */
export type Asked =
  | { what: 'remove', figure: Figure }
  | { what: 'save-to-site' }
  | { what: 'use-on-site', version: string }
  | { what: 'repaint', row: PieceRow, layer: string, words: string }
/** `failed`: they said yes and it could not be done. */
export type Answered = 'yes' | 'no' | 'failed'
/** `why`: what they were told of that. `words`: those by which the image service drew what is on her now. */
export interface Answer { answered: Answered, why?: string, words?: string }

/** Lays the package that layers are drawn over on when the draft is `draft`. */
export type Lay = (draft: Draft) => Promise<Laid>

export interface FigureHands {
  log: FigureLog
  read: () => FigureOut | null
  /** What the user is in the middle of with her, by its code; null: nothing. `other`: another figure is to be opened. */
  busy: (other: boolean) => 'moving' | 'under-a-sheet' | 'painting' | null
  open: (figure: Figure, signal: AbortSignal | undefined) => Promise<void>
  /** Until what the pieces added ask for is drawn and how large they are is known, as far as it can be. */
  ready: () => Promise<void>
  change: (by: By, label: string, make: (draft: Draft) => Draft) => void
  /** Takes back a change, as `change` makes one. */
  back: (by: By, label: string, make: (draft: Draft) => Draft) => void
  /** Writes the pictures of layers of a piece into `dir`, as the draft leaves them, to be drawn over; no more once `signal` says so. */
  takeLayers: (row: PieceRow, layers: readonly string[], dir: string, signal: AbortSignal | undefined) => Promise<LayersOut>
  /** Does `work`, and nothing else meanwhile; it is given what lays the package layers are drawn over on, which is there until the next is laid or the work is done. */
  onGround: <T>(work: (lay: Lay) => Promise<T>) => Promise<T>
  /** The package she would be saved as. */
  made: () => Promise<{ id: string, leftOut: LeftOut[], notes: string[] }>
  /** Does `what`; gives the figure it brought, if it did, and why what was unsaved on her in a project did not come. */
  manage: (by: By, label: string, what: Managed) => Promise<Figure & { draftLeft?: 'mine' | 'room' } | null>
  /** Asks the user, in a sheet of the studio's own that says who asks, and does it when they say yes. `held`: they were not asked, since the layer holds part of these pieces. */
  ask: (by: By, asked: Asked) => Promise<Answer | { held: string[] }>
  /** Whether an image service is connected. */
  painter: () => boolean
  /** Whether something is unsaved on `figure`. */
  unsavedOn: (figure: Figure) => boolean
  /** Chooses a piece, for the user to see. */
  choose: (piece: string) => void
  /** Reads the site's figures again: what came of it. */
  refresh: () => Promise<SiteState>
  /** Writes her as a project into `dir`, with all her versions and what is unsaved; gives where. */
  project: (dir: string, how: Copying) => Promise<{ path: string, left: number }>
  /** Saves her on this computer; null when nothing is unsaved. `known`: that figure was on this computer already. */
  save: (by: By, name: string | undefined) => Promise<{ figure: Figure, leftOut: LeftOut[], notes: string[], known: boolean } | null>
}

export class FigureDesk {
  hands: FigureHands | null = null
  /** Has the page show the figure's workspace, unless something is open over what it shows; says whether it does. */
  onShow: () => boolean = () => true
  /** Which workspace is in front, and the language the studio speaks. */
  about: () => { front: 'figure' | 'film', language: string } | null = () => null
  /** Told of figures that came in a project: the page lists them. */
  came: (figures: readonly Figure[]) => Promise<void> = async () => {}
  /** The figures being removed, by key, and those that were: none is put in a film any more. */
  readonly gone = new Set<string>()
  /** The packages the film that is open has or may step back to: they are not removed. */
  filmed: () => readonly string[] = () => []
  private held = false

  hold(held: boolean) {
    this.held = held
  }

  /** Resolves with null once the user is in the middle of nothing, or with what it still is after `within` ms. */
  async free(within: number, other = false): Promise<ReturnType<FigureHands['busy']>> {
    const until = performance.now() + within
    const busy = () => (this.held ? 'moving' : this.hands?.busy(other) ?? null)
    while (busy() && performance.now() < until) await new Promise(rested => setTimeout(rested, 50))
    return busy()
  }
}

/** Puts the page's `hands` on the desk, those of the latest render whenever they are used, and has the log see each draft. */
export function useHands(desk: FigureDesk, hands: FigureHands, of: string | null, draft: Draft, shown: boolean): void {
  const latest = useRef(hands)
  latest.current = hands
  const { log } = hands
  useLayoutEffect(() => log.see(of, draft), [log, of, draft])
  useEffect(() => {
    const own: FigureHands = {
      log,
      read: () => latest.current.read(),
      busy: other => latest.current.busy(other),
      open: (...asked) => latest.current.open(...asked),
      ready: () => latest.current.ready(),
      change: (...asked) => latest.current.change(...asked),
      back: (...asked) => latest.current.back(...asked),
      takeLayers: (...asked) => latest.current.takeLayers(...asked),
      onGround: work => latest.current.onGround(work),
      made: () => latest.current.made(),
      manage: (...asked) => latest.current.manage(...asked),
      ask: (...asked) => latest.current.ask(...asked),
      painter: () => latest.current.painter(),
      unsavedOn: figure => latest.current.unsavedOn(figure),
      choose: piece => latest.current.choose(piece),
      refresh: () => latest.current.refresh(),
      project: (...asked) => latest.current.project(...asked),
      save: (...asked) => latest.current.save(...asked),
    }
    desk.hands = own
    return () => { if (desk.hands === own) desk.hands = null }
  }, [desk, log])
  useEffect(() => {
    if (!shown) return
    const [down, up] = [() => desk.hold(true), () => desk.hold(false)]
    window.addEventListener('pointerdown', down, true)
    for (const over of ['pointerup', 'pointercancel']) window.addEventListener(over, up, true)
    // The window's own, not that of a field in it, which pressing on her takes the focus from.
    window.addEventListener('blur', up)
    return () => {
      up()
      window.removeEventListener('pointerdown', down, true)
      for (const over of ['pointerup', 'pointercancel']) window.removeEventListener(over, up, true)
      window.removeEventListener('blur', up)
    }
  }, [desk, shown])
}
