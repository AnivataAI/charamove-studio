import type { Added } from './edits.ts'
import type { Arms, Look } from './worn.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arm3DWornHanging, arm3DWornNow } from '../player/src/arm3d/arm3dCarry.ts'
import { boundsOf, shapeOf } from './shape.ts'
import { finished, lookOf, putAt, seenOn, STEADY, wornAs } from './worn.ts'

type P3 = [number, number, number]
const at = (points: readonly (readonly [number, number])[]) => points.map(([x, y]): P3 => [x, y, 0])
const HAND = [[114, 1815], [147, 1759], [177, 1706], [191, 1660], [212, 1619], [112, 1633], [102, 1591], [93, 1554], [74, 1511], [72, 1642], [65, 1597], [51, 1554], [25, 1514], [42, 1666], [25, 1623], [6, 1588], [-17, 1551], [16, 1703], [-3, 1672], [-27, 1648], [-57, 1628]] as const
/** A bust's left arm as it hangs, and with the hand up: the upper arm all but as it was, the forearm turned about. */
const HANGING = { s: [302, 942, 0] as P3, e: [190, 1435, 0] as P3, w: [95, 1853, 0] as P3, hand: at(HAND) }
const UP = { s: [302, 942, 0] as P3, e: [240, 1400, 0] as P3, w: [205, 975, 0] as P3, hand: at(HAND.map(([x, y]) => [x + 110, y - 878] as const)) }
const PALM = 2

function armsAt(up: 'wave' | null = 'wave'): Arms {
  const wearing = { hanging: HANGING, pose: UP, lean: (x: number, y: number) => [x, y] as const }
  return {
    raisedArmVariants: () => ({ L: up, R: null }),
    drawnPointOfWorn: (side, x, y, bone) => (side === 'L' ? arm3DWornNow(x, y, wearing, bone) : null),
    hangingPointOfWorn: (side, x, y, bone) => (side === 'L' ? arm3DWornHanging(x, y, wearing, bone) : null),
  }
}

const added = (mount: string, x: number, y: number): Added => ({ target: 'objects:added-a@l', label: 'a', image: 'i', width: 60, height: 40, x: x - 30, y: y - 20, mount, place: { above: 'topwear' }, motion: null })
/** What was put, its picture drawn. */
function whole(piece: Added, arms: Arms): Added {
  if (!piece.asks) return piece
  const { shape } = piece.asks
  const { width, height } = boundsOf(shape)
  return finished(arms, piece, { shape, image: { hash: 'drawn', width, height }, middle: [width / 2, height / 2] })
}
function looks(arms: Arms, piece: Added, as: Pick<Look, 'at' | 'turn'>, far: number, off = 1.5) {
  const look = lookOf(arms, piece)
  assert.ok(Math.hypot(look.at[0] - as.at[0], look.at[1] - as.at[1]) <= far, `at ${look.at}, not ${as.at}`)
  assert.ok(Math.abs(((look.turn - as.turn) % 360 + 540) % 360 - 180) <= off, `turned ${look.turn}, not ${as.turn}`)
}
const PALM_AT: [number, number] = [190, 850]

test('a piece is drawn where its step says but on an arm held up', () => {
  assert.equal(seenOn(armsAt(), added('torso', 0, 0)), null)
  assert.equal(seenOn(armsAt(), added('handwear@r', 0, 0)), null, 'the other hand')
  assert.equal(seenOn(armsAt(null), added('handwear@l', 0, 0)), null, 'hanging')
  assert.equal(seenOn({ ...armsAt(), drawnPointOfWorn: () => null }, added('handwear@l', 0, 0)), null, 'raised in flat')
  const seen = seenOn(armsAt(), added('handwear@l', 110, 1750))!
  const [x, y] = seen.hanging(seen.drawn([93, 1760]))
  assert.ok(Math.hypot(x - 93, y - 1760) < 1e-6)
})

test('put on the hand from the middle of the body and dragged to the palm, it goes with the palm, as it was turned', () => {
  const arms = armsAt()
  const torso = added('torso', 420, 1150)
  let piece = whole(wornAs(arms, torso, { ...torso, mount: 'handwear@l' }), arms)
  const look = { ...lookOf(arms, piece), at: PALM_AT }
  piece = whole(putAt(arms, piece, look, undefined, STEADY), arms)
  assert.equal(seenOn(arms, piece)!.bone, PALM)
  looks(arms, piece, { at: PALM_AT, turn: look.turn }, 1.5, STEADY)
})

test('worn on a raised hand it stays where and as it was seen, wherever a raised arm can have it, and so taken off again', () => {
  const arms = armsAt()
  let there = 0
  for (let x = 60; x < 1080; x += 60) {
    for (let y = 120; y < 1500; y += 60) {
      const torso = added('torso', x, y)
      // Outside a bend no place is drawn there: then it is where it comes nearest.
      const near = arms.hangingPointOfWorn('L', x, y)!
      const drawn = arms.drawnPointOfWorn('L', near.x, near.y)!
      const off = Math.hypot(drawn.x - x, drawn.y - y)
      if (off < 1) there += 1
      const worn = whole(wornAs(arms, torso, { ...torso, mount: 'handwear@l' }), arms)
      looks(arms, worn, { at: [x, y], turn: 0 }, off + 8)
      const seen = lookOf(arms, worn)
      looks(arms, whole(wornAs(arms, worn, { ...worn, mount: 'torso' }), arms), seen, 1.5)
    }
  }
  assert.ok(there > 300, `${there}`)
})

test('until its picture is drawn, a piece says how it is to be, and a move or a control goes on from that', () => {
  const arms = armsAt()
  const torso = added('torso', 230, 1150)
  const put = wornAs(arms, torso, { ...torso, mount: 'handwear@l' })
  assert.ok(put.asks)
  const look = lookOf(arms, put)
  looks(arms, put, { at: [230, 1150], turn: 0 }, 1.5)
  const next = putAt(arms, put, { ...look, at: [240, 1140] }, undefined, STEADY)
  assert.equal(next.asks!.shape.turn, put.asks.shape.turn)
  looks(arms, whole(next, arms), { at: [240, 1140], turn: 0 }, 1.5)
  // Taken off again before it was drawn, nothing is left to draw.
  const back = wornAs(arms, put, { ...put, mount: 'torso' })
  assert.equal(back.asks, undefined)
  looks(arms, back, { at: [230, 1150], turn: 0 }, 1.5)
  // A size asked for by its control and not drawn yet: with the turn, once there is one to make; else the control's.
  const larger = { ...shapeOf(torso), scale: 200 }
  assert.deepEqual(wornAs(arms, torso, { ...torso, mount: 'handwear@l' }, larger).asks!.shape.scale, 200)
  assert.equal(putAt(null, torso, { ...lookOf(null, torso, larger), at: [50, 65] }, larger).asks, undefined)
})

test('on nothing raised, or worn on the same thing, only what was asked is changed', () => {
  const torso = added('torso', 40, 60)
  const neck = { ...torso, mount: 'neck' }
  assert.equal(wornAs(armsAt(), torso, neck), neck)
  const hand = added('handwear@l', 40, 60)
  const named = { ...hand, label: 'b' }
  assert.equal(wornAs(armsAt(), hand, named), named)
  assert.equal(wornAs(armsAt(null), torso, hand), hand)
  assert.deepEqual(putAt(null, torso, { ...lookOf(null, torso), at: [50, 65] }), added('torso', 50, 65))
})
