import type { Added, Playback } from './edits.ts'
import type { Arms, Look } from './worn.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arm3DWornHanging, arm3DWornNow } from '../player/src/arm3d/arm3dCarry.ts'
import { boundsOf, shapeOf } from './shape.ts'
import { finished, gone, lookOf, outOfSight, putAt, seenOn, STEADY, wornAs } from './worn.ts'

type P3 = [number, number, number]
const at = (points: readonly (readonly [number, number])[]) => points.map(([x, y]): P3 => [x, y, 0])
const DOWN = [[74, 1889], [37, 1943], [4, 1994], [-14, 2038], [-38, 2078], [64, 2071], [70, 2114], [77, 2152], [92, 2195], [104, 2065], [107, 2111], [119, 2154], [142, 2196], [136, 2043], [149, 2088], [166, 2124], [186, 2162], [164, 2008], [181, 2041], [203, 2066], [231, 2088]] as const
const RAISED = [[226, 922], [258, 865], [288, 812], [303, 766], [324, 725], [223, 739], [214, 697], [205, 660], [186, 618], [184, 749], [177, 703], [162, 660], [137, 620], [153, 772], [137, 729], [117, 694], [95, 657], [127, 809], [108, 778], [84, 754], [55, 734]] as const
/** A bust's left arm as it hangs (its hand out of the picture), and as it waves. */
const HANGING = { s: [302, 942, 0] as P3, e: [190, 1435, 0] as P3, w: [95, 1853, 0] as P3, hand: at(DOWN) }
const UP = { s: [302, 942, 0] as P3, e: [141, 1382, 0] as P3, w: [207, 959, 0] as P3, hand: at(RAISED) }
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

test('what a hand wears is not to be had while a gesture drawn flat is up in its place', () => {
  const flat = { ...armsAt(), drawnPointOfWorn: () => null }
  assert.equal(gone(flat, added('handwear@l', 190, 1500)), true)
  assert.equal(gone(flat, added('handwear@r', 190, 1500)), false, 'the hand that is down')
  assert.equal(gone(flat, added('torso', 190, 1500)), false)
  assert.equal(gone(armsAt(), added('handwear@l', 190, 1500)), false)
  assert.equal(gone(armsAt(null), added('handwear@l', 190, 1500)), false)
})

test('it is told why what a hand wears is not seen', () => {
  const joints = { shoulder: [0, 0, 0], elbow: [0, 1, 0], wrist: [0, 2, 0] }
  const model = { upper: 1, fore: 1, rest: joints, raised: joints, hand: [] }
  const playback: Playback = { layers: [
    { name: 'a', role: 'arm-variant', side: 'L', armVariant: { gesture: 'wave' } },
    { name: 'b', role: 'arm-variant', side: 'L', armVariant: { gesture: 'point', model } },
    { name: 'c', role: 'arm-variant', side: 'R', armVariant: { gesture: 'point' } },
  ] }
  const why = (gesture: 'rest' | 'wave' | 'point', hand: 'L' | 'R' | 'both', piece: Added) => outOfSight(playback, { gesture, hand }, piece, 1800)
  const palm = added('handwear@l', 98, 1967)
  const sleeve = added('handwear@l', 190, 1500)
  assert.equal(why('rest', 'both', palm), 'below')
  assert.equal(why('rest', 'both', sleeve), null)
  assert.equal(why('wave', 'both', sleeve), 'flat')
  assert.equal(why('point', 'L', palm), null)
  assert.equal(why('wave', 'R', sleeve), null, 'the other hand is up')
  assert.equal(why('wave', 'R', palm), 'below')
  assert.equal(why('rest', 'both', added('torso', 98, 1967)), null)
  assert.equal(why('point', 'both', added('handwear@r', 1000, 1500)), 'flat', 'its own side')
  assert.equal(why('rest', 'both', added('handwear@r', 1000, 1967)), 'away', 'no gesture would show it')
})
