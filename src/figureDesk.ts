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
  /** Bones the user has moved, which no save holds yet, nor a look. */
  loose: boolean
  /** Her pieces, by the names they have in the draft. */
  rows: readonly PieceRow[]
  /** What a piece is called on the screen. */
  called: (row: PieceRow) => string
  /** The colour a piece of the package is mostly in, #rrggbb; null: it is grey, black or white. */
  colourOf: (row: PieceRow) => Promise<string | null>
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
  /** Whether the user is in the middle of something with her. */
  busy: () => boolean
  open: (figure: Figure, signal: AbortSignal | undefined) => Promise<void>
  change: (by: By, label: string, make: (draft: Draft) => Draft) => void
  /** Takes back a change, as `change` makes one. */
  back: (by: By, label: string, make: (draft: Draft) => Draft) => void
  /** The package she would be saved as. */
  made: () => Promise<{ id: string, leftOut: LeftOut[], notes: string[] }>
  /** Saves her on this computer; null when nothing is unsaved. */
  save: (by: By, name: string | undefined) => Promise<{ figure: Figure, leftOut: LeftOut[], notes: string[] } | null>
}

export class FigureDesk {
  hands: FigureHands | null = null
  /** Has the page show the figure's workspace. */
  onShow: () => void = () => {}
  private held = false

  hold(held: boolean) {
    this.held = held
  }

  /** Resolves once nothing is held or going on: false when it still is after `within` ms. */
  async free(within: number): Promise<boolean> {
    const until = performance.now() + within
    const busy = () => this.held || this.hands?.busy() === true
    while (busy() && performance.now() < until) await new Promise(rested => setTimeout(rested, 50))
    return !busy()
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
      busy: () => latest.current.busy(),
      open: (...asked) => latest.current.open(...asked),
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
    for (const over of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(over, up, true)
    return () => {
      up()
      window.removeEventListener('pointerdown', down, true)
      for (const over of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(over, up, true)
    }
  }, [desk, shown])
}
