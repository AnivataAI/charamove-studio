// What is heard: the film's sounds decoded, played from any moment, and mixed whole for the export.

import type { Film, Segment } from './document.ts'
import { gainAt } from './changing.ts'
import { endOf } from './document.ts'

export type Sounds = ReadonlyMap<string, AudioBuffer>

export const RATE = 48000
/** How often (s) it is said anew how loud one is, where that changes. */
const SAID = 0.01

/** Puts what `film` has to be heard from `from` on into `context`, `from` being heard at its time `when`. */
function place(context: BaseAudioContext, into: AudioNode, film: Film, sounds: Sounds, from: number, when: number): AudioBufferSourceNode[] {
  return film.segments.flatMap((segment: Segment) => {
    const sound = segment.row === 'sound' ? sounds.get(segment.media!) : undefined
    const end = Math.min(endOf(segment), film.seconds)
    if (!sound || end <= from) return []
    const late = Math.max(0, from - segment.start)
    const offset = (segment.into ?? 0) + late
    const length = Math.min(end - Math.max(from, segment.start), sound.duration - offset)
    if (!(length > 0)) return []
    const source = context.createBufferSource()
    source.buffer = sound
    const start = when + Math.max(0, segment.start - from)
    const gain = context.createGain()
    // As it changes it goes through one more: it comes and goes on top of that.
    const full = segment.keys?.gain ? 1 : segment.gain ?? 1
    // A few milliseconds in and out: a sound cut in the middle would click. Longer than it all, they share it.
    let [fadeIn, fadeOut] = [Math.max(0.004, segment.fadeIn ?? 0), Math.max(0.004, segment.fadeOut ?? 0)]
    const over = Math.max(1, (fadeIn + fadeOut) / (late + length))
    ;[fadeIn, fadeOut] = [fadeIn / over, fadeOut / over]
    const now = full * Math.min(1, late / fadeIn, length / fadeOut)
    gain.gain.setValueAtTime(now, start)
    if (late < fadeIn) gain.gain.linearRampToValueAtTime(full, start + fadeIn - late)
    if (length > fadeOut) gain.gain.setValueAtTime(full, start + length - fadeOut)
    gain.gain.linearRampToValueAtTime(0, start + length)
    if (segment.keys?.gain) {
      const loud = context.createGain()
      const count = Math.max(2, Math.ceil(length / SAID) + 1)
      loud.gain.setValueCurveAtTime(Float32Array.from({ length: count }, (_, index) => gainAt(segment, segment.start + late + length * index / (count - 1))), start, length)
      gain.connect(loud).connect(into)
    } else {
      gain.connect(into)
    }
    source.connect(gain)
    source.start(start, offset, length)
    return [source]
  })
}

/** The film's sound from `from` to `to`; null when there is none in all of it. */
export async function mixed(film: Film, sounds: Sounds, from = 0, to = film.seconds): Promise<AudioBuffer | null> {
  if (!film.segments.some(segment => segment.row === 'sound' && sounds.has(segment.media!))) return null
  const context = new OfflineAudioContext(2, Math.ceil((to - from) * RATE), RATE)
  place(context, context.destination, film, sounds, from, 0)
  return context.startRendering()
}

/** Plays a film's sounds, and is the clock while it does: what is seen goes by what is heard. */
export class Transport {
  private context: AudioContext | null = null
  private sources: AudioBufferSourceNode[] = []
  /** `silent`: nothing is heard, and the time is the computer's own. */
  private started: { when: number, from: number, silent: boolean } | null = null

  /** Decodes a sound file's bytes. */
  decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes)
  }

  get playing(): boolean {
    return this.started !== null
  }

  /** What is heard now, seconds into the film; null while nothing plays. */
  get time(): number | null {
    if (!this.started) return null
    if (this.started.silent) return this.started.from + performance.now() / 1000 - this.started.when
    if (!this.context) return null
    const late = this.context.outputLatency || this.context.baseLatency || 0
    return Math.max(this.started.from, this.started.from + this.context.currentTime - this.started.when - late)
  }

  /** `ticks`: a click is heard at each too, a higher one at those that begin a bar. */
  async play(film: Film, sounds: Sounds, from: number, ticks: readonly { time: number, opens: boolean }[] = []): Promise<void> {
    this.stop()
    if (!film.segments.some(({ row }) => row === 'sound')) {
      this.started = { when: performance.now() / 1000, from, silent: true }
      return
    }
    this.context ??= new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' })
    const asked = ++this.asked
    if (this.context.state !== 'running') await this.context.resume()
    // Stopped, or asked for again, while it woke.
    if (asked !== this.asked || !this.context) return
    const when = this.context.currentTime + 0.06
    this.sources = place(this.context, this.context.destination, film, sounds, from, when)
    for (const { time, opens } of ticks) {
      if (time < from || time >= film.seconds) continue
      const source = this.context.createBufferSource()
      source.buffer = this.clicks[opens ? 0 : 1] ??= click(this.context, opens ? 1800 : 1200)
      source.connect(this.context.destination)
      source.start(when + time - from)
      this.sources.push(source)
    }
    this.started = { when, from, silent: false }
  }

  private asked = 0
  private readonly clicks: (AudioBuffer | undefined)[] = []

  stop(): void {
    this.asked += 1
    for (const source of this.sources) {
      try { source.stop() } catch { /* not begun */ }
      source.disconnect()
    }
    this.sources = []
    this.started = null
  }

  dispose(): void {
    this.stop()
    void this.context?.close()
    this.context = null
  }
}

/** The voice by itself over the whole film, one channel: what the mouth is fitted to. */
export async function voiceOf(film: Film, sounds: Sounds, rate: number): Promise<Float32Array> {
  const only = { ...film, segments: film.segments.filter(({ row, kind }) => row === 'sound' && kind === 'voice').map(segment => ({ ...segment, gain: 1, keys: undefined, fadeIn: 0, fadeOut: 0 })) }
  const context = new OfflineAudioContext(1, Math.max(1, Math.ceil(film.seconds * rate)), rate)
  place(context, context.destination, only, sounds, 0, 0)
  return (await context.startRendering()).getChannelData(0).slice()
}

/** All of `sound`, one channel: what its beats are looked for in. */
export async function oneChannel(sound: AudioBuffer, rate: number): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * rate)), rate)
  const source = context.createBufferSource()
  source.buffer = sound
  source.connect(context.destination)
  source.start()
  return (await context.startRendering()).getChannelData(0).slice()
}

/** A short click, `hertz` high. */
function click(context: BaseAudioContext, hertz: number): AudioBuffer {
  const made = context.createBuffer(1, Math.round(0.04 * RATE), RATE)
  const samples = made.getChannelData(0)
  for (let index = 0; index < samples.length; index += 1) samples[index] = 0.5 * Math.exp(-index / RATE / 0.008) * Math.sin(2 * Math.PI * hertz * index / RATE)
  return made
}
