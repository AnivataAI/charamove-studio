// The figure moved through a film in fixed steps, on a canvas no one sees: what is looked at, what
// is exported and what an agent is shown are drawn from it, so they are the same. A player only
// goes forward. To go elsewhere it is run up to there from a little before, and the frames it has
// drawn are kept, to be shown again at once.

import type { Anime25DPose, FigureLight, ResolvedFigureLight } from '@charamove/player'
import type { Playback } from '../edits.ts'
import type { Context } from './backdrops.ts'
import type { Box, Leans } from './camera.ts'
import type { Who } from './cast.ts'
import type { Shown } from './compose.ts'
import type { Brand } from '../livliv/sign.ts'
import type { Feel, OwnFace, ToggleSlot } from '../livliv/toggles.ts'
import type { Film, Part, Segment } from './document.ts'
import { FigurePlayer, resolveFigureLight } from '@charamove/player'
import { LEANS } from './camera.ts'
import { figureOf, plainOf, standing } from './cast.ts'
import { BREATH, endOf, isUnlit } from './document.ts'
import { between, lightAt, lightingOf, litApart, type Lighting } from '../scenes/lights.ts'
import { loops, once } from './loop.ts'
import { lightAtlasOf, shades } from '../lightAtlas.ts'
import { lightOf, AT_REST, risesOf, type Rises } from '../looking.ts'
import { drivingOf, moveDrawings } from '../drawings.ts'
import { facesOf, followed, steadied } from '../faces.ts'
import { madeOf } from '../livliv/made.ts'
import { brand, signKeyOf, signOn } from '../livliv/sign.ts'
import { ownId } from '../livliv/toggles.ts'
import { changedFrom } from './changes.ts'
import { cutBy, seenStep, timeOf } from './cuts.ts'
import { filled } from './fills.ts'
import { beginFrom, LIGHT_PASSES, nextBy, startFor, STEP, stepOf } from './runUp.ts'
import { blinksIn, chances, momentOf } from './sample.ts'
import { rolesOf } from '../scenes/parts.ts'

/** A breath of hers, steps. */
const WHOLE = Math.round(BREATH / STEP)
/** Frames are kept this far apart, steps: 30 a second. */
const EVERY = 2
/** How many frames are kept, about 100 KB each: twenty seconds. */
const MOST_KEPT = 600
/** In place of a light's name: that of the scenes. */
const SCENES = Symbol('scenes')
/** Her player passes from one light into another so (seconds, to where a third is left). */
const LIGHT_EASE = 1.2
/** Whether a scene, a picture or a video may light her, as far as that can be read of it. */
const mayLight = ({ segments, scenes }: Film) => segments.some(({ kind, scene, lights }) => lights || (kind === 'code' && /\blight\b/.test(scenes?.[scene!]?.code ?? '')))
const lit = (light: string | null) => lightOf({ ...AT_REST, light: (light ?? 'off') as never })
/** For an action, without what drifts in the air about her: it is not hers, and does not come round again. */
const litAlone = (light: string | null) => {
  const own = lit(light)
  return own && { ...own, atmosphere: { ...own.atmosphere, bokeh: 0, dust: 0 } }
}

/** `light`, coming from where it does in the picture, for one who is turned or mirrored there. */
export function turnedLight(light: FigureLight | null, { angle = 0, flip = false }: { angle?: number, flip?: boolean }): FigureLight | null {
  if (!light || !(angle || flip)) return light
  const { towardX, towardY } = resolveFigureLight(light)
  const from = Math.atan2(-towardY, towardX) * 180 / Math.PI + angle
  return { ...light, angle: flip ? 180 - from : from }
}

/** A light drawn, as one to ask for: what she was lit by, in the middle of passing from one to another too. */
export const asked = (light: Readonly<ResolvedFigureLight>): FigureLight => ({
  angle: Math.atan2(-light.towardY, light.towardX) * 180 / Math.PI,
  key: { strength: light.keyStrength, color: light.keyColor, shadow: light.keyShadow, shadowColor: light.keyShadowColor, spread: light.keySpread, round: light.keyRound, cel: light.keyCel },
  cast: { strength: light.castStrength, reach: light.castReach, rise: light.castRise, hair: light.castHair, hairReach: light.castHairReach, hairColor: light.castHairColor },
  rim: { strength: light.rimStrength, width: light.rimWidth, wrap: light.rimWrap, color: light.rimColor },
  glow: { strength: light.glowStrength, radius: light.glowRadius, color: light.glowColor },
  grade: { amount: light.gradeAmount, color: light.gradeColor },
  atmosphere: { bokeh: light.bokeh, dust: light.dust, color: light.atmosphereColor, accent: light.atmosphereAccent, seed: light.seed },
})

/** So many steps behind while it plays, drawing each is too slow; and as many as this her player plays at once. */
const BEHIND = 4
const AT_ONCE = 15
/** So many pictures of her parts are kept, each of other ones. */
const MOST_SHARES = 8

const stepAt = (time: number) => Math.max(0, stepOf(time))
/** She stands so for this long before she is seen in what she is cut to, by quarters of a second, the most that is played at once. */
const SETTLES = 8
const QUARTER = 0.25

/** What there may be nothing for in one: a part of hers, a mouth that moves, or wind alone (under part light). */
export type Lack = Part | 'mouth' | 'wind'

/** Which entry of `without`, if any, keeps `part`/`kind` from doing anything on this character. */
export function lackedBy(without: readonly Lack[], part: Part | 'mouth' | undefined, kind?: string): Lack | null {
  if (!part) return null
  if (part === 'light' && kind === 'wind') return without.includes('light') ? 'light' : without.includes('wind') ? 'wind' : null
  return without.includes(part) ? part : null
}

/** What one can do in a film: not the parts of `without`, and of a LivLiv character the faces and the toggles that are its own. */
export interface Can {
  /** The parts there is nothing for in them, as whoever draws them says (Run). */
  without: readonly Lack[]
  own?: readonly OwnFace[]
  toggles?: readonly ToggleSlot[]
  /** The most each part of how it moves can be set to. */
  felt?: Readonly<Record<Feel, number>>
}

/** Why a segment does nothing: there is nothing for it in them; the light of the film does not fall on them; or they have no such face, or toggle, of their own. */
export type Why = Lack | 'unlit' | 'no-face' | 'no-toggle'

/** Why `segment` does nothing on whom it is for in `film`, null when it does something. `can`: what they can do; null while that is not known. */
export function whyNot(film: Pick<Film, 'figure' | 'others' | 'falls'>, can: Can | null, { row, part, kind, who }: Pick<Segment, 'part' | 'kind' | 'who'> & { row?: Segment['row'] }): Why | null {
  const lack = can && lackedBy(can.without, part ?? (row === 'mouth' ? row : undefined), kind)
  if (lack) return lack
  if (part === 'light' && kind !== 'wind' && isUnlit(film, figureOf(film, who))) return 'unlit'
  const own = ownId(kind)
  if (can && part === 'face' && own !== null && !can.own?.some(({ id }) => id === own)) return 'no-face'
  if (can && part === 'toggle' && !can.toggles?.some(({ id }) => id === own)) return 'no-toggle'
  return null
}

/** One moved through a film, by whichever player draws it: FigureRun here, LivLivRun (../livliv/run.ts), or CatchlightRun (../catchlight/run.ts). */
export interface Run extends Shown {
  /** What there is nothing for in whoever draws her: it is not offered for her, nor taken. */
  readonly without: readonly Lack[]
  readonly leans: Leans
  /** How far it rises and sinks; 1 where nothing is said. */
  readonly rises?: Rises
  /** Their picture ends at the waist: from above, or higher up, the cut would be seen. */
  readonly cut: boolean
  /** The kinds of layers there are of her, where they are known: what `parts` can tell apart. */
  readonly roles?: readonly string[]
  /** Everyone who is moved through the film with her, she too. */
  cast?: ReadonlyMap<Who, Run>
  /** The time she stands at; null when nowhere. */
  readonly time: number | null
  /** Her controls as she stands. */
  readonly driver: Readonly<Record<string, unknown>>
  /** Draws her `height` pixels high from here on. */
  fit(height: number): void
  /** Has ready what the film's lights need. */
  shade(film: Film): Promise<void>
  /** The film as it is now. */
  setFilm(film: Film): void
  /** Draws `time` if its frame is kept, as it is or nearly so. */
  show(time: number): 'there' | 'near' | null
  /** Goes toward `time` for at most `budget` ms, and tells whether she is there, drawn. `live`, she had better be nearly as she is then than late. */
  go(time: number, budget: number, live?: boolean): boolean
  /** Its graphics are gone and do not come back: another has to be made. */
  readonly gone?: boolean
  dispose(): void
  /** Has gone by `time` without being moved, where that makes a difference to how it is later (FigureRun.pass). */
  pass?: (time: number) => void
}

export class FigureRun implements Run {
  readonly without = []
  cast?: ReadonlyMap<Who, Run>
  readonly canvas: HTMLCanvasElement
  private readonly player: FigurePlayer
  private film: Film | null = null
  /** The step she stands at, counted from the film's beginning; null when she must be run up first. */
  private at: number | null = null
  /** The step she has moved on from without a break. */
  private begun = 0
  /** She was brought on faster than step by step since: where she stands is only nearly so. */
  private hurried = false
  /** The player's own clock, steps. */
  private clock = 0
  /** Which light of the film's she is in; that of a scene has no name. */
  private light: string | null | typeof SCENES = null
  /** What that of the scenes was as she was lit last. */
  private byScenes = ''
  /** How she was lit where she stands, while a frame kept is shown in its own light. */
  private shone: ResolvedFigureLight | null = null
  /** `near`: drawn on the way up to a time, when what hangs was not yet quite where it would be. */
  private kept = new Map<number, { pose: Anime25DPose, light: ResolvedFigureLight, byScenes: boolean, near: boolean }>()
  private disposed = false
  /** What draws the mark asked for by the LivLiv character she was made of. */
  private brand: Brand | null = null

  private constructor(private readonly manifest: Record<string, unknown>, private readonly atlasUrl: string, player?: FigurePlayer) {
    this.rises = risesOf(manifest.anime25dPlayback as Playback)
    this.canvas = document.createElement('canvas')
    this.player = player ?? new FigurePlayer(this.canvas, manifest.anime25dPlayback as never, manifest as never, chances(1))
    this.graphics = player ? null : this.canvas.getContext('webgl2')
  }

  private readonly graphics: WebGL2RenderingContext | null
  /** A page has only so many canvases of this kind: WebKit takes one back that was long not drawn on, also for one already let go. */
  get gone(): boolean {
    return !this.disposed && this.graphics?.isContextLost() === true
  }

  /** Her canvas's own size. */
  get size(): { width: number, height: number } {
    return (this.manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }).pixelCanvas
  }

  private get watermark() {
    return madeOf(this.manifest.anime25dPlayback as object)?.about.watermark ?? { kind: 'none' as const, center: false }
  }

  /** Shares full-frame mark identity with native LivLiv characters so mixed casts never double-paint the same corner mark. */
  get signKey(): string | undefined {
    if (this.watermark.kind === 'other') return 'other'
    return this.brand ? signKeyOf(this.watermark) : undefined
  }

  /** A film's mark goes by its time; in an action it is still, or it would be in a loop at another moment each time round. */
  sign(context: Context, film: Film, time: number, part = false): void {
    if (this.brand) signOn(this.brand, context, this.watermark, film.action ? 0 : time, context.canvas.height / film.frame.height, part)
  }

  get cut(): boolean {
    return typeof (this.manifest.anime25dPlayback as { anchors?: { groundY?: unknown } }).anchors?.groundY !== 'number'
  }

  /** Where her face is on her canvas, looking straight. */
  get face(): { x: number, y: number, width: number, height: number } | null {
    const face = (this.manifest.anime25dPlayback as { anchors?: { face?: { x0?: number, x1?: number, y0?: number, y1?: number } } }).anchors?.face
    const { x0, x1, y0, y1 } = face ?? {}
    return x0 !== undefined && x1 !== undefined && y0 !== undefined && y1 !== undefined && x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
  }

  static async make(manifest: Record<string, unknown>, atlasUrl: string, height?: number): Promise<FigureRun> {
    const run = new FigureRun(manifest, atlasUrl)
    try {
      // Where her face goes is the same however small she is drawn.
      run.fit(64)
      if (run.watermark.kind !== 'none') run.brand = await brand()
      await run.player.loadAtlas(atlasUrl)
      run.leans = run.measure()
      run.fills = filled(run.canvas) ?? undefined
      run.fit(height ?? run.size.height)
      return run
    } catch (error) {
      run.dispose()
      throw error
    }
  }

  /** Where her face goes, on her canvas, as she leans all the way; one from head to foot goes far. */
  leans: Leans = {}
  readonly rises: Rises
  fills?: Box

  /** Has her lean each way, and looks where her face is then. */
  private measure(): Leans {
    const at = (driver: Record<string, number>) => {
      this.player.set({ ...Object.fromEntries(LEANS.map(name => [name, 0])), idleSway: false, breathing: false, autoBlink: false, ...followed(this.manifest.anime25dPlayback as object, driver) })
      // A quarter of a second is the most that is played at once.
      for (let index = 0; index < 4; index += 1) this.player.tick(0.25)
      this.clock += Math.round(1 / STEP)
      const seen = this.player.inspect()
      const placed = seen.layers.find(({ role }) => role === 'face')?.placed
      if (!placed?.length) return null
      const sum = { x: 0, y: 0 }
      for (let index = 0; index < placed.length; index += 2) {
        const { x, y } = seen.draw({ x: placed[index], y: placed[index + 1] })
        sum.x += x
        sum.y += y
      }
      return { x: sum.x * 2 / placed.length, y: sum.y * 2 / placed.length }
    }
    const rest = at({})
    const leans: Leans = {}
    for (const name of LEANS) {
      const [least, most] = [at({ [name]: -1 }), at({ [name]: 1 })]
      if (rest && least && most) leans[name] = [{ x: least.x - rest.x, y: least.y - rest.y }, { x: most.x - rest.x, y: most.y - rest.y }]
    }
    at({})
    return leans
  }

  /** Draws her `height` pixels high from here on, twice her own size at most. */
  fit(height: number): void {
    const scale = Math.min(2, Math.max(16, height) / this.size.height)
    const [width, high] = [Math.round(this.size.width * scale), Math.round(this.size.height * scale)]
    if (this.fitted === `${width} ${high}`) return
    this.fitted = `${width} ${high}`
    this.player.resize(width, high, 1)
    this.moved()
    this.bare = true
  }
  private fitted = ''
  /** Her canvas is of another size since she was drawn on it. */
  private bare = false

  /** Has ready what a light that falls on her needs, when the film has one; without it she is lit by her outline alone. */
  async shade(film: Film): Promise<void> {
    if (this.shaded || !(mayLight(film) || film.segments.some(({ part, kind }) => part === 'light' && kind !== 'wind' && shades(lit(kind))))) return
    this.shaded = true
    const atlas = await lightAtlasOf(this.manifest.anime25dPlayback as Playback, this.atlasUrl).catch(() => null)
    if (!this.disposed) this.player.setLightAtlas(atlas)
  }
  private shaded = false

  /** The film as it is now; frames it does not change are kept. */
  setFilm(film: Film): void {
    const from = this.film ? changedFrom(this.film, film) : 0
    this.film = film
    if (from === Infinity) return
    const first = stepAt(from)
    for (const step of this.kept.keys()) if (step >= first) this.kept.delete(step)
    if (this.at !== null && (this.at >= first || film.action)) this.at = null
  }

  /** The step a time is at; of a loop, the first time round. */
  private stepIn(time: number): number {
    if (!this.film) return stepAt(time)
    return loops(this.film) ? stepAt(time) % stepOf(this.film.seconds) : seenStep(this.film, time)
  }

  private lit(light: string | null) {
    return turnedLight(this.film?.action ? litAlone(light) : lit(light), { flip: this.flipped })
  }
  /** Whether she is seen as in a mirror. */
  private flipped = false
  /** How the scenes light her at `time`, as she stands then. */
  private byThem(time: number): FigureLight | null {
    return turnedLight(lightAt(this.film!, time), standing(this.film!, time).stand)
  }

  /** The time she stands at; null when nowhere. */
  get time(): number | null {
    return this.at === null ? null : once(this.film!, this.at * STEP)
  }

  /** Her controls where she was drawn last on her way, as they stood. */
  get driver(): Readonly<Record<string, unknown>> {
    return this.stood
  }
  private stood: Readonly<Record<string, unknown>> = {}

  get roles(): readonly string[] {
    return this.known ??= this.player.partRoles()
  }
  private known: readonly string[] | null = null

  /** Where each of `asked` is seen of her as she is drawn now. More than one scene may ask for the same: it is drawn once. */
  parts(asked: readonly string[]): CanvasImageSource | null {
    const key = asked.join()
    const had = this.shares.get(key)
    if (had?.now) return had.page.canvas
    // Where there are enough of them the oldest is drawn over.
    const oldest = had || this.shares.size < MOST_SHARES ? undefined : this.shares.entries().next().value!
    const page = had ?? oldest?.[1] ?? { page: document.createElement('canvas').getContext('2d')!, now: false }
    const { width, height } = this.canvas
    const took = this.player.renderParts(asked.map(each => rolesOf(each, this.roles)), () => {
      Object.assign(page.page.canvas, { width, height })
      page.page.drawImage(this.canvas, 0, 0)
    })
    if (!took) return null
    if (oldest) this.shares.delete(oldest[0])
    page.now = true
    this.shares.set(key, page)
    return page.page.canvas
  }
  private shares = new Map<string, { page: CanvasRenderingContext2D, now: boolean }>()
  /** She is drawn otherwise from here on. */
  private moved(): void {
    for (const each of this.shares.values()) each.now = false
  }

  /** Draws `time` if its frame is kept, as it is or nearly so. She is then still where she stood, for going on from there. */
  show(time: number): 'there' | 'near' | null {
    if (this.gone) throw new Error('figure-lost')
    this.moved()
    this.relight()
    const step = this.stepIn(time)
    const kept = this.kept.get(step - step % EVERY)
    if (!kept || (cutBy(this.film!, step) ?? -1) > step - step % EVERY) return null
    this.shone ??= structuredClone(this.player.light())
    // The scenes may light her otherwise by now, or none does any more: she stands the same in it.
    const at = Math.max(0, once(this.film!, time))
    const free = this.litBy(at).by === 'free'
    const own = free ? this.byThem(at) : null
    this.player.setLight(own ?? (kept.byScenes && free ? null : asked(kept.light)), { immediate: true })
    if (!this.player.renderPose(kept.pose)) return null
    this.bare = false
    return kept.near ? 'near' : 'there'
  }

  /**
   * Goes toward `time` for at most `budget` ms (at least one step), and tells whether she is there. Drawn on the
   * canvas on the way is what she passes: copy it only when this is true. `live`, far behind, she takes many steps at once.
   */
  go(time: number, budget: number, live = false): boolean {
    if (!this.film) return false
    if (this.gone) throw new Error('figure-lost')
    this.moved()
    this.relight()
    let step = this.stepIn(time)
    if (this.hurried && !live) this.at = null
    if (this.at !== null) step = nextBy(this.film, step, this.at, this.begun)
    const start = beginFrom(this.film, step, this.at, this.begun)
    // A frame kept was shown meanwhile, and is on the canvas still.
    if (this.shone && start === null && this.at === step) {
      if (this.show(time)) return true
      return this.at = null, false
    }
    if (this.shone) {
      // Lit again as she was where she stands.
      this.player.setLight(asked(this.shone), { immediate: true })
      if (this.light !== SCENES) this.player.setLight(this.lit(this.light))
      this.shone = null
    }
    if (start !== null) this.begin(start, step)
    const until = performance.now() + budget
    while (this.at! < step) {
      const behind = step - this.at!
      if (live && behind > BEHIND && !this.atCut(this.at! + 1)) this.hurry(Math.min(behind, AT_ONCE))
      else this.advance(behind === 1 ? time : undefined)
      if (performance.now() >= until) break
    }
    if (this.at !== step) return false
    // Drawn from its pose, without the glints of what she wears: they come when they will, and would be in a loop
    // each time round, or cut off where it ends.
    // The scenes may light her otherwise since she came here.
    const at = Math.max(0, once(this.film, time))
    const changed = this.litBy(at).by === 'free' && JSON.stringify(this.byThem(at)) !== this.byScenes
    if (changed) this.shine(at, null, true)
    const pose = this.film.action || this.bare || changed ? this.player.getPose() : null
    if (pose) this.player.renderPose(pose)
    this.bare = false
    return true
  }

  private begin(step: number, to: number): void {
    // A clock out of step breathes out of step: it is put on to where it would be, which moves nothing.
    const ahead = this.breathsTo(step - 1, this.clock) + this.missed(step, to)
    this.set(timeOf(this.film!, step), true)
    // Only the last quarter of a second of so long a tick is played; what is before it is skipped.
    this.player.tick(ahead * STEP)
    this.clock += ahead
    this.at = step - 1
    this.begun = step
    this.hurried = false
    this.advance()
  }

  /** Where she would stand, begun when and with what clock, had she been shown what `pass` was told of. */
  private passed: { at: number | null, begun: number, clock: number } | null = null

  /**
   * Has gone by `time` without being moved: before she is first shown in the midst of a film, once for each picture
   * there is of her before that. The wind goes by her clock, and that by all she was moved for: it is then as it is in
   * the whole film.
   */
  pass(time: number): void { this.passTo(this.stepIn(time)) }

  private passTo(step: number): void {
    const film = this.film!
    const was = this.passed ??= { at: this.at, begun: this.begun, clock: this.clock }
    if (was.at !== null) step = nextBy(film, step, was.at, was.begun)
    const start = beginFrom(film, step, was.at, was.begun)
    if (start !== null) {
      was.clock += this.breathsTo(start - 1, was.clock)
      was.at = start - 1
      was.begun = start
    }
    for (; was.at! < step; was.clock += 1) if (this.atCut(was.at = was.at! + 1)) was.clock += WHOLE
  }

  /** How far a clock is put on for `step`: a breath and more, to breathe in step. */
  private breathsTo(step: number, clock: number): number {
    return ((step - clock) % WHOLE + WHOLE) % WHOLE + WHOLE
  }

  /** What else her clock is put on by as she begins at `step` on her way to `to`, for it to be there what it was told by `pass`. */
  private missed(step: number, to: number): number {
    const was = this.passed
    if (!was) return 0
    this.passTo(to)
    this.passed = null
    let clock = this.clock + this.breathsTo(step - 1, this.clock)
    for (let at = step; at <= to; at += 1) clock += this.atCut(at) ? WHOLE + 1 : 1
    return Math.max(0, was.clock - clock)
  }

  private atCut(step: number): boolean {
    return cutBy(this.film!, step) === step
  }

  /** Has her stand as she is at the cut she has come to, until all that hangs on her is at rest. It takes a whole breath: hers goes on over the cut. */
  private settle(): void {
    this.set(timeOf(this.film!, this.at!), true)
    this.player.tick((WHOLE - SETTLES * stepOf(QUARTER)) * STEP)
    for (let index = 0; index < SETTLES; index += 1) this.player.tick(QUARTER)
    this.clock += WHOLE
  }

  /** Moves her on by `steps` in one, drawn only then. */
  private hurry(steps: number): void {
    const from = this.at!
    this.at! += steps
    this.hurried = true
    this.set(timeOf(this.film!, this.at!))
    if (blinksIn(this.film!, from * STEP, this.at! * STEP)) this.player.blinkNow()
    this.player.tick(steps * STEP)
    this.bare = false
    this.clock += steps
  }

  private set(time: number, immediate = false, seen = time): void {
    const moment = momentOf(this.film!, loops(this.film!) ? time : Math.max(0, time), facesOf(this.manifest.anime25dPlayback as object))
    const bodyLift = Math.max(-this.rises.sink, Math.min(this.rises.rise, (moment.driver.bodyLift as number | undefined) ?? 0))
    this.player.set(followed(this.manifest.anime25dPlayback as object, { ...moment.driver, bodyLift }))
    moveDrawings(drivingOf(this.player), steadied(this.manifest.anime25dPlayback as object, moment.drawings), 1 - moment.talks)
    this.shine(time, moment.light, immediate, seen)
  }

  /** Whose light she is in at `time`, by the last of the user's that began: theirs (`own`), that of the scenes (`free`), or on the way from the one to the other since it ended (`going`). */
  private litBy(time: number): { by: 'own' | 'going' | 'free', since: number } {
    const film = this.film!
    if (film.action) return { by: 'own', since: 0 }
    let one: Segment | undefined
    for (const each of film.segments) if (each.part === 'light' && each.kind !== 'wind' && each.start <= time && !(one && one.start > each.start)) one = each
    if (!one) return { by: 'free', since: 0 }
    const since = endOf(one)
    // A light that ended does not go on over a cut.
    const cut = (cutBy(film, stepOf(time)) ?? -Infinity) * STEP >= since - STEP
    return { by: one.then === 'hold' || time < since ? 'own' : !cut && time < since + LIGHT_PASSES ? 'going' : 'free', since }
  }

  /** Lights her at `time` by the light called `named`, or else as the scenes do; `seen`: when exactly it is looked at. */
  private shine(time: number, named: string | null, immediate: boolean, seen = time): void {
    const at = Math.max(0, once(this.film!, time))
    const { by, since } = this.litBy(at)
    const scenes = named === null && by !== 'own' ? this.byThem(Math.max(0, once(this.film!, seen))) : null
    const [was, wasFlipped] = [this.light, this.flipped]
    this.light = scenes ? SCENES : named
    this.flipped = standing(this.film!, at).stand.flip === true
    this.byScenes = JSON.stringify(scenes)
    this.left = by === 'going' ? immediate || !this.left ? structuredClone(this.player.light()) : this.left : null
    // They tell each moment themselves, and a cut of theirs is one for her too; what is left of the user's goes from it.
    if (scenes || (was === SCENES && named === null)) {
      const left = this.left && asked(between(this.left, resolveFigureLight(scenes), Math.exp((since - at) / LIGHT_EASE)))
      this.player.setLight(left ?? scenes, { immediate: true })
      if (!scenes) this.player.setLight(null)
    } else if (this.light !== was || this.flipped !== wasFlipped || immediate) this.player.setLight(this.lit(named), { immediate: immediate || this.flipped !== wasFlipped })
  }
  /** The user's light as it was when it ended, while it goes. */
  private left: ResolvedFigureLight | null = null

  /** What the scenes light otherwise by now is seen in how one light passes into another too: she is not kept there as she was. */
  private relight(): void {
    const film = this.film!
    const now = lightingOf(plainOf(film))
    const apart = litApart(this.lighting, now)
    this.lighting = now
    if (apart.length === 0 || film.action) return
    const own = film.segments.filter(({ part, kind }) => part === 'light' && kind !== 'wind')
    const passing = own.flatMap(one => {
      const ends = endOf(one)
      return [
        // Hers comes on over what lit her just before; when it goes, over what lights her since.
        ...apart.filter(({ from, to }) => from <= one.start && to >= one.start - 2 * STEP).map(() => ({ from: one.start, to: one.start + LIGHT_PASSES })),
        ...(one.then === 'hold' ? [] : apart.filter(({ to }) => to >= ends).map(({ from }) => ({ from: Math.max(from, ends), to: ends + LIGHT_PASSES }))),
      ]
    })
    const other = (step: number) => passing.some(({ from, to }) => step >= stepOf(from) - 1 && step * STEP <= to)
    for (const step of this.kept.keys()) if (other(step)) this.kept.delete(step)
    if (this.at !== null && other(this.at)) this.at = null
  }
  private lighting: Lighting = new Map()

  /** `seen`: the time she is looked at there, where it is not quite that of a step. */
  private advance(seen?: number): void {
    this.at! += 1
    if (this.atCut(this.at!)) this.settle()
    this.set(timeOf(this.film!, this.at!), false, seen)
    if (blinksIn(this.film!, (this.at! - 1) * STEP, this.at! * STEP)) this.player.blinkNow()
    this.player.tick(STEP)
    this.bare = false
    this.clock += 1
    const [film, round] = [this.film!, stepOf(this.film!.seconds)]
    const at = loops(film) ? (this.at! % round + round) % round : this.at!
    if (this.hurried || at < 0 || at % EVERY !== 0) return
    const pose = this.player.getPose()
    if (!pose) return
    this.stood = pose.driver as unknown as Record<string, unknown>
    this.kept.delete(at)
    this.kept.set(at, { pose, light: structuredClone(this.player.light()), byScenes: this.light === SCENES, near: this.begun > startFor(this.film!, this.at!) })
    if (this.kept.size > MOST_KEPT) this.kept.delete(this.kept.keys().next().value!)
  }

  dispose(): void {
    this.disposed = true
    this.kept.clear()
    this.player.dispose()
  }
}
