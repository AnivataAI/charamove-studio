// A LivLiv character moved through a film: drawn by LivLiv's own player, with the same to ask of it as of a figure of
// ours (../animate/figureRun.ts). Its steps are cheap and all it carries can be put back (state.ts), so no frames are
// kept: it is put back to a little before a time, and played up to there. However a time is come to, it is the same.

import type { Puppet } from '@livliv-dev/player/runtime'
import type { Context } from '../animate/backdrops.ts'
import type { Box, Leans } from '../animate/camera.ts'
import type { Film } from '../animate/document.ts'
import type { Lack, Run } from '../animate/figureRun.ts'
import type { Moment } from '../animate/sample.ts'
import type { LivLivFile } from './read.ts'
import type { Stood } from './state.ts'
import type { ToggleSlot, TogglesAndFeel } from './toggles.ts'
import { FigureLighting, figureLightIsOff } from '@charamove/player/internals'
import { LEANS } from '../animate/camera.ts'
import { alike } from '../animate/cast.ts'
import { changedFrom } from '../animate/changes.ts'
import { BREATH, lightsLivLiv } from '../animate/document.ts'
import { filled } from '../animate/fills.ts'
import { cutBy, seenStep, STEP, stepOf, timeOf } from '../animate/cuts.ts'
import { actsAt, blinksIn, facesAt, heldAt, momentOf, quietAt } from '../animate/sample.ts'
import { actedAt, FREE, withActs } from './acting.ts'
import { outlineLight, shineAt } from './light.ts'
import { drawnFaces, poseOf, wholeOf } from './pose.ts'
import { signKeyOf, signOn } from './sign.ts'
import { LivLivRefused, picturesOf } from './read.ts'
import { putBack, seeded, taken } from './state.ts'
import { feelOf, ownFacesOf, ownKind, statesOf, togglePatchesAt, togglesOf } from './toggles.ts'

/** Room about its own canvas, by its size: it turns and leans past the sides, and rises past the top. */
const ASIDE = 0.15
const ABOVE = 0.1
/** A film asks for what she does so much ahead (s), as our own player eases into it; LivLiv's goes there at once. */
const EASED = 0.05
/** What it carries is kept every so many steps: two seconds. */
const EVERY = 120
/** The longest side it is drawn at, pixels. */
const LARGEST = 4096
/** The graphics are given back after a moment when they are taken away; longer than this (ms), they are not. */
const LOST = 5000
/** Where a film begins it has stood a whole breath. */
const FIRST = -stepOf(BREATH)

/** LivLiv's player has no hands drawn to be shown, and no external wind yet (lighting is handled via FigureLighting when enabled on the film). */
export const WITHOUT: readonly Lack[] = ['gesture', 'wind']

type Player = typeof import('@livliv-dev/player/runtime')

/** The faces it was drawn with, by their ids. */
const idsOf = ({ model }: Pick<LivLivFile, 'model'>) => new Set(model.layers.flatMap(({ role, param }) => (role === 'expr' ? [param ?? 'smile'] : [])))
/** What `faces` a character has drawn whole, by the names a film has for them. */
export const facesOf = (file: Pick<LivLivFile, 'model'>) => drawnFaces(idsOf(file))
/** Whether it is drawn from head to foot. */
export const isWhole = ({ model }: Pick<LivLivFile, 'model'>) => model.anchors.body !== undefined

/** Its picture's size with the room about it. */
export function roomOf({ model: { canvas: [width, height] } }: Pick<LivLivFile, 'model'>) {
  return { width: Math.round(width * (1 + 2 * ASIDE)), height: Math.round(height * (1 + ABOVE)) }
}

/** Where one like it stands well in a film. */
export function standFor(file: Pick<LivLivFile, 'model'>): Film['stand'] {
  const { anchors: { top_y: top, body }, canvas: [, high] } = file.model
  const { height } = roomOf(file)
  // One cut off at the waist stands lower than the frame's foot, or its cut edge would be seen as it moves.
  if (!body) return { x: 0.5, y: 1.14, size: 1.21 }
  const size = Math.max(0.3, Math.min(3, 0.94 * height / Math.max(high / 4, body.ground_y - top)))
  return { x: 0.5, y: Math.round((0.985 + size * (high - body.ground_y) / height) * 1000) / 1000, size: Math.round(size * 1000) / 1000 }
}

/** So many steps it stands in what it is cut to before it is seen in it. */
const SETTLES = 120

interface Kept { stood: Stood, blink: number | null }

export class LivLivRun implements Run {
  readonly without = WITHOUT
  readonly canvas = document.createElement('canvas')
  readonly size: { width: number, height: number }
  readonly face: Run['face']
  leans: Leans = {}
  fills?: Box
  get cut(): boolean {
    return !isWhole(this.file)
  }
  private puppet: Puppet
  private readonly drawn: ReadonlySet<string>
  private readonly toggles: readonly ToggleSlot[]
  /** The film as it was given; and without the faces that are shown as they were drawn, for what is asked of the rest. */
  private film: Film | null = null
  private bare: Film | null = null
  /** As it was loaded, before anything moved it. */
  private rest!: Stood
  private readonly kept = new Map<number, Kept>()
  /** The step it stands at, counted from the film's beginning. */
  private at: number | null = null
  /** When it began to blink, a step; null when its eyes are open. */
  private blink: number | null = null
  private moment: Moment | null = null
  /** What is on the canvas, by step and size. */
  private shown = ''
  private wanted = ''
  /** Since when (ms) its canvas has no graphics; it is loaded again once they are back. */
  private lost: number | null = null
  private failed: unknown = null
  /** What lights her finished picture; its graphics are hers. */
  private lighting!: FigureLighting
  /** Whether `FigureLighting` currently holds an allocated FBO/copy texture on the active GL context. */
  private litNow = false
  private disposed = false

  private constructor(private readonly player: Player, private readonly file: LivLivFile, private readonly chosen: TogglesAndFeel) {
    const { canvas: [width, height], anchors: { face: [x0, y0, x1, y1] } } = file.model
    this.size = roomOf(file)
    this.face = x1 > x0 && y1 > y0 ? { x: x0 + ASIDE * width, y: y0 + ABOVE * height, width: x1 - x0, height: y1 - y0 } : null
    this.drawn = new Set([...facesOf(file), ...ownFacesOf(file.model).map(({ id }) => ownKind(id))])
    this.toggles = togglesOf(file.model)
    this.puppet = this.anew()
    this.canvas.addEventListener('webglcontextlost', event => {
      if (this.disposed) return
      event.preventDefault()
      this.lost ??= performance.now()
    })
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (this.disposed) return
      const puppet = this.puppet = this.anew()
      this.fit(Number(this.wanted.split(' ')[1]))
      this.load().then(() => {
        // Taken away and given back once more meanwhile: that one is waited for.
        if (puppet !== this.puppet) return
        this.kept.clear()
        this.at = null
        this.shown = ''
        this.lost = null
      }, error => { if (puppet === this.puppet) this.failed = error ?? true })
    })
  }

  private anew(): Puppet {
    this.lighting = new FigureLighting()
    this.litNow = false
    const puppet = new this.player.Puppet(this.canvas)
    puppet.prewarm = true
    puppet.partsSeed = 1
    return puppet
  }

  static async make(file: LivLivFile, height?: number, chosen: TogglesAndFeel = {}): Promise<LivLivRun> {
    const player = await import('@livliv-dev/player/runtime')
    const run = new LivLivRun(player, file, chosen)
    try {
      await run.load()
      run.fit(64)
      run.leans = run.measure()
      run.fills = filled(run.canvas) ?? undefined
      run.fit(height ?? run.size.height)
      return run
    } catch (error) {
      run.dispose()
      const { code } = error as { code?: string }
      throw code === 'too-large' ? new LivLivRefused('large', error) : error
    }
  }

  private async load(): Promise<void> {
    const { model, files, keyforms } = this.file
    const { puppet } = this
    const named = new Set(model.layers.flatMap(picturesOf))
    await puppet.loadModel(model, path => {
      const picture = named.has(path) ? files.get(path) : undefined
      return picture ? this.player.loadBlob(picture).catch(error => { throw new LivLivRefused('broken', error) }) : Promise.reject(new LivLivRefused('broken'))
    }, { keyforms })
    seeded(puppet, 1)
    puppet.fit = 'whole'
    // Its cut edge may be seen in its own picture: where it stands in the film, it is below the frame.
    puppet.cutBottom = false
    // As large in the room about it as by itself, its foot on the foot.
    puppet.zoom = 1 / Math.min(1 + 2 * ASIDE, 1 + ABOVE)
    puppet.view = { x: 0, y: (puppet.zoom - 1) / 2, s: 1 }
    // What of it is on, and how it moves, is so for the whole film.
    if (this.chosen.feel) feelOf(puppet, { ...puppet.tuning }, this.chosen.feel)
    if (this.chosen.toggles) puppet.setToggles(statesOf(this.toggles, this.chosen.toggles), true)
    this.rest = taken(puppet)
  }

  /** Has it lean each way, and looks where its head is then. */
  private measure(): Leans {
    const at = (driver: Moment['driver']) => {
      putBack(this.puppet, this.rest)
      this.take(poseOf({ driver, mouth: null }, { faces: new Map(), open: 1, breath: 0, grounded: isWhole(this.file) }))
      for (let step = 0; step < 90; step += 1) this.step()
      this.puppet.update(0)
      this.puppet.render()
      const head = this.puppet.anchor('head')
      return head && { x: head.x * this.size.width, y: head.y * this.size.height }
    }
    const rest = at({})
    const leans: Leans = {}
    for (const name of LEANS) {
      const [least, most] = [at({ [name]: -1 }), at({ [name]: 1 })]
      if (rest && least && most) leans[name] = [{ x: least.x - rest.x, y: least.y - rest.y }, { x: most.x - rest.x, y: most.y - rest.y }]
    }
    // It stands straight again, for what it takes up of its canvas to be seen.
    at({})
    return leans
  }

  fit(height: number): void {
    const scale = Math.min(2, Math.max(16, height) / this.size.height, LARGEST / Math.max(this.size.width, this.size.height))
    const [width, high] = [Math.round(this.size.width * scale), Math.round(this.size.height * scale)]
    this.puppet.size = [width, high]
    this.wanted = `${width} ${high}`
  }

  /** She is lit by her outline: there is nothing to have ready. */
  async shade(): Promise<void> {}

  setFilm(film: Film): void {
    if (film === this.film) return
    const fallsChanged = lightsLivLiv(this.film) !== lightsLivLiv(film)
    const from = this.film ? changedFrom(this.film, film) : 0
    // As one goes somewhere there is a film for each time, all with the same in it.
    const segments = this.bare && this.film?.segments === film.segments ? this.bare.segments : film.segments.filter(({ part, kind }) => part !== 'toggle' && (part !== 'face' || !this.drawn.has(kind)))
    this.film = film
    this.bare = alike(film, { ...film, segments })
    if (fallsChanged) this.shown = ''
    if (from === Infinity) return
    const first = Math.max(0, stepOf(from))
    for (const step of this.kept.keys()) if (step >= first) this.kept.delete(step)
    if (first === 0) this.kept.clear()
    if (this.at !== null && (this.at >= first || first === 0)) this.at = null
    this.shown = ''
  }

  get gone(): boolean {
    return this.failed !== null || (this.lost !== null && performance.now() - this.lost > LOST)
  }

  get time(): number | null {
    return this.at === null ? null : Math.max(0, this.at * STEP)
  }

  get driver(): Readonly<Record<string, unknown>> {
    return this.moment?.driver ?? {}
  }

  /** It is there soon enough: nothing is kept to be shown meanwhile. */
  show(): null {
    return null
  }

  go(time: number, budget: number): boolean {
    if (!this.film) return false
    if (this.puppet.gl.isContextLost()) this.lost ??= performance.now()
    if (this.gone) throw new Error('figure-lost')
    if (this.lost !== null) return false
    const step = seenStep(this.film, time)
    this.begin(step)
    const until = performance.now() + budget
    while (this.at! < step) {
      this.advance()
      if (performance.now() >= until) break
    }
    if (this.at !== step) return false
    const lit = lightsLivLiv(this.film)
    const light = lit ? shineAt(this.film, step, time) : null
    const off = !light || figureLightIsOff(light)
    const states = this.toggles.length > 0 ? statesOf(this.toggles, this.chosen.toggles, ...togglePatchesAt(this.film, Math.max(0, timeOf(this.film, step)))) : null
    // The scenes may light her otherwise by now, where she stands the same.
    const picture = `${step} ${this.wanted}${off ? '' : ` ${JSON.stringify(light)}`}${states ? ` ${JSON.stringify(states)}` : ''}`
    if (picture === this.shown) return true
    // Drawing smooths some of what it carries: drawn or not, it goes on the same.
    const stood = taken(this.puppet)
    if (states) this.puppet.setToggles(states, true)
    this.puppet.update(0)
    this.puppet.render()
    if (!off) {
      this.lighting.set(outlineLight(light!), true)
      this.lighting.paint(this.puppet.gl, step * STEP)
      this.litNow = true
    } else if (this.litNow) {
      // Release FigureLighting's offscreen copy texture & FBO once lighting turns off.
      this.lighting.set(null, true)
      this.lighting.paint(this.puppet.gl, 0)
      this.litNow = false
    }
    putBack(this.puppet, stood)
    this.shown = picture
    return true
  }

  /** Puts it where it can go on to `step` from: where it stands, unless it was kept nearer, or stands past it. */
  private begin(step: number): void {
    let nearest: number | null = null
    for (const each of this.kept.keys()) if (each <= step && (nearest === null || each > nearest)) nearest = each
    if (this.at !== null && this.at <= step && (nearest === null || nearest <= this.at)) return
    const kept = nearest === null ? { stood: this.rest, blink: null } : this.kept.get(nearest)!
    putBack(this.puppet, kept.stood)
    this.blink = kept.blink
    this.at = nearest ?? FIRST
    // What it was asked there is asked anew, for one who looks at it right there.
    if (nearest !== null) this.ask()
  }

  /** A step on. Its soft parts go by the scale it was last drawn at: here always that of its own size, whatever was drawn, or not. */
  private step(): void {
    const { width, height } = this.size
    this.puppet.lastView = [2 / width, 2 / height, 0, 0, width, height]
    this.puppet.update(STEP, false)
  }

  private advance(): void {
    this.at! += 1
    // What it is cut to it has been in for a while, with all that hangs on it at rest.
    if (cutBy(this.film!, this.at!) === this.at) {
      this.blink = null
      for (let index = 0; index < SETTLES; index += 1) {
        this.ask()
        this.step()
      }
    }
    this.ask()
    this.step()
    if (this.at! >= 0 && this.at! % EVERY === 0 && !this.kept.has(this.at!)) this.kept.set(this.at!, { stood: taken(this.puppet), blink: this.blink })
  }

  /** Has it asked for what the film has it do at the step it stands at. */
  private ask(): void {
    // What it eases by is asked for so much earlier, but not from before a cut.
    const step = this.at!
    const exact = Math.max(0, timeOf(this.film!, step))
    const time = Math.max(0, timeOf(this.film!, cutBy(this.film!, step) ?? 0), exact - EASED)
    if (this.toggles.length > 0) this.puppet.setToggles(statesOf(this.toggles, this.chosen.toggles, ...togglePatchesAt(this.film!, exact)), true)
    if (this.blink !== step && blinksIn(this.film!, (step - 1) * STEP, step * STEP)) this.blink = step
    const { BLINK_HOLD, blinkOpen, blinkOver } = this.player
    const since = this.blink === null ? 0 : (step - this.blink) * STEP
    if (this.blink !== null && blinkOver(since, BLINK_HOLD)) this.blink = null
    this.moment = momentOf(this.bare!, time)
    // Of a face that is a picture here, what it does with her head goes on.
    if (this.bare!.segments.length < this.film!.segments.length) {
      const { headYaw, headPitch, headRoll } = momentOf(this.film!, time).driver
      this.moment = { ...this.moment, driver: { ...this.moment.driver, headYaw, headPitch, headRoll } }
    }
    const faces = new Map([...facesAt(this.film!, time, wholeOf)].filter(([kind]) => this.drawn.has(kind)))
    const grounded = isWhole(this.file)
    // The player's own moves go as they are: neither eased nor asked for ahead.
    const now = timeOf(this.film!, step)
    const acts = actsAt(this.film!, now).flatMap(segment => actedAt(this.player, segment, now, grounded) ?? [])
    this.take(withActs(this.player, poseOf(this.moment, {
      faces,
      open: this.blink === null ? 1 : blinkOpen(since, BLINK_HOLD),
      breath: 0.5 - 0.5 * Math.cos(2 * Math.PI * step * STEP / BREATH),
      grounded,
      yaw: this.puppet.rig.body.yaw * this.puppet.tuning.turn,
    }), acts, acts.length > 0 ? { quiet: quietAt(this.film!, now), held: heldAt(this.film!, now) } : FREE, grounded))
  }

  private take({ params, faces, move, crouch, scale }: ReturnType<typeof poseOf>): void {
    const { puppet } = this
    Object.assign(puppet.params, params)
    puppet.expr = faces
    puppet.move = move
    puppet.actS = scale
    puppet.crouch = crouch
    puppet.dip = 0
  }

  /** Deduplicates identical full-frame marks across multi-cast characters (e.g. two LivLiv corner badges never double-paint). */
  get signKey(): string {
    return signKeyOf(this.file.about.watermark)
  }

  /** The mark its file asks for, over the picture. */
  sign(context: Context, { frame }: Film, time: number, part = false): void {
    signOn(this.player.brand, context, this.file.about.watermark, time, context.canvas.height / frame.height, part)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.kept.clear()
    const { gl } = this.puppet
    this.lighting.dispose(gl)
    this.puppet.dispose()
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    this.canvas.width = 0
    this.canvas.height = 0
  }
}
