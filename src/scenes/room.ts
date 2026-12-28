// The room a scene runs in, from the outside: a frame that belongs to no site and may reach nothing (room.html, served
// with its own policy: src-tauri/src/scenes.rs, and vite.config.ts while the page is worked on), in it a worker with the
// program that runs scenes (runtime.js). What it answers is not trusted: only a picture, words and numbers are taken of it.

import type { SceneParam } from './params.ts'
import type { Sheet } from './sense.js'
import type { Lit } from './lights.ts'
import type { Way } from './steer.ts'
import type { Use } from './uses.ts'
import type { Faces, Shot } from './places.js'
import { convertFileSrc } from '@tauri-apps/api/core'
import { breathe } from '../breathe.ts'
import { paramsIn } from './params.ts'
import { LIT, litOf } from './lights.ts'
import { TOLD, wayOf } from './steer.ts'
import { EACH } from './told.ts'
import { partsOf } from './parts.ts'
import { usesOf } from './uses.ts'

export interface Placed { width: number, height: number, seed: number, duration: number, into: number, offset: number, sheet: Sheet, values: Readonly<Record<string, unknown>>, images: readonly (readonly [string, ImageBitmap])[] }
export interface Box { x: number, y: number, width: number, height: number }
/** What a scene works on, if it does; of `each` one for every figure, by their id. */
export type Pictures = Partial<Record<Use | `each ${string}` | `parts ${string}`, ImageBitmap>>
export interface Moment { time: number, /** When the cut under it is, in its own time. */ cut?: number, across: number, down: number, view: Box & { zoom: number }, figures: readonly { id: string, name: string, x: number, y: number, width: number, height: number, face: Box | null, share: number, /** How far down they stand. */ foot?: number }[], /** How what is filmed is seen by one that stands before the camera; and the faces something goes with. */ shot?: Shot, faces?: Faces }

/** What went wrong in a scene, and in which line of it. */
export class SceneWrong extends Error {
  constructor(message: string, readonly line?: number, readonly column?: number, /** The graphics card took too long over it. */ readonly late = false) { super(message) }
}
/** It did not come to an end in time, and was stopped. */
export class SceneSlow extends Error {
  constructor(seconds: number, message = `stopped: no picture within ${seconds} seconds`, /** Not only late: the card was reset for it. */ readonly reset = false) { super(message) }
}
/** The room itself could not be had, or was closed meanwhile. */
export class RoomClosed extends Error {}

/** So long (ms) a room takes to open, and a scene in it to be read; and one that tells it goes on, in all. */
const OPEN_WITHIN = 15000
const LOAD_WITHIN = 10000
const ALL_WITHIN = 60000

const address = () => ('__TAURI_INTERNALS__' in window ? convertFileSrc('', 'scene') : '/@scene/')

interface Answer { id?: unknown, going?: unknown, loaded?: unknown, captions?: unknown, tuned?: unknown, picture?: unknown, took?: unknown, camera?: unknown, light?: unknown, draws?: unknown, told?: unknown, unread?: unknown, wrong?: { reset?: unknown, late?: unknown, message?: unknown, line?: unknown, column?: unknown }, said?: unknown }

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

export class Room {
  private readonly frame = document.createElement('iframe')
  private readonly port: MessagePort
  private asked = 0
  private closed = false
  private readonly waiting = new Map<number, { answer: (answer: Answer) => void, going: () => void, fail: (error: unknown) => void }>()
  private readonly open: Promise<void>
  /** What it wrote to its console, the last of it. */
  said: string[] = []
  /** It shows what is said itself: the film's captions stay away while it is on. */
  says = false
  /** It takes the camera somewhere. */
  steers = false
  /** It lights the figures. */
  lights = false
  /** What can be set of it. */
  private keys: ReadonlySet<string> = new Set()
  /** It draws; one that does not only does what else it says. */
  draws = true

  constructor() {
    const { port1, port2 } = new MessageChannel()
    this.port = port1
    port1.onmessage = ({ data }: MessageEvent<Answer>) => this.hear(data)
    this.frame.setAttribute('sandbox', 'allow-scripts')
    this.frame.setAttribute('aria-hidden', 'true')
    this.frame.tabIndex = -1
    this.frame.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
    this.frame.src = address()
    this.open = new Promise<void>((resolve, reject) => {
      const late = setTimeout(() => reject(new RoomClosed('the room did not open')), OPEN_WITHIN)
      const hear = ({ source, data }: MessageEvent) => {
        if (source !== this.frame.contentWindow || source === null) return
        if (data?.room === 'broken') {
          reject(new RoomClosed(String(data.message)))
          for (const { fail } of this.waiting.values()) fail(new RoomClosed(String(data.message)))
        }
        if (data?.room !== 'open') return
        clearTimeout(late)
        import('./program.ts').then(({ program }) => {
          this.frame.contentWindow?.postMessage({ program }, '*', [port2])
          resolve()
        }, reject)
      }
      addEventListener('message', hear)
      this.leave = () => { clearTimeout(late); removeEventListener('message', hear); reject(new RoomClosed('closed')) }
    })
    this.open.catch(() => {})
    document.body.append(this.frame)
  }
  private leave = () => {}

  private hear(answer: Answer): void {
    const waits = typeof answer?.id === 'number' ? this.waiting.get(answer.id) : undefined
    if (!waits) {
      if (answer?.picture instanceof ImageBitmap) answer.picture.close()
      return
    }
    if (Array.isArray(answer.said)) this.said = [...this.said, ...answer.said.slice(0, 40).map(line => String(line).slice(0, 300))].slice(-40)
    if (answer.going) waits.going()
    else waits.answer(answer)
  }

  /** Asks it, and has it closed when it does not answer `within` so long (ms). */
  private async ask(what: object, within: number, pass: Transferable[] = []): Promise<Answer> {
    await this.open
    if (this.closed) throw new RoomClosed('closed')
    const id = ++this.asked
    try {
      return await new Promise<Answer>((resolve, reject) => {
        const began = performance.now()
        const late = () => {
          // What it said may be waiting its turn behind what the page itself did.
          void breathe().then(breathe).then(() => { if (this.waiting.has(id)) reject(new SceneSlow(Math.round((performance.now() - began) / 1000))) })
        }
        let timer = setTimeout(late, within)
        this.waiting.set(id, {
          answer: answer => { clearTimeout(timer); resolve(answer) },
          fail: error => { clearTimeout(timer); reject(error) },
          going: () => {
            clearTimeout(timer)
            timer = setTimeout(late, Math.max(0, Math.min(within, began + ALL_WITHIN - performance.now())))
          },
        })
        this.port.postMessage({ id, ...what }, pass)
      }).then(answer => {
        const { wrong } = answer
        // Nothing can be drawn on the graphics card in that room again: it is as one that took too long.
        if (wrong?.reset === true) throw new SceneSlow(0, String(wrong.message).slice(0, 2000), true)
        if (wrong) throw new SceneWrong(String(wrong.message).slice(0, 2000), number(wrong.line), number(wrong.column), wrong.late === true)
        return answer
      })
    } catch (error) {
      // What goes on for ever goes on until its worker is ended.
      if (error instanceof SceneSlow) this.close()
      throw error
    } finally {
      this.waiting.delete(id)
    }
  }

  /** Reads `code`; gives what can be set of it. */
  async load(code: string): Promise<SceneParam[]> {
    const { loaded, captions, camera, light, draws } = await this.ask({ load: code, uses: usesOf(code).length > 0, ...(usesOf(code).includes('parts') ? { parts: partsOf(code) } : {}) }, LOAD_WITHIN)
    this.says = captions === false
    this.steers = camera === true
    this.lights = light === true
    this.draws = draws !== false
    const params = paramsIn(loaded)
    this.keys = new Set(params.map(({ key }) => key))
    return params
  }

  async tune(placed: Placed): Promise<void> {
    await this.ask({ tune: placed }, LOAD_WITHIN, placed.images.map(([, image]) => image))
  }

  /** Where it takes the camera for so long (s), as it is set. */
  async way(seconds: number): Promise<Way> {
    return wayOf(await this.told('camera', TOLD, seconds))!
  }

  /** How it lights the figures for so long (s), as it is set. */
  async lit(seconds: number): Promise<Lit> {
    return litOf(await this.told('light', LIT, seconds))
  }

  private async told(what: 'camera' | 'light', many: number, seconds: number): Promise<Float32Array> {
    const count = Math.ceil(seconds * EACH) + 1
    const { told } = await this.ask({ told: { what, count, each: EACH } }, LOAD_WITHIN)
    // What is not as it was asked for is not even looked through.
    if (!(told instanceof Float32Array) || told.length !== count * many) throw new SceneWrong(`${what} gave nothing`)
    return told
  }

  /** The picture of a moment, and how long (ms) it took. */
  async draw(moment: Moment, within: number, pictures?: Pictures): Promise<{ picture: ImageBitmap, took: number, unread: string[] }> {
    const { picture, took, unread } = await this.ask({ draw: { ...moment, pictures } }, within, Object.values(pictures ?? {}).filter(picture => picture !== undefined))
    if (!(picture instanceof ImageBitmap)) throw new RoomClosed('no picture')
    return { picture, took: number(took) ?? 0, unread: Array.isArray(unread) ? [...this.keys].filter(key => unread.includes(key)) : [] }
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.leave()
    this.port.close()
    this.frame.remove()
    for (const { fail } of [...this.waiting.values()]) fail(new RoomClosed('closed'))
  }
}
