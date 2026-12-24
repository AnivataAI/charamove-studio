// Listens to a voice off the page's own thread: a song takes many seconds.

import type { Heard } from './align.ts'
import type { Asked } from './commands.ts'
import type { Line, Said } from './speech.ts'
import { listen } from './align.ts'
import { mouthBySound, mouthByWords, phrases } from './mouth.ts'

export interface HearingAsked {
  id: number
  /** What the voice is known by; `samples` once for each. */
  key: string
  samples?: Float32Array
  rate: number
  /** Null: by the sound alone. */
  said: Said[] | null
  lines: Line[]
  mouth: boolean
}
export interface HearingTold {
  id: number
  mouth: Asked[]
  phrases: { start: number, end: number, loud: number }[]
  error?: string
}

let last: { key: string, heard: Heard } | null = null

self.onmessage = ({ data }: MessageEvent<HearingAsked>) => {
  const told: HearingTold = { id: data.id, mouth: [], phrases: [] }
  try {
    if (data.samples) last = { key: data.key, heard: listen(data.samples, data.rate) }
    if (last?.key !== data.key) throw new Error('voice not heard yet')
    const { heard } = last
    told.phrases = phrases(heard)
    if (data.mouth) told.mouth = data.said && data.said.some(({ sound }) => sound !== '_') ? mouthByWords(heard, data.said, data.lines) : mouthBySound(heard)
  } catch (error) {
    told.error = error instanceof Error ? error.message : String(error)
  }
  self.postMessage(told)
}
