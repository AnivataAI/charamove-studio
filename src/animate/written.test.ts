import assert from 'node:assert/strict'
import test from 'node:test'
import { asItIs, asWanted, bitrateOf, codecOf, framesIn, megabytesOf, ratesFor, sidesFor, sizedTo } from './written.ts'

const wide = { width: 1920, height: 1080, fps: 30, background: '#000000' }

test('a film is written as it is until something else is asked for', () => {
  assert.deepEqual(asItIs({ frame: wide }), { side: 1080, fps: 30, quality: 'standard', sound: true })
  assert.deepEqual(sizedTo({ width: 1001, height: 777 }, 777), { width: 1001, height: 777 })
  assert.equal(bitrateOf(wide, 'standard'), Math.round(1920 * 1080 * 30 * 0.19))
})

test('another size keeps its shape and is even', () => {
  assert.deepEqual(sizedTo(wide, 720), { width: 1280, height: 720 })
  assert.deepEqual(sizedTo({ width: 1080, height: 1920 }, 2160), { width: 2160, height: 3840 })
  const odd = sizedTo({ width: 1000, height: 777 }, 720)
  assert.ok(odd.width % 2 === 0 && odd.height === 720 && Math.abs(odd.width / odd.height - 1000 / 777) < 0.003)
})

test('only what can be encoded is offered, and its own always', () => {
  assert.deepEqual(sidesFor(wide), [720, 1080, 1440, 2160])
  assert.deepEqual(sidesFor({ width: 2560, height: 1080 }), [720, 1080, 1440])
  assert.deepEqual(sidesFor({ width: 640, height: 480 }), [480, 720, 1080, 1440, 2160])
  assert.deepEqual(ratesFor({ ...wide, fps: 25 }), [24, 25, 30, 60])
})

test('what it comes to goes by the size, the quality and the sound', () => {
  const film = { frame: wide, seconds: 10 }
  const as = asItIs(film)
  assert.ok(Math.abs(megabytesOf(film, as) - 15.02) < 0.1)
  assert.ok(megabytesOf(film, { ...as, quality: 'small' }) < megabytesOf(film, as) / 2)
  assert.ok(megabytesOf(film, { ...as, sound: false }) < megabytesOf(film, as))
})

test('what was asked for holds while the picture can be so', () => {
  assert.deepEqual(asWanted({ frame: wide }, { side: 2160, quality: 'high' }), { side: 2160, fps: 30, quality: 'high', sound: true })
  assert.equal(asWanted({ frame: { ...wide, width: 2560 } }, { side: 2160 }).side, 1080)
})

test('it is encoded at the level that holds its picture, its frames and its bits', () => {
  const level = (width: number, height: number, fps: number, quality: 'standard' | 'high') => codecOf({ width, height, fps }, bitrateOf({ width, height, fps }, quality)).slice(-2)
  assert.deepEqual([level(1920, 1080, 30, 'standard'), level(1920, 1080, 30, 'high'), level(1920, 1080, 60, 'standard')], ['28', '2a', '2a'])
  assert.deepEqual([level(2560, 1440, 30, 'standard'), level(3840, 2160, 30, 'standard'), level(2160, 3840, 60, 'high')], ['32', '33', '34'])
})

test('a part of it is of the frames it has in all of it', () => {
  const film = { seconds: 10 }
  assert.deepEqual(framesIn(film, { from: 0, to: 10 }, 30), [0, 300])
  assert.deepEqual(framesIn(film, { from: 2.34, to: 5 }, 30), [70, 150])
  // Two that follow each other leave none out, and have none twice.
  assert.equal(framesIn(film, { from: 1.017, to: 3.333 }, 24)[1], framesIn(film, { from: 3.333, to: 9 }, 24)[0])
  // One at least, also at the very end.
  assert.deepEqual(framesIn(film, { from: 10, to: 10 }, 30), [299, 300])
  assert.deepEqual(framesIn({ seconds: 0.001 }, { from: 0, to: 0.001 }, 30), [0, 1])
})
