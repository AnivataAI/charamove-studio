import type { Added } from './edits.ts'
import type { Arms } from './worn.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { middleSeen, placeSeen, seenOn, shiftSeen, wornAs } from './worn.ts'

/** An arm of one bone, the left one: turned about (100, 100) by `turn` and drawn `stretch` as long down it. */
function armsAt(turn: number, stretch = 1, up: 'wave' | null = 'wave'): Arms {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  return {
    raisedArmVariants: () => ({ L: up, R: null }),
    drawnPointOfWorn: (_side, x, y) => {
      const [px, py] = [x - 100, (y - 100) * stretch]
      return { x: 100 + cos * px - sin * py, y: 100 + sin * px + cos * py, bone: 1, turn, stretch }
    },
    hangingPointOfWorn: (_side, x, y) => {
      const [px, py] = [x - 100, y - 100]
      return { x: 100 + cos * px + sin * py, y: 100 + (cos * py - sin * px) / stretch, bone: 1, turn, stretch }
    },
  }
}

const added = (mount: string, x: number, y: number): Added => ({ target: 'objects:added-a@l', label: 'a', image: 'i', width: 20, height: 10, x, y, mount, place: { above: 'topwear' }, motion: null })
const near = (a: readonly number[], b: readonly number[], off = 1e-6) => a.forEach((value, at) => assert.ok(Math.abs(value - b[at]) <= off, `${a} is not ${b}`))

test('a piece is drawn where its step says but on an arm held up', () => {
  const up = armsAt(Math.PI / 2)
  assert.equal(seenOn(up, added('torso', 0, 0)), null)
  assert.equal(seenOn(up, added('handwear@r', 0, 0)), null, 'the other hand')
  assert.equal(seenOn(armsAt(Math.PI / 2, 1, null), added('handwear@l', 0, 0)), null, 'hanging')
  assert.equal(seenOn({ ...up, drawnPointOfWorn: () => null }, added('handwear@l', 0, 0)), null, 'raised in flat')
})

test('it is taken where it is seen, and put where it is dragged to', () => {
  const arms = armsAt(2.4, 0.8)
  const piece = added('handwear@l', 90, 195)
  const seen = seenOn(arms, piece)!
  near(middleSeen(piece, seen), Object.values(arms.drawnPointOfWorn('L', 100, 200)!).slice(0, 2) as number[])
  near(seen.hanging(seen.drawn([93, 197])), [93, 197])
  const [x, y] = middleSeen(piece, seen)
  const put = placeSeen(arms, piece, [x + 30, y - 12])!
  near(middleSeen({ ...piece, ...put }, seenOn(arms, { ...piece, ...put })), [x + 30, y - 12], 1)
})

test('an arrow key moves it the way it points', () => {
  assert.deepEqual(shiftSeen(armsAt(Math.PI), added('handwear@l', 90, 195), 10, -1), [-10, 1])
  assert.deepEqual(shiftSeen(armsAt(Math.PI), added('torso', 90, 195), 10, -1), [10, -1])
})

test('worn on a raised hand, or on something else again, it stays where and as it was seen', () => {
  const arms = armsAt(Math.PI * 5 / 6)
  const torso = added('torso', 40, 60)
  const { piece, shape } = wornAs(arms, torso, { ...torso, mount: 'handwear@l' })
  near(middleSeen(piece, seenOn(arms, piece)), [50, 65], 1)
  assert.equal(shape!.turn, -150)
  // Drawn turned so, and taken off again.
  const turned: Added = { ...piece, shape: { ...shape!, middle: [10, 5] } }
  const back = wornAs(arms, turned, { ...turned, mount: 'torso' })
  near([back.piece.x, back.piece.y], [40, 60], 1)
  assert.equal(back.shape!.turn, 0)
})

test('on nothing raised, or worn on the same thing, only what was asked is changed', () => {
  const torso = added('torso', 40, 60)
  const neck = { ...torso, mount: 'neck' }
  assert.deepEqual(wornAs(armsAt(2), torso, neck), { piece: neck })
  const hand = added('handwear@l', 40, 60)
  assert.deepEqual(wornAs(armsAt(2), hand, { ...hand, label: 'b' }), { piece: { ...hand, label: 'b' } })
  assert.deepEqual(wornAs(armsAt(2, 1, null), torso, { ...torso, mount: 'handwear@l' }), { piece: { ...torso, mount: 'handwear@l' } })
})
