import assert from 'node:assert/strict'
import test from 'node:test'
import type { Playback } from './edits.ts'
import { addedStrand, hairOf, movedStrand, strandsOf, withHair } from './hair.ts'

const STRANDS = [{ x: 10, rootY: 0, tipY: 40 }, { x: 30, rootY: 2, tipY: 50 }]
const layer = { name: 'front-hair-1', role: 'front-hair', x: 0, y: 0, w: 100, h: 60, strands: STRANDS }
const playback = { layers: [layer, { name: 'back-hair', role: 'back-hair', strands: [] }, { name: 'face', role: 'face' }] } as unknown as Playback
const [{ chains }] = hairOf(playback, 'front-hair')

test('the strands an import bound are there to change, by layer; hair with none has nothing', () => {
  assert.deepEqual(hairOf(playback, 'front-hair'), [{ layer: 'front-hair-1', chains: [[[10, 0], [10, 40]], [[30, 2], [30, 50]]], changed: false }])
  assert.deepEqual(hairOf(playback, 'back-hair'), [])
  assert.deepEqual(strandsOf(chains), STRANDS)
})

test('an end moved takes the strand across, never past a neighbour nor over its other end', () => {
  assert.deepEqual(movedStrand(chains, { chain: 0, joint: 1 }, [15, 44])[0], [[15, 0], [15, 44]])
  assert.deepEqual(movedStrand(chains, { chain: 0, joint: 0 }, [90, 90])[0], [[28, 38], [28, 40]])
  assert.deepEqual(movedStrand(chains, { chain: 1, joint: 1 }, [1, 1])[1], [[12, 2], [12, 4]])
})

test('a strand is added where there is more room, and strands still run left to right', () => {
  const right = addedStrand(chains, { chain: 1, joint: 0 }, playback.layers[0])!
  assert.deepEqual(strandsOf(right.chains).map(strand => strand.x), [10, 30, 65])
  assert.deepEqual(right.knot, { chain: 2, joint: 1 })
  assert.deepEqual(strandsOf(addedStrand(chains, { chain: 0, joint: 0 }, playback.layers[0])!.chains).map(strand => strand.x), [10, 20, 30])
  assert.equal(addedStrand([[[1, 0], [1, 9]]], { chain: 0, joint: 0 }, { name: 'a', x: 0, w: 3 }), null)
})

test('the stage gets the hair as the draft has it, and the package is left as it is', () => {
  const put = { 'front-hair-1': [{ x: 5, rootY: 1, tipY: 9 }] }
  assert.deepEqual(hairOf(withHair(playback, put), 'front-hair')[0].chains, [[[5, 1], [5, 9]]])
  assert.equal(hairOf(playback, 'front-hair', put)[0].changed, true)
  assert.equal((playback.layers[0] as unknown as typeof layer).strands, STRANDS)
})
