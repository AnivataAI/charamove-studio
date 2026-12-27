import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levelsOf, RATE } from './levels.ts'
import { BANDS } from './sense.js'

// The one of node would keep the tests from ending.
globalThis.MessageChannel = class {
  port1: { onmessage: (() => void) | null } = { onmessage: null }
  port2 = { postMessage: () => { setImmediate(() => this.port1.onmessage?.()) } }
} as never

const RATE_OF_SOUND = 48000
/** A second of each of `tones` (Hz), one after another, 0 for silence; on two channels by turns. */
function sound(tones: readonly number[]) {
  const length = tones.length * RATE_OF_SOUND
  const channels = [0, 1].map(channel => Float32Array.from({ length }, (_, at) => {
    const index = Math.floor(at / RATE_OF_SOUND)
    return index % 2 === channel ? Math.sin(2 * Math.PI * tones[index] * at / RATE_OF_SOUND) : 0
  }))
  return { sampleRate: RATE_OF_SOUND, length, numberOfChannels: 2, getChannelData: (index: number) => channels[index] }
}
/** The band a pitch is in: they go from 40 to 12000 Hz, each as many times higher than the last. */
const bandOf = (tone: number) => Math.floor(Math.log(tone / 40) / Math.log(12000 / 40) * BANDS)

test('a tone is loud in the band of its pitch, and nowhere far from it', async () => {
  const tones = [220, 1000, 5000]
  const { loud, bands } = await levelsOf(sound([...tones, 0]))
  assert.equal(loud.length, 4 * RATE)
  assert.equal(bands.length, 4 * RATE * BANDS)
  for (const [index, tone] of tones.entries()) {
    const at = (index + 0.5) * RATE
    const row = [...bands.subarray(at * BANDS, (at + 1) * BANDS)]
    assert.ok(loud[at] > 240, `${tone} Hz: ${loud[at]}`)
    assert.ok(row[bandOf(tone)] > 240, `${tone} Hz in ${bandOf(tone)}: ${row}`)
    for (const other of tones) if (other !== tone) assert.ok(row[bandOf(other)] < 10, `${tone} Hz in ${bandOf(other)}: ${row}`)
  }
  const still = 3.5 * RATE
  assert.equal(loud[still], 0)
  assert.ok(bands.subarray(still * BANDS, (still + 1) * BANDS).every(value => value === 0))
})
