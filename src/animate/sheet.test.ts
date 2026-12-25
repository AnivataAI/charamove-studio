import type { Sheet } from './sheet.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done } from './commands.ts'
import { newFilm, readFilm, wrongAction } from './document.ts'
import { likeThat, READY_ACTIONS, seenAs, WHOLE } from './readyActions.ts'
import { apart, around, boundsOf, boxAt, describe, EDGE, fitting, forGodot, LARGEST, layout, placeIn, rateFor } from './sheet.ts'

const frame = { width: 512, height: 684 }
const all = { x: 0, y: 0, ...frame }
const main = { ...newFilm('f', 'f'), stand: WHOLE, seconds: 3.4, frame: { ...newFilm('f', 'f').frame, ...frame, fps: 10 }, action: { clip: 'idle', loop: true } }

test('what is drawn is found to the pixel, faint as it may be', () => {
  const size = { width: 7, height: 5 }
  const data = new Uint8ClampedArray(7 * 5 * 4)
  assert.equal(boundsOf(data, size), null)
  data[(1 * 7 + 5) * 4 + 3] = 1
  assert.deepEqual(boundsOf(data, size), { x: 5, y: 1, width: 1, height: 1 })
  data[(3 * 7 + 2) * 4 + 3] = 255
  assert.deepEqual(boundsOf(data, size), { x: 2, y: 1, width: 4, height: 3 })
  assert.deepEqual(around({ x: 2, y: 1, width: 4, height: 3 }, { x: 0, y: 2, width: 1, height: 9 }), { x: 0, y: 1, width: 6, height: 10 })
  assert.deepEqual(around(null, all), all)
})

test('any number of frames goes on one sheet, each in a cell of its own, none over another or over the edge', () => {
  for (const count of [1, 2, 7, 34, 68, 102, 600]) {
    const size = fitting(frame, [{ count, box: all }])
    const box = boxAt(all, frame, size)
    const laid = layout(count, box)!
    assert.ok(laid.size.width <= LARGEST && laid.size.height <= LARGEST && laid.columns * laid.rows >= count)
    assert.equal(size.width % 2 + size.height % 2, 0)
    assert.equal(size.width === frame.width, count <= 35)
    const taken = new Set(Array.from({ length: count }, (_, index) => {
      const { x, y, width, height } = placeIn({ ...laid, box }, index)
      assert.ok(x >= EDGE && y >= EDGE && x + width + EDGE <= laid.size.width && y + height + EDGE <= laid.size.height)
      return `${x} ${y}`
    }))
    assert.equal(taken.size, count)
  }
  assert.equal(layout(36, frame), null)
})

test('all that go together are as large as the one that needs most room lets them', () => {
  const alone = fitting(frame, [{ count: 60, box: all }])
  assert.deepEqual(fitting(frame, [{ count: 4, box: all }, { count: 60, box: all }]), alone)
  // Where she fills less of the frame, more of them go.
  assert.ok(fitting(frame, [{ count: 60, box: { ...all, width: 300, height: 400 } }]).width > alone.width)
  assert.deepEqual(boxAt({ x: 100, y: 50, width: 200, height: 300 }, frame, { width: 256, height: 342 }), { x: 49, y: 24, width: 102, height: 152 })
})

test('a sheet is begun at as many frames a second as go on it whole', () => {
  const rates = [10, 20, 30, 60]
  assert.deepEqual([[512, 684, 3.4, 30], [256, 342, 3.4, 30], [768, 1024, 0.4, 30], [768, 1024, 3.4, 60], [512, 684, 0.8, 24], [512, 684, 3.4, 24]].map(([width, height, seconds, fps]) => rateFor({ width, height }, seconds, rates, fps)), [10, 30, 30, 10, 24, 10])
})

const sheet: Sheet = { clip: 'talk', loop: true, fps: 30, frame: { width: 100, height: 80 }, box: { x: 10, y: 20, width: 40, height: 30 }, cells: [0, 1, 1, 2], ...layout(3, { width: 40, height: 30 })! }

test('the file beside a sheet says where each frame is, with one held told of again', () => {
  const told = describe(sheet) as { frames: Record<string, Record<string, unknown>>, animations: object, meta: Record<string, unknown> }
  assert.deepEqual(Object.keys(told.frames), ['0', '1', '2', '3'])
  assert.deepEqual(told.frames[1].frame, told.frames[2].frame)
  assert.deepEqual(told.frames[0], { frame: { x: 2, y: 2, w: 40, h: 30 }, rotated: false, trimmed: true, spriteSourceSize: { x: 10, y: 20, w: 40, h: 30 }, sourceSize: { w: 100, h: 80 }, duration: 33 })
  assert.equal(Object.values(told.frames).reduce((sum, { duration }) => sum + (duration as number), 0), 133)
  assert.deepEqual([told.animations, told.meta.frameTags, told.meta.loop], [{ talk: ['0', '1', '2', '3'] }, [{ name: 'talk', from: 0, to: 3, direction: 'forward' }], true])
})

test('Godot is given each picture once, and the frame she was drawn in whole', () => {
  const told = forGodot([sheet, { ...sheet, clip: 'smile', loop: false, fps: 20, cells: [0] }])
  assert.equal(told.match(/\[sub_resource/g)!.length, 4)
  assert.equal(told.match(/SubResource\("of_0_1"\)/g)!.length, 2)
  assert.match(told, /path="smile.png" id="1"/)
  assert.match(told, /region = Rect2\(2, 2, 40, 30\)\nmargin = Rect2\(10, 20, 60, 50\)/)
  assert.match(told, /"loop": false,\n"name": &"smile",\n"speed": 20\.0/)
})

test('two actions of one name are told apart', () => {
  assert.deepEqual(apart(['talk', 'smile', 'talk', 'talk-2', 'talk']), ['talk', 'smile', 'talk-2', 'talk-2-2', 'talk-3'])
})

test('which go together is kept with the action, and what is no such name is not', () => {
  const on = done(main, [{ do: 'film', set: { action: { ...main.action, sheet: true, with: ['smile', 'a1'] } } }], 'hand')
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(on)))!.film.action, { clip: 'idle', loop: true, sheet: true, with: ['smile', 'a1'] })
  assert.deepEqual(readFilm({ ...JSON.parse(JSON.stringify(on)), action: { clip: 'idle', loop: true, sheet: 1, with: ['../x'] } })!.film.action, { clip: 'idle', loop: true })
  for (const wrong of [['a', 'a'], ['../x'], 'smile']) assert.throws(() => done(main, [{ do: 'film', set: { action: { ...main.action, with: wrong as never } } }], 'hand'), /action.with/)
})

test('every ready action goes with one, of its size and as she stands there', () => {
  for (const film of [main, { ...main, stand: { x: 0.4, y: 1.5, size: 1.6 }, seconds: 1, frame: { ...main.frame, fps: 24 }, action: { clip: 'own', loop: false } }]) {
    for (const ready of READY_ACTIONS) {
      const like = likeThat(film, ready)
      assert.equal(wrongAction(like), null, ready.clip)
      assert.deepEqual([like.stand, like.frame.width, like.frame.height, like.seconds, like.action, like.segments.length], [film.stand, 512, 684, ready.seconds, { clip: ready.clip, loop: ready.loop }, ready.segments.length])
    }
  }
})

test('the user’s own go with one as often a second as it does, a loop only so that it comes out whole', () => {
  const own = { ...newFilm('b', 'b'), seconds: 3.4, frame: { width: 768, height: 1024, fps: 30, background: '#000' }, action: { clip: 'own', loop: true } }
  assert.deepEqual([seenAs(main, own).frame, seenAs(main, own).stand, seenAs(main, own).id], [main.frame, main.stand, 'b'])
  assert.equal(seenAs({ ...main, seconds: 1, frame: { ...main.frame, fps: 24 }, action: { clip: 'a', loop: false } }, own).frame.fps, 30)
})
