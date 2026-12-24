import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFilm } from './document.ts'
import { Transport } from './sounds.ts'

/** An AudioContext that only takes down what is asked of it; it wakes when told to. */
function listening() {
  const [gains, playing]: [[string, number, number][], Set<object>] = [[], new Set()]
  let wake = () => {}
  const param = { setValueAtTime: (value: number, at: number) => gains.push(['at', value, at]), linearRampToValueAtTime: (value: number, at: number) => gains.push(['to', value, at]) }
  const node = { connect: (next: object) => next, disconnect() {} }
  class Context {
    state = 'suspended'
    currentTime = 0
    destination = node
    resume = () => new Promise<void>(resolve => { const last = wake; wake = () => { last(); this.state = 'running'; resolve() } })
    createGain = () => ({ ...node, gain: param })
    createBufferSource = () => {
      const source = { ...node, start: () => playing.add(source), stop: () => playing.delete(source) }
      return source
    }
  }
  Object.assign(globalThis, { AudioContext: Context })
  return { gains, playing, wake: () => wake() }
}

const film = (more: object) => ({ ...newFilm('a', 'a'), seconds: 10, segments: [{ id: 's', row: 'sound', kind: 'voice', start: 0, duration: 3, amount: 1, source: 'hand', media: 'm1', ...more }] }) as never
const sounds = new Map([['m1', { duration: 9 } as AudioBuffer]])

test('fades longer than the sound share it, and it is heard', async () => {
  const { gains, wake } = listening()
  const going = new Transport().play(film({ fadeIn: 4, fadeOut: 2 }), sounds, 0)
  wake()
  await going
  assert.deepEqual(gains.map(([how, value, at]) => [how, value, Number((at - 0.06).toFixed(3))]), [['at', 0, 0], ['to', 1, 2], ['at', 1, 2], ['to', 0, 3]])
})

test('played again while the sound wakes, only the last is heard, and it can be stopped', async () => {
  const { playing, wake } = listening()
  const transport = new Transport()
  const all = [transport.play(film({}), sounds, 0), transport.play(film({}), sounds, 1)]
  wake()
  await Promise.all(all)
  assert.equal(playing.size, 1)
  transport.stop()
  assert.equal(playing.size, 0)
})
