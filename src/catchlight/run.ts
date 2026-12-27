// A Catchlight character moved through a film: drawn by Catchlight's own player, with the same to ask of it as of a
// figure of ours (../animate/figureRun.ts). What swings on it cannot be put back to how it was, so to go elsewhere it is
// run up to there from a little before. Played from the beginning, as for a film that is written, it is always the same;
// come to otherwise, to within what can be seen.

import type { Leans } from '../animate/camera.ts'
import type { Film } from '../animate/document.ts'
import type { Lack, Run } from '../animate/figureRun.ts'
import type { Moment } from '../animate/sample.ts'
import { LEANS } from '../animate/camera.ts'
import { changedFrom } from '../animate/changes.ts'
import { BREATH } from '../animate/document.ts'
import { cutBy, seenStep, STEP, stepOf, timeOf } from '../animate/cuts.ts'
import { blinksIn, momentOf } from '../animate/sample.ts'
import { canMove, Easing, poseOf, shutAt, withoutIn } from './pose.ts'
import { CatchlightRefused } from './read.ts'
import { type Box, Stepped } from './stepped.ts'

/** Room about what is drawn of it, by its size: it turns and leans past the sides, and rises past the top; its feet are to be seen whole. */
const ASIDE = 0.15
const ABOVE = 0.1
const BELOW = 0.02
/** Its own picture's height, pixels: its file has a measure of its own. */
const TALL = 2048
/** The longest side it is drawn at, pixels. */
const LARGEST = 4096
/** It is run up from so long before: long hair then hangs as it would, to a level of a colour or so. */
const RUN_UP = stepOf(4)
/** Where a film begins it has stood a whole breath. */
const FIRST = -stepOf(BREATH)
/** On a longer way than so many steps it is drawn no larger than this, pixels: no one sees it. */
const FAR = 8
const SMALL = 16
/** So many heads high, one is drawn from head to foot; by its shape, when it does not say what its head is. */
const HEADS = 4
const SLENDER = 2.5

/** Where the picture of one lies, in its own measure. */
export interface Room { left: number, top: number, width: number, height: number, /** From head to foot. */ whole: boolean }

/** The room for one that stands within `bounds`. */
export function roomFor([left, bottom, right, top]: Box, head: Box | null): Room {
  const [width, height] = [right - left, top - bottom]
  const whole = head ? height >= HEADS * (head[3] - head[1]) : height >= SLENDER * width
  return { left: left - ASIDE * width, top: top + ABOVE * height, width: width * (1 + 2 * ASIDE), height: height * (1 + ABOVE + (whole ? BELOW : 0)), whole }
}

/** Where one like it stands well in a film. */
export function standFor({ whole }: Pick<Room, 'whole'>): Film['stand'] {
  // One cut off at the waist stands lower than the frame's foot, or its cut edge would be seen as it moves.
  if (!whole) return { x: 0.5, y: 1.14, size: 1.21 }
  const all = 1 + ABOVE + BELOW
  return { x: 0.5, y: Math.round((0.985 + 0.94 * BELOW) * 1000) / 1000, size: Math.round(0.94 * all * 1000) / 1000 }
}

/** What a run needs of the player. */
export type Moving = Pick<Stepped, 'controls' | 'canvas' | 'lost' | 'largest' | 'bounds' | 'head' | 'set' | 'settle' | 'look' | 'resize' | 'step' | 'draw' | 'dispose'>

export class CatchlightRun implements Run {
  readonly without: readonly Lack[]
  readonly canvas = document.createElement('canvas')
  readonly size: { width: number, height: number }
  readonly face: Run['face']
  readonly leans: Leans
  readonly fills: Run['fills']
  get cut(): boolean {
    return !this.room.whole
  }
  readonly room: Room
  private readonly context = this.canvas.getContext('2d')!
  /** Which way it goes when its body is rolled: not all go the same. */
  private readonly lean: number
  private readonly easing = new Easing()
  private film: Film | null = null
  /** The step it stands at, counted from the film's beginning; null when it must be run up first. */
  private at: number | null = null
  /** The step it has moved on from without a break. */
  private begun = 0
  /** When it began to blink, a step; null when its eyes are open. */
  private blink: number | null = null
  private moment: Moment | null = null
  /** What is on the canvas, by step and size; and the size it is to be drawn at. */
  private shown = ''
  private wanted: readonly [number, number] = [1, 1]

  constructor(private readonly stepped: Moving) {
    const names = [...stepped.controls.keys()]
    if (!canMove(names)) throw new CatchlightRefused('still')
    const { bounds, head } = stepped
    if (!bounds) throw new CatchlightRefused('broken')
    this.without = withoutIn(names)
    const room = this.room = roomFor(bounds, head)
    const scale = TALL / room.height
    const [left, bottom, right, top] = bounds
    this.fills = { x: (left - room.left) / room.width, y: (room.top - top) / room.height, width: (right - left) / room.width, height: (top - bottom) / room.height }
    this.size = { width: Math.max(1, Math.round(room.width * scale)), height: TALL }
    // What is its head has the hair on it and the neck in it: its face is about so much of that.
    const [wide, high] = head ? [head[2] - head[0], head[3] - head[1]] : [0, 0]
    this.face = head && { x: (head[0] + 0.125 * wide - room.left) * scale, y: (room.top - head[3] + 0.22 * high) * scale, width: 0.75 * wide * scale, height: 0.63 * high * scale }
    stepped.look(room.left + room.width / 2, room.top - room.height / 2, room.height)
    this.lean = this.leaning()
    this.leans = this.measure(scale)
    this.fit(TALL)
  }

  static async make(bytes: Uint8Array, height?: number): Promise<CatchlightRun> {
    const stepped = await Stepped.make(bytes)
    try {
      const run = new CatchlightRun(stepped)
      if (height !== undefined) run.fit(height)
      return run
    } catch (error) {
      stepped.dispose()
      throw error
    }
  }

  /** Where the middle of its head is as `pose` has it. */
  private headAt(pose: Readonly<Record<string, number>>): { x: number, y: number } | null {
    this.stepped.set(pose)
    const { head } = this.stepped
    return head && { x: (head[0] + head[2]) / 2, y: (head[1] + head[3]) / 2 }
  }

  private leaning(): number {
    const [least, most] = [-1, 1].map(value => this.headAt({ body_roll: value }))
    this.stepped.set({ body_roll: 0 })
    return least && most && most.x < least.x ? -1 : 1
  }

  /** Has it lean each way, and looks where its head is then. */
  private measure(scale: number): Leans {
    const at = (driver: Moment['driver']) => this.headAt(poseOf({ driver, mouth: null }, { breath: 0, lean: this.lean }))
    const rest = at({})
    const leans: Leans = {}
    for (const name of LEANS) {
      const [least, most] = [at({ [name]: -1 }), at({ [name]: 1 })]
      const from = (to: { x: number, y: number }) => ({ x: (to.x - rest!.x) * scale, y: (rest!.y - to.y) * scale })
      if (rest && least && most) leans[name] = [from(least), from(most)]
    }
    at({})
    return leans
  }

  fit(height: number): void {
    const { size } = this
    const scale = Math.min(2, Math.max(16, height) / size.height, Math.min(LARGEST, this.stepped.largest) / Math.max(size.width, size.height))
    this.wanted = [Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale))]
  }

  /** No light falls on it. */
  async shade(): Promise<void> {}

  setFilm(film: Film): void {
    if (film === this.film) return
    const from = this.film ? changedFrom(this.film, film) : 0
    this.film = film
    if (from === Infinity) return
    if (this.at !== null && (from === 0 || this.at >= stepOf(from))) this.at = null
    this.shown = ''
  }

  get gone(): boolean {
    return this.stepped.lost
  }

  get time(): number | null {
    return this.at === null ? null : Math.max(0, this.at * STEP)
  }

  get driver(): Readonly<Record<string, unknown>> {
    return this.moment?.driver ?? {}
  }

  /** Nothing is kept to be shown meanwhile. */
  show(): null {
    return null
  }

  go(time: number, budget: number): boolean {
    if (!this.film) return false
    if (this.gone) throw new Error('figure-lost')
    const step = seenStep(this.film, time)
    // At a cut it stands anew.
    const start = Math.max(step <= RUN_UP ? FIRST : step - RUN_UP, cutBy(this.film, step) ?? FIRST)
    if (this.at === null || step < this.at || this.at < start || this.begun > start) this.begin(start)
    if (step - this.at! > FAR) this.stepped.resize(SMALL, SMALL)
    const until = performance.now() + budget
    while (this.at! < step) {
      this.advance()
      if (performance.now() >= until) break
    }
    if (this.at !== step) return false
    const { canvas, context, stepped, wanted: [width, height] } = this
    const picture = `${step} ${width} ${height}`
    if (picture === this.shown) return true
    stepped.resize(width, height)
    stepped.draw()
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    else context.clearRect(0, 0, width, height)
    context.drawImage(stepped.canvas, 0, 0)
    // Taken away as it was drawn, it is not on the picture.
    if (this.gone) throw new Error('figure-lost')
    this.shown = picture
    return true
  }

  /** Stands as the film has it at `step`, nothing on it swinging. */
  private begin(step: number): void {
    this.at = this.begun = step
    this.blink = null
    this.easing.rest(this.asked())
    this.stepped.set(this.easing.pose())
    this.stepped.settle()
  }

  private advance(): void {
    const step = this.at! += 1
    if (blinksIn(this.film!, (step - 1) * STEP, step * STEP)) this.blink = step
    const shut = this.blink === null ? undefined : shutAt((step - this.blink) * STEP)
    if (shut === undefined) this.blink = null
    this.easing.step(this.asked())
    this.stepped.set(this.easing.pose(shut))
    this.stepped.step()
  }

  /** What the film asks of it at the step it stands at. */
  private asked() {
    const time = this.at! * STEP
    this.moment = momentOf(this.film!, Math.max(0, timeOf(this.film!, this.at!)))
    return poseOf(this.moment, { breath: 0.5 - 0.5 * Math.cos(2 * Math.PI * time / BREATH), lean: this.lean })
  }

  dispose(): void {
    this.stepped.dispose()
  }
}
