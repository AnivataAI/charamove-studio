// What stands behind her at a time: a picture, or that frame of a video. A video is decoded as it goes on, a few
// frames ahead of what is seen, and begins again when it is over. Whoever draws a film has backdrops of their own:
// each is at another place in the video.

import type { Film, Segment } from './document.ts'
import { endOf } from './document.ts'

/** What is drawn into (a canvas's 2D context). */
export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export interface Still {
  readonly width: number
  readonly height: number
  draw(context: Context, x: number, y: number, width: number, height: number): void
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

/** A video from where it was last looked at on. Its times go on when it begins again. */
export class Reel {
  /** What is seen, until something of another time is there. */
  shown: Frame | null = null
  /** What comes after it, as far as it is decoded. */
  private ahead: Frame[] = []
  /** `shown` is of the decoding that goes on, not of one before it. */
  private landed = false
  /** Where the decoding that goes on was begun; one gone away from gives nothing more. */
  private from: number | null = null
  private turn = 0
  /** It has one frame only: nothing comes after it. */
  private single = false
  private failure: unknown = null
  private waiting: (() => void)[] = []
  private emptied: (() => void) | null = null

  constructor(private readonly moving: Moving) {}

  /** Shows the frame at `time`; false while it is still being got, and `more` settles once there is more. */
  at(time: number): boolean {
    if (this.failure) throw this.failure
    time += EARLY
    while (this.ahead.length > 0 && this.ahead[0].at <= time) {
      this.shown?.close()
      this.shown = this.ahead.shift()!
      this.landed = true
    }
    if (this.landed && this.single) return true
    const first = this.landed ? this.shown! : this.ahead[0]
    const newest = this.ahead.at(-1) ?? first
    if (this.from === null) this.go(time)
    // On its way to where it was asked for before: there first, or none would be seen while a time is dragged.
    else if (first && (time < first.at || time > Math.max(newest.at, this.from) + NEAR)) this.go(time)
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
    this.from = time
    void this.run(++this.turn, time)
  }

  private async run(turn: number, time: number): Promise<void> {
    const { seconds } = this.moving
    let round = Math.floor(time / seconds)
    let into = time - round * seconds
    try {
      for (;; round += 1, into = 0) {
        let count = 0
        for await (const frame of this.moving.frames(into)) {
          // Some go on past what they say is their length.
          if (turn !== this.turn || frame.at >= seconds) {
            frame.close()
            break
          }
          this.ahead.push({ ...frame, at: round * seconds + frame.at })
          count += 1
          this.tell()
          while (turn === this.turn && this.ahead.length >= AHEAD) await new Promise<void>(resolve => { this.emptied = resolve })
        }
        if (turn !== this.turn) return
        if (count === 0) throw new Error('media-lost')
        if (count === 1 && into === 0) {
          this.single = true
          return this.tell()
        }
      }
    } catch (error) {
      if (turn !== this.turn) return
      this.failure = error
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

export type Pictures = ReadonlyMap<string, ImageBitmap>
export type Videos = ReadonlyMap<string, Moving>

export class Backdrops {
  private readonly reels = new Map<string, { moving: Moving, reel: Reel }>()

  /** `onLost` is told of a video that could be read no more; without it, `ready` throws. */
  constructor(private readonly pictures: Pictures, private readonly videos: Videos, private readonly onLost?: (media: string, error: unknown) => void) {}

  /** What there is of `segment` now: of a video, what `ask` or `ready` last had shown. */
  still(segment: Segment): Still | null {
    const picture = this.pictures.get(segment.media!)
    if (picture) return { width: picture.width, height: picture.height, draw: (context, x, y, width, height) => context.drawImage(picture, x, y, width, height) }
    return this.reels.get(segment.id)?.reel.shown ?? null
  }

  /** Whether all that is seen at `time` is there; what is not is being got, and with it what is seen soon after. */
  ask(film: Film, time: number): boolean {
    // Each is asked for, also when one before it is not there yet.
    return this.reach(film, time, SOON).map(({ segment, reel, at, now }) => {
      try {
        return reel.at(at) || !now
      } catch (error) {
        this.onLost?.(segment.media!, error)
        return true
      }
    }).every(there => there)
  }

  /** Settles once all that is seen at `time` is there. */
  async ready(film: Film, time: number): Promise<void> {
    for (const { reel, at } of this.reach(film, time, 0)) while (!reel.at(at)) await reel.more()
  }

  /** The videos seen from `time` to `soon` after it, and where in them; the others are let go. */
  private reach(film: Film, time: number, soon: number) {
    const reached = film.segments.flatMap(segment => {
      if (segment.kind !== 'video' || segment.start > time + soon || time >= endOf(segment)) return []
      const moving = this.videos.get(segment.media!)
      if (!moving) return []
      let had = this.reels.get(segment.id)
      if (had?.moving !== moving) {
        had?.reel.dispose()
        this.reels.set(segment.id, had = { moving, reel: new Reel(moving) })
      }
      return [{ segment, reel: had.reel, at: (segment.into ?? 0) + Math.max(0, time - segment.start), now: time >= segment.start }]
    })
    for (const [id, { reel }] of this.reels) {
      if (reached.some(({ segment }) => segment.id === id)) continue
      reel.dispose()
      this.reels.delete(id)
    }
    return reached
  }

  dispose(): void {
    for (const { reel } of this.reels.values()) reel.dispose()
    this.reels.clear()
  }
}
