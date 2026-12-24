// The figure moved through a film in fixed steps, on a canvas no one sees: what is looked at, what
// is exported and what an agent is shown are drawn from it, so they are the same. A player only
// goes forward. To go elsewhere it is run up to there from a little before, and the frames it has
// drawn are kept, to be shown again at once.

import type { Anime25DPose, FigureLight, ResolvedFigureLight } from '@myriad-you/figure-player'
import type { Playback } from '../edits.ts'
import type { Film } from './document.ts'
import { FigurePlayer } from '@myriad-you/figure-player'
import { lightAtlasOf, shades } from '../lightAtlas.ts'
import { lightOf, AT_REST } from '../looking.ts'
import { changedFrom } from './changes.ts'
import { beginFrom, BREATH, startFor, STEP, stepOf } from './runUp.ts'
import { blinksIn, chances, momentOf } from './sample.ts'

/** Frames are kept this far apart, steps: 30 a second. */
const EVERY = 2
/** How many frames are kept, about 100 KB each: twenty seconds. */
const MOST_KEPT = 600
const lit = (light: string | null) => lightOf({ ...AT_REST, light: (light ?? 'off') as never })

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

const stepAt = (time: number) => Math.max(0, stepOf(time))

export class FigureRun {
  readonly canvas: HTMLCanvasElement
  private readonly player: FigurePlayer
  private film: Film | null = null
  /** The step she stands at, counted from the film's beginning; null when she must be run up first. */
  private at: number | null = null
  /** The step she has moved on from without a break. */
  private begun = 0
  /** The player's own clock, steps. */
  private clock = 0
  private light: string | null = null
  /** How she was lit where she stands, while a frame kept is shown in its own light. */
  private lit: ResolvedFigureLight | null = null
  /** `near`: drawn on the way up to a time, when what hangs was not yet quite where it would be. */
  private kept = new Map<number, { pose: Anime25DPose, light: ResolvedFigureLight, near: boolean }>()
  private disposed = false

  private constructor(private readonly manifest: Record<string, unknown>, private readonly atlasUrl: string) {
    this.canvas = document.createElement('canvas')
    this.player = new FigurePlayer(this.canvas, manifest.anime25dPlayback as never, manifest as never, chances(1))
  }

  /** Her canvas's own size. */
  get size(): { width: number, height: number } {
    return (this.manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }).pixelCanvas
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
      run.fit(height ?? run.size.height)
      await run.player.loadAtlas(atlasUrl)
      return run
    } catch (error) {
      run.dispose()
      throw error
    }
  }

  /** Draws her `height` pixels high from here on, twice her own size at most. */
  fit(height: number): void {
    const scale = Math.min(2, Math.max(16, height) / this.size.height)
    this.player.resize(Math.round(this.size.width * scale), Math.round(this.size.height * scale), 1)
  }

  /** Has ready what a light that falls on her needs, when the film has one; without it she is lit by her outline alone. */
  async shade(film: Film): Promise<void> {
    if (this.shaded || !film.segments.some(({ part, kind }) => part === 'light' && kind !== 'wind' && shades(lit(kind)))) return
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
    if (this.at !== null && this.at >= first) this.at = null
  }

  /** The time she stands at; null when nowhere. */
  get time(): number | null {
    return this.at === null ? null : this.at * STEP
  }

  /** Draws `time` if its frame is kept, as it is or nearly so. She is then still where she stood, for going on from there. */
  show(time: number): 'there' | 'near' | null {
    const step = stepAt(time)
    const kept = this.kept.get(step - step % EVERY)
    if (!kept) return null
    this.lit ??= structuredClone(this.player.light())
    this.player.setLight(asked(kept.light), { immediate: true })
    if (!this.player.renderPose(kept.pose)) return null
    return kept.near ? 'near' : 'there'
  }

  /**
   * Goes toward `time` for at most `budget` ms (at least one step), and tells whether she is there. Drawn on the
   * canvas on the way is what she passes: copy it only when this is true.
   */
  go(time: number, budget: number): boolean {
    if (!this.film) return false
    const step = stepAt(time)
    const start = beginFrom(this.film, step, this.at, this.begun)
    // A frame kept was shown meanwhile, and is on the canvas still.
    if (this.lit && start === null && this.at === step) {
      if (this.show(time)) return true
      return this.at = null, false
    }
    if (this.lit) {
      // Lit again as she was where she stands.
      this.player.setLight(asked(this.lit), { immediate: true })
      this.player.setLight(lit(this.light))
      this.lit = null
    }
    if (start !== null) this.begin(start)
    const until = performance.now() + budget
    while (this.at! < step) {
      this.advance()
      if (performance.now() >= until) break
    }
    return this.at === step
  }

  private begin(step: number): void {
    // A clock out of step breathes out of step: it is put on to where it would be, which moves nothing.
    const breath = Math.round(BREATH / STEP)
    const ahead = ((step - 1 - this.clock) % breath + breath) % breath + breath
    this.set(step * STEP, true)
    // Only the last quarter of a second of so long a tick is played; what is before it is skipped.
    this.player.tick(ahead * STEP)
    this.clock += ahead
    this.at = step - 1
    this.begun = step
    this.advance()
  }

  private set(time: number, immediate = false): void {
    const moment = momentOf(this.film!, Math.max(0, time))
    this.player.set(moment.driver)
    if (moment.light !== this.light || immediate) {
      this.light = moment.light
      this.player.setLight(lit(moment.light), { immediate })
    }
  }

  private advance(): void {
    this.at! += 1
    this.set(this.at! * STEP)
    if (blinksIn(this.film!, (this.at! - 1) * STEP, this.at! * STEP)) this.player.blinkNow()
    this.player.tick(STEP)
    this.clock += 1
    if (this.at! < 0 || this.at! % EVERY !== 0) return
    const pose = this.player.getPose()
    if (!pose) return
    this.kept.delete(this.at!)
    this.kept.set(this.at!, { pose, light: structuredClone(this.player.light()), near: this.begun > startFor(this.film!, this.at!) })
    if (this.kept.size > MOST_KEPT) this.kept.delete(this.kept.keys().next().value!)
  }

  dispose(): void {
    this.disposed = true
    this.kept.clear()
    this.player.dispose()
  }
}
