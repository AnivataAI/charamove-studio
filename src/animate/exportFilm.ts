// A film written as an MP4: every frame drawn in turn by a figure of its own (figureRun.ts), so it
// is the same whatever the page showed, and written to the file as it comes.

import type { StudioHost } from '../host.ts'
import { endOf, type Film } from './document.ts'
import type { Who } from './cast.ts'
import type { Run } from './figureRun.ts'
import type { Backdrops } from './backdrops.ts'
import type { Sounds } from './sounds.ts'
import type { Stretch, Written } from './written.ts'
import { AudioBufferSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output, StreamTarget, WavOutputFormat } from 'mediabunny'
import { breathe } from '../breathe.ts'
import { onceAt } from './atOnce.ts'
import { filmOf } from './cast.ts'
import { letteringFor } from './lettering.ts'
import { tonesFor } from './tones.ts'
import { castFor, compose, dropPages } from './compose.ts'
import { raisedBy } from './runUp.ts'
import { mixed, RATE } from './sounds.ts'
import { AUDIO_BITRATE, bitrateOf, codecOf, framesIn, sizedTo } from './written.ts'

/** What went wrong, for the page to say in its own words. */
export class ExportFailed extends Error {}

/** So long (ms) without a frame is told of as stuck. */
const STUCK = 30000

/** They are moved for so long (s) before a hand is raised. */
const RAISES = 0.5

/** What a film's pictures are drawn of, each as large as `size`. */
export interface Drawn {
  film: Film
  size: { width: number, height: number }
  /** Hers alone while it goes on, and those of the others with it; null for a film without a figure. */
  run: Run | null
  /** Its alone too. */
  backdrops: Backdrops
  signal: AbortSignal
}

/** Draws the film onto one canvas, a moment at a time: `heard` is told that it goes on, and throws where it is to stop. */
export async function drawer({ film, size, run, backdrops, signal }: Drawn, heard: (busy?: boolean) => void = () => { if (signal.aborted) throw new ExportFailed('stopped') }) {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d', { alpha: false })!
  // Where scenes take the camera and how they light her is known first: how she is drawn goes by it.
  film = await backdrops.steered(film, signal)
  heard(true)
  for (const [who, one] of run ? run.cast ?? new Map<Who, Run>([[undefined, run]]) : []) {
    const own = filmOf(film, who)
    one.setFilm(own)
    await one.shade(own)
  }
  await letteringFor(film)
  await tonesFor(film, backdrops, { signal, again: true })
  heard(true)
  return {
    canvas,
    /** Has them be at the picture `first` as if all before it had been drawn. */
    comeTo: async (first: number, fps: number) => {
      // A hand that is up then sways by how long it has been: from before it was raised they are moved, not only passed.
      const raised = new Map<Who, number>()
      let rested = performance.now()
      for (let index = 0; run && index < first; index += 1) {
        const time = onceAt(film, index / fps)
        for (const { who, run: one, film: own, high } of castFor(film, run, time, size.height)) {
          if (!one.pass) continue
          if (!raised.has(who)) raised.set(who, raisedBy(own, first / fps))
          if (time < raised.get(who)! - RAISES) one.pass(time)
          else {
            one.fit(high)
            while (!one.go(time, 24)) {
              await breathe()
              heard(true)
            }
          }
        }
        if (performance.now() - rested < 24) continue
        await breathe()
        heard(true)
        rested = performance.now()
      }
    },
    draw: async (time: number) => {
      time = onceAt(film, time)
      for (const { run: one, high } of run ? castFor(film, run, time, size.height) : []) {
        one.fit(high)
        while (!one.go(time, 24)) {
          await breathe()
          heard(true)
        }
      }
      // Looked up from now and then: it may be stopped meanwhile.
      const ready = backdrops.ready(film, time, { run, high: size.height }).then(() => true)
      while (!await Promise.race([ready, pause()])) heard()
      compose(context, film, time, run, backdrops)
    },
    done: dropPages,
  }
}

type Host = Pick<StudioHost, 'beginFile' | 'writeFile' | 'endFile'>

const targetOf = (host: Host, session: string) => new StreamTarget(new WritableStream({ write: ({ data, position }) => host.writeFile(session, position, data) }), { chunked: true, chunkSize: 4 << 20 })

/** A second of what is heard, from the sample `from` on. */
function pieceOf(heard: AudioBuffer, from: number): AudioBuffer {
  const length = Math.min(heard.sampleRate, heard.length - from)
  const piece = new AudioBuffer({ length, numberOfChannels: heard.numberOfChannels, sampleRate: heard.sampleRate })
  for (let channel = 0; channel < heard.numberOfChannels; channel += 1) piece.copyToChannel(heard.getChannelData(channel).subarray(from, from + length), channel)
  return piece
}

/** Only what is heard of a film, as a WAV: what the MP4 has before it is made smaller. */
export async function exportSound({ host, film, part, sounds, dir, name, signal, onProgress }: {
  host: Host
  film: Film
  part?: Stretch
  sounds: Sounds
  dir: string
  name: string
  signal: AbortSignal
  onProgress: (share: number) => void
}): Promise<string> {
  const { from, to } = part ?? { from: 0, to: film.seconds }
  const any = film.segments.some(segment => segment.row === 'sound' && segment.start < to && endOf(segment) > from)
  const heard = any && await mixed(film, sounds, from, to)
  if (!heard) throw new ExportFailed('no-sound')
  const check = () => { if (signal.aborted) throw new ExportFailed('stopped') }
  check()
  const session = await host.beginFile(dir, name, 'wav')
  let kept = false
  const output = new Output({ format: new WavOutputFormat(), target: targetOf(host, session) })
  try {
    const audio = new AudioBufferSource({ codec: 'pcm-s16' })
    output.addAudioTrack(audio)
    await output.start()
    for (let at = 0; at < heard.length; at += heard.sampleRate) {
      await audio.add(pieceOf(heard, at))
      onProgress(at / heard.length)
      await breathe()
      check()
    }
    audio.close()
    await output.finalize()
    const path = await host.endFile(session, true)
    kept = true
    onProgress(1)
    return path!
  } finally {
    if (!kept) {
      await output.cancel().catch(() => {})
      await host.endFile(session, false).catch(() => {})
    }
  }
}

export async function exportFilm({ host, film, as, part, run, backdrops, sounds, dir, name, signal, onProgress }: Omit<Drawn, 'size'> & {
  host: Host
  as: Written
  /** Only this of it is written; all of it when left out. */
  part?: Stretch
  sounds: Sounds
  dir: string
  name: string
  onProgress: (share: number) => void
}): Promise<string> {
  const frame = { ...sizedTo(film.frame, as.side), fps: as.fps }
  const [first, last] = framesIn(film, part ?? { from: 0, to: film.seconds }, frame.fps)
  const count = last - first
  const bitrate = bitrateOf(frame, as.quality)
  const config: VideoEncoderConfig = { codec: codecOf(frame, bitrate), width: frame.width, height: frame.height, bitrate, framerate: frame.fps, avc: { format: 'avc' } }
  if (typeof VideoEncoder === 'undefined' || !(await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) throw new ExportFailed('no-encoder')
  const heard = as.sound ? await mixed(film, sounds, first / frame.fps, part ? last / frame.fps : film.seconds) : null
  const aac = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: AUDIO_BITRATE }
  if (heard && (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(aac).catch(() => null))?.supported)) throw new ExportFailed('no-sound-encoder')
  if (signal.aborted) throw new ExportFailed('stopped')

  const session = await host.beginFile(dir, name, 'mp4')
  let kept = false
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: targetOf(host, session) })
  let failed: unknown = null
  const adding: Promise<void>[] = []
  let moved = performance.now()
  const video = new EncodedVideoPacketSource('avc')
  const encoder = new VideoEncoder({
    output(chunk, about) {
      moved = performance.now()
      // WebKit encodes in the narrow range and says it did not: players would show it washed out.
      if (about?.decoderConfig) about.decoderConfig.colorSpace = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false }
      adding.push(video.add(EncodedPacket.fromEncodedChunk(chunk), about).catch(error => { failed ??= error }))
    },
    error(error) { failed ??= error },
  })
  try {
    encoder.configure(config)
    output.addVideoTrack(video, { frameRate: frame.fps })
    const audio = heard && new AudioBufferSource({ codec: 'aac', bitrate: AUDIO_BITRATE })
    if (audio) output.addAudioTrack(audio)
    await output.start()
    // The sound first, in pieces as the pictures come up to them: a file is read from its start.
    let sounded = 0
    const sound = async (until: number) => {
      while (audio && sounded < heard.length && sounded / heard.sampleRate < until) {
        const piece = pieceOf(heard, sounded)
        await audio.add(piece)
        sounded += piece.length
      }
    }
    const check = () => {
      if (signal.aborted) throw new ExportFailed('stopped')
      if (failed) throw failed
      if (performance.now() - moved > STUCK) throw new ExportFailed('stuck')
    }
    const frames = await drawer({ film, size: frame, run, backdrops, signal }, busy => {
      if (busy) moved = performance.now()
      check()
    })
    // What is written of it is what all of it has there.
    await frames.comeTo(first, frame.fps)
    for (let index = 0; index < count; index += 1) {
      const time = index / frame.fps
      await frames.draw((first + index) / frame.fps)
      const picture = new VideoFrame(frames.canvas, { timestamp: Math.round(index * 1e6 / frame.fps), duration: Math.round(1e6 / frame.fps) })
      encoder.encode(picture, { keyFrame: index % (2 * frame.fps) === 0 })
      picture.close()
      await sound(time + 1)
      do {
        await breathe()
        check()
      } while (encoder.encodeQueueSize > 4)
      if (index % 5 === 0) onProgress(index / count)
    }
    await sound(Infinity)
    await encoder.flush()
    await Promise.all(adding)
    check()
    video.close()
    audio?.close()
    await output.finalize()
    const path = await host.endFile(session, true)
    kept = true
    onProgress(1)
    return path!
  } finally {
    dropPages()
    if (encoder.state !== 'closed') encoder.close()
    if (!kept) {
      await output.cancel().catch(() => {})
      await host.endFile(session, false).catch(() => {})
    }
  }
}

const pause = () => new Promise<false>(resolve => { setTimeout(() => resolve(false), 200) })
