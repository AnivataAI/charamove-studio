// What stands behind her at a time: a picture, that frame of a video, or what a scene draws then (../scenes/). A video is decoded as it goes on, a few
// frames ahead of what is seen, and begins again when it is over. Whoever draws a film has backdrops of their own:
// each is at another place in the video.

import type { Film, Segment } from './document.ts'
import type { Around, Scenes } from '../scenes/scenes.ts'
import { endOf, gone, roundOf, seenIn } from './document.ts'
import { alsoAt, seenAt, type Of } from './sides.ts'

/** What is drawn into (a canvas's 2D context). */
export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export interface Still {
  readonly width: number
  readonly height: number
  draw(context: Context, x: number, y: number, width: number, height: number): void
  /** One goes out as another comes: it is drawn on an empty page of its own. */
  readonly crossed?: boolean
}

/** A frame of a video, seen from `at` on, seconds into it. */
export interface Frame extends Still {
  readonly at: number
  close(): void
}

export interface Moving {
  /** How long it is before it begins again. */
  readonly seconds: number
  /** Its frames from the one seen at `from` on, to its end. */
  frames(from: number): AsyncGenerator<Frame, void, undefined>
}

/** So many frames are had ahead: enough to begin again without a halt, and few enough for the decoder, which has no more than some. */
const AHEAD = 5
/** Farther on than this (s) it is gone to, not decoded up to. */
const NEAR = 1
/** Files round their times: a frame is seen so much (s) sooner, or now and then the one before it would be. */
const EARLY = 0.004
/** So long (s) before it is seen a video is made ready while the film plays. */
const SOON = 1

/** So long (ms) without a frame a video is taken for one that cannot be read. */
const STUCK = 25000

/** A video from where it was last looked at on. Its times go on when it begins again. */
export class Reel {
  /** What is seen, until something of another time is there. */
  shown: Frame | null = null
  /** What comes after it, as far as it is decoded. */
  private ahead: Frame[] = []
  /** The last that came too late to be seen, and was let go. */
  private dropped = -Infinity
  /** `shown` is of the decoding that goes on, not of one before it. */
  private landed = false
  /** Where the decoding that goes on was begun; one gone away from gives nothing more. */
  private from: number | null = null
  private turn = 0
  /** When it was begun, and how long it took to its first frame (ms). */
  private begun = 0
  private took = 0
  private asked = 0
  /** It has one frame only: nothing comes after it. */
  private single = false
  /** What was asked for when the decoding broke. */
  private broke: number | null = null
  private failure: unknown = null
  private waiting: (() => void)[] = []
  private emptied: (() => void) | null = null

  constructor(private readonly moving: Moving) {}

  /** Shows the frame at `time`; false while it is still being got, and `more` settles once there is more. */
  at(time: number): boolean {
    if (this.failure) throw this.failure
    time += EARLY
    this.asked = time
    // The first there is is shown even when another time is asked for by now, or nothing would move while one is dragged.
    while (this.ahead.length > 0 && (!this.landed || this.ahead[0].at <= time)) {
      this.shown?.close()
      this.shown = this.ahead.shift()!
      this.landed = true
    }
    if (this.landed && this.single) return true
    if (this.from === null) {
      this.go(time)
    } else if (this.landed) {
      // Behind by what it took to get here it would be so again: it goes on, and catches up.
      const reach = NEAR + 2 * this.took / 1000
      // Of those let go one may be what is asked for now.
      const missed = this.dropped > this.shown!.at && time >= this.shown!.at
      if (missed || time < this.shown!.at || time > Math.max((this.ahead.at(-1) ?? this.shown!).at, this.from) + reach) this.go(time)
    }
    this.room()
    return this.landed && this.ahead.length > 0
  }

  /** Settles once there is a frame more, or none can come. */
  more(): Promise<void> {
    return new Promise(resolve => { this.waiting.push(resolve) })
  }

  private go(time: number): void {
    for (const frame of this.ahead) frame.close()
    this.ahead = []
    this.landed = false
    this.dropped = -Infinity
    this.from = time
    this.begun = performance.now()
    void this.run(++this.turn, time)
  }

  private async run(turn: number, time: number): Promise<void> {
    const { seconds } = this.moving
    let round = Math.floor(time / seconds)
    let into = time - round * seconds
    try {
      for (let first = true;; round += 1, into = 0) {
        let count = 0
        for await (const frame of this.moving.frames(into)) {
          // Some go on past what they say is their length.
          if (turn !== this.turn || frame.at >= seconds) {
            frame.close()
            break
          }
          if (first) this.took = performance.now() - this.begun
          // The first one is there from where it was gone to, and that of a round from its beginning, whatever it says.
          const at = count > 0 ? round * seconds + frame.at : first ? Math.min(time, round * seconds + frame.at) : round * seconds
          first = false
          // Late already: those before it are seen no more.
          while (at <= this.asked && this.ahead.length > 0) {
            const late = this.ahead.pop()!
            this.dropped = Math.max(this.dropped, late.at)
            late.close()
          }
          this.ahead.push({ ...frame, at })
          count += 1
          this.tell()
          while (turn === this.turn && this.ahead.length >= AHEAD) await new Promise<void>(resolve => { this.emptied = resolve })
        }
        if (turn !== this.turn) return
        if (count === 0) throw new Error('no frames')
        if (count === 1 && into === 0) {
          this.single = true
          return this.tell()
        }
      }
    } catch (error) {
      if (turn !== this.turn) return
      // The system may take a decoder back, and give another: only what breaks twice at one place is broken.
      if (this.broke !== null && Math.abs(this.asked - this.broke) < NEAR) this.failure = error
      this.broke = this.asked
      this.from = null
      this.tell()
    }
  }

  private room(): void {
    const { emptied } = this
    this.emptied = null
    emptied?.()
  }

  private tell(): void {
    for (const tell of this.waiting.splice(0)) tell()
  }

  dispose(): void {
    this.turn += 1
    for (const frame of this.ahead) frame.close()
    this.shown?.close()
    this.ahead = []
    this.shown = null
    this.landed = false
    this.failure = new Error('the video was let go')
    this.room()
    this.tell()
  }
}

/** A film looked at as it is, without anyone in it. */
const alone = ({ frame }: Film): Around => ({ run: null, high: frame.height })

/** The longest side (px) a picture is looked at with to mask by it. */
const MASKED = 2048
const masks = new WeakMap<ImageBitmap, OffscreenCanvas>()
/** `picture` as what is seen through it: all where it is white, nothing where it is black or see-through. */
function maskOf(picture: ImageBitmap): OffscreenCanvas {
  let mask = masks.get(picture)
  if (mask) return mask
  const scale = Math.min(1, MASKED / Math.max(picture.width, picture.height))
  mask = new OffscreenCanvas(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)))
  const context = mask.getContext('2d', { willReadFrequently: true })!
  context.drawImage(picture, 0, 0, mask.width, mask.height)
  const pixels = context.getImageData(0, 0, mask.width, mask.height)
  const { data } = pixels
  for (let at = 0; at < data.length; at += 4) data[at + 3] *= (0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2]) / 255
  context.putImageData(pixels, 0, 0)
  masks.set(picture, mask)
  return mask
}

export type Pictures = ReadonlyMap<string, ImageBitmap>
export type Videos = ReadonlyMap<string, Moving>

export class Backdrops {
  private readonly reels = new Map<string, { moving: Moving, reel: Reel }>()
  /** Of those that pass over into their beginning: which is seen by their ids, and which goes out over it, how much of it there still is. */
  private readonly passing = new Map<string, { seen: string, out: string, share: number }>()

  /** `onLost` is told of a video that can be read no more. */
  constructor(private readonly pictures: Pictures, private readonly videos: Videos, private readonly onLost: (media: string, moving: Moving) => void, /** Those drawn by code, behind her and before her. */ readonly scenes: Pick<Scenes, 'ask' | 'any' | 'ready' | 'says' | 'steered' | 'still' | 'work' | 'dispose'> | null = null) {}

  /** What there is of `segment` now, `of` that side of a cut where it is on that by itself: of a video, what `ask` or `ready` last had shown. */
  still(segment: Segment, of?: Of): Still | null {
    if (segment.kind === 'code') return this.scenes?.still(segment, of) ?? null
    const picture = this.pictures.get(segment.media!)
    if (picture) return { width: picture.width, height: picture.height, draw: (context, x, y, width, height) => context.drawImage(picture, x, y, width, height) }
    const passing = this.passing.get(segment.id)
    const [seen, out] = [this.reels.get(passing?.seen ?? segment.id)?.reel.shown, passing && passing.share > 0 ? this.reels.get(passing.out)?.reel.shown : null]
    if (!seen || !out) return seen ?? out ?? null
    return {
      width: seen.width,
      height: seen.height,
      crossed: true,
      draw: (context, ...to) => {
        context.globalAlpha = 1 - passing!.share
        seen.draw(context, ...to)
        context.globalCompositeOperation = 'lighter'
        context.globalAlpha = passing!.share
        out.draw(context, ...to)
        context.globalAlpha = 1
        context.globalCompositeOperation = 'source-over'
      },
    }
  }

  /** The film's picture `media` as a mask, once it is there. */
  mask(media: string): OffscreenCanvas | null {
    const picture = this.pictures.get(media)
    return picture ? maskOf(picture) : null
  }

  /** Whether a scene shows what is said at `time` itself: the captions stay away. */
  says(film: Film, time: number): boolean {
    return this.scenes?.says(film, time) ?? false
  }

  /** `film` once it is known where its scenes take the camera, to be drawn from its beginning. */
  async steered(film: Film, signal: AbortSignal): Promise<Film> {
    return await this.scenes?.steered(film, true, signal) ?? film
  }

  /** Whether there is something of all that is seen at `time`, be it of another moment. */
  any(film: Film, time: number): boolean {
    return this.reach(film, time, SOON).every(({ reel, now }) => !now || reel.shown) && (this.scenes?.any(film, time) ?? true)
  }

  /** Whether all that is seen at `time` is there; what is not is being got, and with it what is seen soon after. */
  ask(film: Film, time: number, around: Around = alone(film)): boolean {
    const drawn = this.scenes?.ask(film, time, this.with(around), around.playing ? SOON : 0) ?? true
    // Each is asked for, also when one before it is not there yet.
    return this.reach(film, time, SOON).map(({ segment, moving, reel, at, now }) => {
      try {
        return reel.at(at) || !now
      } catch {
        this.onLost(segment.media!, moving)
        return true
      }
    }).every(there => there) && drawn
  }

  /** Whether what works on the picture (../scenes/uses.ts) has done so for `time`; if not it is being done. Those of `run` stand as they do then, and the rest is there. */
  work(film: Film, time: number, around: Around): boolean {
    return this.scenes?.work(film, time, this.with(around)) ?? true
  }

  private with(around: Around): Around {
    return { ...around, stills: this }
  }

  /** Settles once all that is seen at `time` is there, with those of `run` as they stand now; throws when some cannot be read. */
  async ready(film: Film, time: number, around: Around = alone(film)): Promise<void> {
    const videos = this.moved(film, time)
    const drawn = this.scenes?.ready(film, time, this.with(around), videos)
    // Waited for below, after the others.
    drawn?.catch(() => {})
    await videos
    await drawn
  }

  /** Settles once the videos seen at `time` are there. */
  private async moved(film: Film, time: number): Promise<void> {
    for (const { id, segment, moving, reel, at, now } of this.reach(film, time, 0)) {
      // Made ready, not seen yet.
      if (!now && id !== segment.id) {
        try { reel.at(at) } catch { /* It is told of when it is seen. */ }
        continue
      }
      try {
        while (!reel.at(at)) await soon(reel.more())
      } catch (error) {
        // Slow is not lost.
        if (error instanceof Error && error.message === 'stuck') throw error
        // Nor is one that was let go meanwhile.
        if (this.reels.get(id)?.reel === reel) this.onLost(segment.media!, moving)
        throw new Error('media-lost')
      }
    }
  }

  /** The videos seen from `time` to `soon` after it, and where in them; the others are let go. */
  private reach(film: Film, time: number, soon: number) {
    const also = alsoAt(film, time)
    const reached = film.segments.flatMap(segment => {
      if (segment.kind !== 'video') return []
      const seen = seenAt(segment, time, also)
      if (seen === null && (segment.start > time + soon || time >= endOf(segment))) return []
      const moving = this.videos.get(segment.media!)
      if (!moving) return []
      return this.takes(segment, moving, gone(segment, seen ?? segment.start)).map(({ id, at, now }) => {
        let had = this.reels.get(id)
        if (had?.moving !== moving) {
          had?.reel.dispose()
          this.reels.set(id, had = { moving, reel: new Reel(moving) })
        }
        return { id, segment, moving, reel: had.reel, at, now: now && seen !== null }
      })
    })
    for (const [id, { reel }] of this.reels) {
      if (reached.some(({ id: other }) => other === id)) continue
      reel.dispose()
      this.reels.delete(id)
    }
    for (const id of this.passing.keys()) if (!reached.some(({ segment }) => segment.id === id)) this.passing.delete(id)
    return reached
  }

  /** What is played of a video for what it is at `at` seconds: itself; or, where it passes over into its beginning, two by turns, each from its beginning to its end while the other goes out. */
  private takes(segment: Segment, { seconds }: Moving, at: number): { id: string, at: number, now: boolean }[] {
    const { id } = segment
    const round = roundOf(seconds, segment)
    if (round === seconds) {
      this.passing.delete(id)
      return [{ id, at, now: true }]
    }
    const share = seenIn(segment, at, seconds).out?.share ?? 0
    const names = [`${id}/0`, `${id}/1`]
    const seen = ((Math.floor(at / round) % 2) + 2) % 2
    this.passing.set(id, { seen: names[seen], out: names[1 - seen], share })
    return names.map((name, side) => {
      // Its own rounds are every other one; done with one it waits at the beginning of its next.
      const own = Math.floor((at / round - side) / 2)
      const since = at - (own * 2 + side) * round
      return { id: name, at: since <= seconds ? own * seconds + since : (own + 1) * seconds, now: side === seen || share > 0 }
    })
  }

  dispose(): void {
    const reels = [...this.reels.values()]
    this.reels.clear()
    for (const { reel } of reels) reel.dispose()
    this.scenes?.dispose()
  }
}

/** `more`, unless it takes too long. */
export async function soon(more: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout>
  await Promise.race([more, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('stuck')), STUCK) })]).finally(() => clearTimeout(timer))
}
