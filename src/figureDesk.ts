// Where an AI reaches the figure that is open: the figure's workspace puts its hands here, and what
// an AI has done to the figure (animate/agentFigure.ts) goes through them, on the draft the user sees.

import type { By } from './animate/filmStore'
import type { Draft, PieceRow, Playback } from './edits'
import type { FigureLog } from './figureLog'
import type { Figure } from './host'
import { useEffect, useLayoutEffect, useRef } from 'react'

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
  /** What one added is called that was given no name. */
  nameless: string
  /** What a piece may be put in front of or behind. */
  references: readonly string[]
  draft: Draft
  /** The package she is changed on. */
  playback: Playback
}

/** A step of the draft that was not done, by the edit program's word for why. */
export interface LeftOut { do: string, piece: string, why: string }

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
  /** The package she would be saved as. */
  made: () => Promise<{ id: string, leftOut: LeftOut[], notes: string[] }>
  /** Saves her on this computer; null when nothing is unsaved. `known`: that figure was on this computer already. */
  save: (by: By, name: string | undefined) => Promise<{ figure: Figure, leftOut: LeftOut[], notes: string[], known: boolean } | null>
}

export class FigureDesk {
  hands: FigureHands | null = null
  /** Has the page show the figure's workspace. */
  onShow: () => void = () => {}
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
      made: () => latest.current.made(),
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
