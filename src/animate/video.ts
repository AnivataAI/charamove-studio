// A video that stands behind her, read a piece at a time and decoded by the system. Its own sound is not used.

import type { Frame, Moving } from './backdrops.ts'
import { CustomSource, Input, MATROSKA, MP4, QTFF, VideoSampleSink, WEBM } from 'mediabunny'

export class Video implements Moving {
  private constructor(private readonly input: Input, private readonly sink: VideoSampleSink, private readonly begins: number, readonly width: number, readonly height: number, readonly seconds: number) {}

  /** Opens a video of `size` bytes; throws when it is none, or of a kind that this computer cannot decode. */
  static async open(size: number, read: (from: number, length: number) => Promise<ArrayBuffer>): Promise<Video> {
    const source = new CustomSource({ getSize: () => size, read: async (from, to) => new Uint8Array(await read(from, to - from)), prefetchProfile: 'fileSystem' })
    const input = new Input({ source, formats: [MP4, QTFF, WEBM, MATROSKA] })
    try {
      const track = await input.getPrimaryVideoTrack()
      if (!track || !(await track.canDecode())) throw new Error('not-a-video')
      const [starts, ends, width, height] = await Promise.all([track.getFirstTimestamp(), track.computeDuration(), track.getDisplayWidth(), track.getDisplayHeight()])
      const sink = new VideoSampleSink(track)
      // What is before 0 was cut off, and is not to be seen. What says it can be decoded may still not be: its first
      // frame tells, and where it begins; one cut without a key frame has none for a while.
      const samples = sink.samples(Math.max(0, starts))
      const { value: first } = await samples.next()
      const begins = first ? Math.max(0, starts, first.timestamp) : 0
      first?.close()
      await samples.return(undefined)
      const seconds = Math.round((ends - begins) * 1000) / 1000
      if (!first || !(seconds > 0)) throw new Error('not-a-video')
      return new Video(input, sink, begins, width, height, seconds)
    } catch (error) {
      input.dispose()
      throw error
    }
  }

  async *frames(from: number): AsyncGenerator<Frame, void, undefined> {
    const samples = this.sink.samples(this.begins + from)
    try {
      for (;;) {
        const { done, value: sample } = await samples.next()
        if (done) return
        yield {
          at: Math.max(0, sample.timestamp - this.begins),
          width: sample.displayWidth,
          height: sample.displayHeight,
          draw: (context, x, y, width, height) => sample.draw(context, x, y, width, height),
          close: () => sample.close(),
        }
      }
    } finally {
      await samples.return(undefined)
    }
  }

  dispose(): void {
    this.input.dispose()
  }
}
