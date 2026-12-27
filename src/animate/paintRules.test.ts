import assert from 'node:assert/strict'
import { test } from 'node:test'
import { becomes, frameFor, originIn, putBack, sameShape } from './paintRules.ts'

test('a picture of another size is taken only when its proportions are the same', () => {
  for (const [size, needs] of [[[703, 712], [703, 712]], [[1406, 1424], [703, 712]], [[352, 356], [703, 712]], [[50, 67], [100, 133]], [[20, 10], [2000, 1000]], [[62, 11], [41, 7]], [[61, 10], [41, 7]], [[21, 4], [41, 7]], [[15, 5], [10, 3]]]) assert.equal(sameShape(size, needs), true, `${size} for ${needs}`)
  for (const [size, needs] of [[[3, 3], [100, 130]], [[1, 1], [40, 60]], [[1406, 712], [703, 712]], [[2000, 1985], [2000, 2000]], [[62, 14], [41, 7]], [[0, 0], [9, 9]]]) assert.equal(sameShape(size, needs), false, `${size} for ${needs}`)
})

test('a piece drawn anew stays where its canvas was, whatever was cut off it', () => {
  // Drawn on 200 by 100, and only 40 by 20 of it near the left top was kept.
  const before = { width: 200, height: 100, left: 10, top: 5 }
  assert.deepEqual(frameFor([40, 20], before, undefined), before)
  assert.deepEqual(frameFor([40, 20], before, [200, 100]), before, 'the size get_figure tells is the canvas it had')
  assert.deepEqual(frameFor([40, 20], before, [300, 140]), { width: 300, height: 140, left: 60, top: 25 }, 'a larger one lies about the same middle')
  // One from a file is all there is of its canvas.
  assert.deepEqual(frameFor([40, 20], null, undefined), { width: 40, height: 20, left: 0, top: 0 })
  assert.deepEqual(frameFor([40, 20], undefined, [60, 60]), { width: 60, height: 60, left: 10, top: 20 })
})

test('code that is had again draws on what there was before code, not on what it drew', () => {
  const frame = { width: 200, height: 100, left: 10, top: 5 }
  assert.deepEqual(originIn('file', frame, undefined), { image: 'file', left: 10, top: 5 })
  assert.deepEqual(originIn('new', frame, { code: '', frame }), { image: 'new', left: 10, top: 5 }, 'drawn from nothing, it is its own')
  const painted = { code: '', frame, from: { image: 'file', left: 30, top: 40 } }
  assert.deepEqual(originIn('dyed', frame, painted), painted.from)
  assert.deepEqual(originIn('dyed', { width: 300, height: 140, left: 60, top: 25 }, painted), { image: 'file', left: 80, top: 60 })
})

test('what was drawn over by hand is not lost to code', () => {
  const was = { of: 'a', image: 'hand' }
  assert.equal(becomes(undefined, false, false, true), 'as it was')
  assert.equal(becomes(undefined, false, false, false), 'drawn')
  assert.equal(becomes(was, true, false, true), 'as it was')
  assert.equal(becomes(was, true, false, false), 'drawn')
  // Something was split off or taken off since: the picture waits for that to be undone.
  assert.equal(becomes(was, false, false, true), 'as it was')
  assert.equal(becomes(was, false, false, false), 'lost')
  assert.equal(becomes(was, false, true, false), 'drawn', 'code can draw it again')
})

test('nor is it lost to a file that is put back', () => {
  const [was, put] = [{ of: 'a', image: 'hand' }, { of: 'b', image: 'file' }]
  assert.deepEqual(putBack(undefined, false, false, put), put)
  assert.deepEqual(putBack(was, true, false, put), put)
  assert.equal(putBack(was, true, false, { of: 'b', image: null }), undefined, 'as the package has it, there is nothing to keep')
  assert.equal(putBack(was, false, false, put), 'lost')
  assert.deepEqual(putBack(was, false, true, put), put, 'code can draw it again')
  assert.equal(putBack(was, false, false, { of: 'b', image: null }), was, 'nothing was drawn in it')
  assert.deepEqual(putBack(was, false, false, { of: 'b', image: 'hand' }), { of: 'b', image: 'hand' }, 'it is that picture')
})
