// Catchlight's player, gone through step by step by a clock of ours: its own goes by the window's. It is moved by its
// params, all at once, and always drawn with WebGL2, whose picture can be copied as soon as it is drawn, always the same.

import init, { Gpu, Player, Viewport } from '@catchlight/player/wasm'
import { lend } from './lend.ts'
import { CONTROLS } from './pose.ts'
import { CatchlightRefused } from './read.ts'

/** How long a step is on the player's clock, ms: the same to the last digit wherever in time. */
const STEP = Math.round(1000 / 60 * 2 ** 20) / 2 ** 20

/** So many params one may have: each is tried with each control, while the window waits. */
const MOST_PARAMS = 4096

/** A param that a control moves, and where to when the control is at −1, 0 and 1. */
interface Moved { param: string, stops: readonly [number, number, number] }

let ready: Promise<unknown> | null = null
let last: Promise<unknown> = Promise.resolve()

/** Its player, with its graphics on `canvas`: it would take WebGPU where there is some, so for that long there is none. One at a time. */
function graphicsOn(canvas: HTMLCanvasElement): Promise<Gpu> {
  const next = last.then(() => lend(navigator, { gpu: undefined }, () => Gpu.acquire(canvas))).catch((error) => {
    free(canvas)
    throw new Error('figure-lost', { cause: error })
  })
  last = next.catch(() => {})
  return next
}

export type Box = readonly [number, number, number, number]

export class Stepped {
  /** Its controls that move something, by name. */
  readonly controls: ReadonlyMap<string, readonly Moved[]>
  private taken = false
  /** What it asked the window to call it back for. */
  private wanted: FrameRequestCallback | null = null
  private now = 0

  private constructor(readonly canvas: HTMLCanvasElement, private readonly gpu: Gpu, private readonly player: Player, private readonly view: Viewport) {
    canvas.addEventListener('webglcontextlost', () => { this.taken = true })
    this.controls = this.found()
  }

  static async make(bytes: Uint8Array): Promise<Stepped> {
    await (ready ??= init().catch((error) => { ready = null; throw error }))
    const canvas = Object.assign(document.createElement('canvas'), { width: 16, height: 16 })
    const gpu = await graphicsOn(canvas)
    let [player, view]: [Player?, Viewport?] = []
    try {
      try {
        player = new Player(bytes)
      } catch (error) {
        // It tells why in words only.
        throw new CatchlightRefused(/unsupported .*version/i.test(String(error)) ? 'newer' : /limit|exceed|too (large|many)/i.test(String(error)) ? 'large' : 'broken', error)
      }
      view = new Viewport(gpu, player, canvas)
      const stepped = new Stepped(canvas, gpu, player, view)
      view.setTransparent()
      stepped.within(() => view!.start())
      // What cannot be drawn, a picture that is damaged, it says nowhere but here, at once. That what was drawn is
      // then long in coming tells of the computer, not of the file.
      let drawn: Promise<unknown> | undefined
      try {
        drawn = view.readback()
      } catch (error) {
        if (!stepped.lost) throw new CatchlightRefused('broken', error)
      }
      await drawn?.catch(() => {})
      if (stepped.lost) throw new Error('figure-lost')
      return stepped
    } catch (error) {
      free(canvas, view, player, gpu)
      throw error
    }
  }

  /** Its graphics were taken away. The window tells of it only later; asked, they tell at once. */
  get lost(): boolean {
    return this.taken ||= this.canvas.getContext('webgl2')?.isContextLost() ?? true
  }

  /** The largest it can be drawn, pixels. */
  get largest(): number {
    return this.gpu.maxSize()
  }

  /** What is drawn of it as it stands, left, bottom, right and top, in its own measure, up being more. */
  get bounds(): Box | null {
    return box(this.player.bounds())
  }

  /** And its head, when it says what that is. */
  get head(): Box | null {
    return box(this.player.zoneBounds('head'))
  }

  /** Has it stand as `values` say, by control, from −1 to 1. */
  set(values: Readonly<Record<string, number>>): void {
    for (const [name, value] of Object.entries(values)) {
      for (const { param, stops: [least, none, most] } of this.controls.get(name) ?? []) void this.player.setParam(param, none + (value < 0 ? (none - least) : (most - none)) * value)
    }
    // Params are only noted; this has it stand so, without any time going by. (There are no inputs to clear.)
    this.player.clearInputs()
  }

  /** What swings on it hangs still, as it stands. */
  settle(): void {
    this.player.setMotionPaused(true)
    this.player.setMotionPaused(false)
  }

  /** What is seen: `across` and `up` is the middle, in its own measure, and so much of it from top to bottom. */
  look(across: number, up: number, height: number): void {
    this.view.setCamera(across, up, height)
  }

  /** Draws it so many pixels large from here on. */
  resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return
    Object.assign(this.canvas, { width, height })
    this.view.resize(width, height)
  }

  /** A step on, and drawn. */
  step(): void {
    this.now += STEP
    this.draw()
  }

  /** Drawn as it stands: at a time it has been drawn at, nothing moves. */
  draw(): void {
    this.view.invalidate()
    const { wanted } = this
    this.wanted = null
    this.within(() => wanted?.(this.now))
  }

  /** While its player is called into, what it asks of the window's clock comes here. */
  private within(run: () => void): void {
    lend(window, {
      requestAnimationFrame: (callback: FrameRequestCallback) => { this.wanted = callback; return -1 },
      cancelAnimationFrame: () => { this.wanted = null },
    }, run)
  }

  /** Tries each control that a film moves: which params go with it, and where to. */
  private found(): Map<string, readonly Moved[]> {
    const { player } = this
    const params = (JSON.parse(player.params()) as { id: string }[]).map(({ id }) => id)
    if (params.length > MOST_PARAMS) throw new CatchlightRefused('large')
    const has = new Set(player.controls())
    const at = (name: string, value: number) => {
      player.setControl(name, value)
      return params.map(param => player.paramValue(param) ?? 0)
    }
    const all = new Map<string, readonly Moved[]>()
    player.setMotionPaused(true)
    for (const name of CONTROLS.filter(name => has.has(name))) {
      const [least, none, most] = [-1, 0, 1].map(value => at(name, value))
      player.setControl(name, undefined)
      const moved = params.flatMap((param, index) => (least[index] !== none[index] || most[index] !== none[index] ? [{ param, stops: [least[index], none[index], most[index]] as const }] : []))
      if (moved.length > 0) all.set(name, moved)
    }
    player.setMotionPaused(false)
    return all
  }

  dispose(): void {
    this.within(() => free(this.canvas, this.view, this.player, this.gpu))
  }
}

function box(sides: Float32Array | undefined): Box | null {
  if (!sides || ![...sides].every(Number.isFinite)) return null
  const [left, bottom, right, top] = sides
  return right > left && top > bottom ? [left, bottom, right, top] : null
}

function free(canvas: HTMLCanvasElement, ...held: ({ free(): void } | undefined)[]): void {
  for (const each of held) {
    // One that failed while it was in use cannot be freed: what it failed of is what is to be told.
    try { each?.free() } catch (error) { console.warn(error) }
  }
  canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
}
