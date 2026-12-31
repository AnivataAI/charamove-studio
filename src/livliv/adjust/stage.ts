// The character being adjusted, drawn by LivLiv's own player as it will be once it is written. What only moves it is put on
// it as it goes; when its layers or their pictures change it is loaded anew, and goes on from how it stood.

import type { Puppet } from '@livliv-dev/player/runtime'
import type { FigureLightPreset } from '@charamove/player'
import type { Mouth } from '../../animate/mouthShapes.ts'
import type { Changes, Swing } from './changes.ts'
import type { Opened } from './write.ts'
import { resolveFigureLight } from '@charamove/player'
import { FigureLighting, figureLightIsOff } from '@charamove/player/internals'
import { AT_REST, lightOf } from '../../looking.ts'
import { outlineLight } from '../light.ts'
import { MOUTHS } from '../pose.ts'
import { AS_DRAWN, feelOf, statesOf, togglesOf } from '../toggles.ts'
import { hiddenIn, sameLayers, SWINGS } from './changes.ts'
import { modelWith } from './write.ts'

export type Light = 'off' | 'site' | FigureLightPreset
/** How it is looked at; none of it is kept. */
export interface Seen {
  /** Where it looks, each −1 to 1. */
  x: number
  y: number
  /** One of its own faces, by id. */
  face: string | null
  mouth: Mouth
  light: Light
}
export const STRAIGHT: Seen = { x: 0, y: 0, face: null, mouth: 'closed', light: 'off' }

/** How far its head turns and nods for a look to the side, degrees. */
const TURN = 28
const NOD = 22

type Player = typeof import('@livliv-dev/player/runtime')
type Chain = { id: string } & Record<Swing, number>
interface Asked { opened: Opened, changes: Changes }

export class AdjustStage {
  seen: Seen = STRAIGHT
  private player: Player | null = null
  private puppet: Puppet | null = null
  private lighting = new FigureLighting()
  /** What is to be seen, and what is loaded or being loaded for it. */
  private asked: Asked | null = null
  private loaded: Asked | null = null
  private loading: AbortController | null = null
  /** What its file has, before anything was put on it. */
  private own: { tuning: Record<string, number>, chains: Map<string, Chain> } = { tuning: {}, chains: new Map() }
  private disposed = false

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onWrong: (error: unknown) => void) {
    canvas.addEventListener('webglcontextlost', event => {
      if (this.disposed) return
      event.preventDefault()
      this.puppet = null
    })
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.disposed || !this.asked) return
      this.loaded = null
      this.show(this.asked.opened, this.asked.changes)
    })
  }

  show(opened: Opened, changes: Changes): void {
    const had = this.loaded
    this.asked = { opened, changes }
    if (had?.opened === opened && sameLayers(had.changes, changes)) {
      if (!this.loading) this.put()
      return
    }
    this.loaded = this.asked
    this.loading?.abort()
    const loading = this.loading = new AbortController()
    this.load(this.asked, had?.opened === opened, loading.signal).then(() => {
      if (this.loading !== loading) return
      this.loading = null
      this.put()
    }, (error) => {
      if (this.loading !== loading) return
      this.loading = null
      this.loaded = null
      this.onWrong(error)
    })
  }

  private async load({ opened, changes }: Asked, goesOn: boolean, signal: AbortSignal): Promise<void> {
    const player = this.player ??= await import('@livliv-dev/player/runtime')
    const { raw, added } = await modelWith(opened, changes)
    signal.throwIfAborted()
    const { files, keyforms } = opened.file
    if (!this.puppet) {
      this.lighting = new FigureLighting()
      this.puppet = new player.Puppet(this.canvas)
      this.puppet.fit = 'whole'
    }
    const { puppet } = this
    await puppet.loadModel(player.readModel(raw), (path) => {
      const picture = added.has(path) ? new Blob([added.get(path) as Uint8Array<ArrayBuffer>], { type: 'image/png' }) : files.get(path)
      return picture ? player.loadBlob(picture) : Promise.reject(new Error('livliv-broken'))
    }, { keyforms, keepMotion: goesOn, signal })
    signal.throwIfAborted()
    // As the file has it, not as it was loaded, which is with the changes: those are put on with the rest.
    const { tuning, rig } = opened.file.model
    this.own = { tuning: { ...AS_DRAWN, ...tuning } as Record<string, number>, chains: new Map((rig?.chains as Chain[] | undefined ?? []).map(chain => [chain.id, chain])) }
  }

  /** Puts on it what does not need it loaded anew. */
  private put(): void {
    const { puppet, asked } = this
    if (!puppet || !asked) return
    const { changes: { feel, worn, swings, hidden }, opened: { file: { model } } } = asked
    feelOf(puppet, this.own.tuning, feel)
    puppet.retune()
    const slots = togglesOf(model)
    if (slots.length > 0) puppet.setToggles(statesOf(slots, worn), true)
    // The player has no way of its own to change these on one that is loaded.
    const { chainRuns = [] } = puppet as unknown as { chainRuns?: { def: Chain }[] }
    for (const { def } of chainRuns) {
      const own = this.own.chains.get(def.id)
      if (own) for (const name of SWINGS) def[name] = own[name] * (swings[def.id]?.[name] ?? 1)
    }
    puppet.hidden.clear()
    for (const id of hiddenIn(model, hidden)) puppet.hidden.add(id)
  }

  /** One frame, `seconds` after the last; `time`: of the light, which moves too. */
  draw(seconds: number, time: number): void {
    const { puppet, canvas, seen: { x, y, face, mouth, light } } = this
    if (!puppet || !this.loaded || puppet.gl.isContextLost()) return
    const { width, height } = canvas.getBoundingClientRect()
    const dense = Math.min(2, window.devicePixelRatio || 1)
    puppet.size = [Math.max(64, Math.round(width * dense)), Math.max(64, Math.round(height * dense))]
    const { open, wide } = MOUTHS[mouth]
    Object.assign(puppet.params, { angleX: x * TURN, angleY: y * NOD, eyeBallX: x * 0.8, eyeBallY: y * 0.6, mouthOpen: open, vowel: wide, smile: face === 'smile' ? 1 : 0 })
    for (const id of new Set([...Object.keys(puppet.expr), ...(face ? [face] : [])])) puppet.expr[id] = id === face && id !== 'smile' ? 1 : 0
    puppet.update(seconds)
    puppet.render()
    const lit = resolveFigureLight(lightOf({ ...AT_REST, light: light as never }))
    if (figureLightIsOff(lit)) return
    this.lighting.set(outlineLight(lit), true)
    this.lighting.paint(puppet.gl, time)
  }

  /** The layer seen at a place, shares of the canvas. */
  layerAt(x: number, y: number): string | null {
    return this.puppet?.layersAt(x * this.canvas.width, y * this.canvas.height)?.layers[0]?.id ?? null
  }

  dispose(): void {
    const { puppet, loading } = this
    this.disposed = true
    this.puppet = null
    this.loading = null
    loading?.abort()
    if (!puppet) return
    const { gl } = puppet
    this.lighting.dispose(gl)
    puppet.dispose()
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

