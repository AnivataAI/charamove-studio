import type { Chain } from './chains.ts'
import type { PieceRow, Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boneCount, branched, firstChain, lengthened, MOST_CHAINS, MOST_JOINTS, moved, shortened, whyNone, within } from './chains.ts'

const TWO: Chain[] = [[[0, 0], [0, 10], [0, 20]], [[0, 0], [20, 0]]]
/** A cross: down and to the right as TWO, and to the left. */
const CROSS = Array.from({ length: 21 }, (_, at): [number, number][] => [[0, at], [at, 0], [-at, 0]]).flat()

test('chains held at one place move there together, any other joint alone', () => {
  assert.deepEqual(moved(TWO, { chain: 0, joint: 0 }, [3, 3]), [[[3, 3], [0, 10], [0, 20]], [[3, 3], [20, 0]]])
  assert.deepEqual(moved(TWO, { chain: 0, joint: 1 }, [3, 3]), [[[0, 0], [3, 3], [0, 20]], [[0, 0], [20, 0]]])
})

test('a joint is added in the middle of the next bone, or past the tip, and that one is held', () => {
  assert.deepEqual(lengthened(TWO, { chain: 0, joint: 0 }), { chains: [[[0, 0], [0, 5], [0, 10], [0, 20]], TWO[1]], knot: { chain: 0, joint: 1 } })
  assert.deepEqual(lengthened(TWO, { chain: 1, joint: 1 }), { chains: [TWO[0], [[0, 0], [20, 0], [40, 0]]], knot: { chain: 1, joint: 2 } })
  assert.equal(lengthened([Array.from({ length: MOST_JOINTS }, (_, at): [number, number] => [0, at])], { chain: 0, joint: 0 }), null)
})

test('a joint taken out leaves its chain, or takes the chain when no bone is left', () => {
  assert.deepEqual(shortened(TWO, { chain: 0, joint: 1 }), [[[0, 0], [0, 20]], TWO[1]])
  assert.deepEqual(shortened(TWO, { chain: 1, joint: 1 }), [TWO[0]])
})

test('a new chain goes where the piece has no bone yet', () => {
  const grown = branched(TWO, { chain: 0, joint: 0 }, CROSS)
  assert.deepEqual(grown?.chains[2], [[0, 0], [-10, 0], [-20, 0]])
  assert.equal(boneCount(grown!.chains), 5)
  assert.equal(branched(Array.from({ length: MOST_CHAINS }, () => TWO[1]), { chain: 0, joint: 0 }, CROSS), null)
})

test('a piece still so far gets its first chain from the top of what is drawn', () => {
  const row = { target: 'objects', role: 'objects', layers: ['objects'], holdsSkin: false, mixedParts: false, hangsFrom: [0, -50] } as PieceRow
  assert.deepEqual(firstChain(row, CROSS.map(([x, y]) => [x, y + 5])), [[[0, 5], [0, 11.5], [0, 18.5], [0, 25]]])
})

test('a joint counted over the whole piece is found in the layer it is of', () => {
  const parts = [{ layer: 'a', chains: TWO, changed: false }, { layer: 'b', chains: [TWO[1]], changed: false }]
  assert.deepEqual(within(parts, { chain: 2, joint: 1 }), { part: parts[1], knot: { chain: 0, joint: 1 }, start: 2 })
  assert.equal(within(parts, { chain: 3, joint: 0 }), null)
})

test('a moving part drawn with other things is told from one that trails whole and from none', () => {
  const row = { target: 'headwear', role: 'headwear', layers: ['headwear'], holdsSkin: false, mixedParts: false, hangsFrom: [0, 0] } as PieceRow
  const having = (part: object) => ({ layers: [], partProfile: { parts: [part] } }) as Playback
  assert.equal(whyNone(having({ layer: 'headwear', separate: false, motion: 'dangle' }), row, true), 'shared')
  assert.equal(whyNone(having({ layer: 'headwear', separate: true, motion: 'sway' }), row, true), 'whole')
  assert.equal(whyNone(having({ layer: 'headwear', separate: true, motion: 'rigid' }), row, true), null)
  assert.equal(whyNone(having({ layer: 'other', separate: false, motion: 'dangle' }), row, true), null)
  assert.equal(whyNone(having({ layer: 'headwear', separate: true, motion: 'sway' }), row, false), 'cannot')
})
