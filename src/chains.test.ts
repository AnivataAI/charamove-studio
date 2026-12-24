import type { Chain } from './chains.ts'
import type { PieceRow, Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { automaticChains, boneCount, branched, firstChain, lengthened, MOST_CHAINS, MOST_JOINTS, moved, shortened } from './chains.ts'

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

test('what hangs is one bone from where it hangs, a still piece has none until one is put', () => {
  const row = { target: 'earwear', role: 'earwear', layers: ['earwear'], holdsSkin: false, mixedParts: false, hangsFrom: [0, 0] } as PieceRow
  const playback = { layers: [{ name: 'earwear', role: 'earwear' }], anchors: { face: { y0: 0, y1: 100 } } } as Playback
  const motion = { motion: 'dangle', anchor: [0, 0], bone: 'head', material: 'metal', stiffness: 0.5, weight: 0.5 } as const
  assert.deepEqual(automaticChains(playback, { ...row, motion: { ...motion, anchor: [0, 0] } }, CROSS), [[[0, 0], [0, 20]]])
  assert.deepEqual(automaticChains(playback, row, CROSS), [])
  assert.deepEqual(firstChain({ ...row, hangsFrom: [0, -50] }, CROSS.map(([x, y]) => [x, y + 5])), [[[0, 5], [0, 11.5], [0, 18.5], [0, 25]]])
})
