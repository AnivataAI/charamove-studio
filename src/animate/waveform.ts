// How loud a sound is along its length, measured once, for drawing it.

const STEP = 0.005

export interface Loudness {
  /** The loudest between two times, 0 to 1 with the sound's loudest 1. */
  between(from: number, to: number): number
}

const kept = new WeakMap<object, Loudness>()

export function loudness(sound: Pick<AudioBuffer, 'sampleRate' | 'length' | 'numberOfChannels' | 'getChannelData'>): Loudness {
  const had = kept.get(sound)
  if (had) return had
  const size = Math.max(1, Math.round(sound.sampleRate * STEP))
  // Halved again and again, so that a song in a few hundred pixels is not read whole for each.
  const levels = [new Float32Array(Math.ceil(sound.length / size))]
  for (let channel = 0; channel < sound.numberOfChannels; channel += 1) {
    const samples = sound.getChannelData(channel)
    for (let index = 0; index < samples.length; index += 1) {
      const at = Math.floor(index / size)
      const value = Math.abs(samples[index])
      if (value > levels[0][at]) levels[0][at] = value
    }
  }
  while (levels.at(-1)!.length > 1) {
    const last = levels.at(-1)!
    const next = new Float32Array(Math.ceil(last.length / 2))
    for (let index = 0; index < last.length; index += 1) next[index >> 1] = Math.max(next[index >> 1], last[index])
    levels.push(next)
  }
  const most = levels.at(-1)![0] || 1
  const made: Loudness = {
    between(from, to) {
      const step = size / sound.sampleRate
      const level = Math.min(levels.length - 1, Math.max(0, Math.floor(Math.log2(Math.max(1, (to - from) / step)))))
      const wide = step * 2 ** level
      let found = 0
      for (let at = Math.max(0, Math.floor(from / wide)); at <= Math.floor(to / wide) && at < levels[level].length; at += 1) found = Math.max(found, levels[level][at])
      return found / most
    },
  }
  kept.set(sound, made)
  return made
}
