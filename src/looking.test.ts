import assert from 'node:assert/strict'
import test from 'node:test'
import { FIGURE_LIGHT_PRESETS } from '@myriad-you/figure-player'
import { AT_REST, canGesture, controlsOf, driverOf, FINE_NAMES, fineIn, fineWith, gesturesOf, goesOn, handFor, heldWith, isAtRest, isPosed, isShifted, isTurned, lightOf, LIGHTS, lookingTo, posesOf, tourOf, withinReach } from './looking.ts'

const arm = (side: string, gesture: string) => ({ name: `${gesture}-${side}`, role: 'arm-variant', side, armVariant: { gesture } })
const drawn = gesturesOf({ layers: [{ name: 'hand', role: 'handwear', side: 'L' }, arm('L', 'wave'), arm('R', 'wave'), arm('R', 'chin'), arm('R', 'unheard-of')] })
const none = gesturesOf({ layers: [{ name: 'hand', role: 'handwear', side: 'L' }] })

test('a figure can make the gestures each hand was drawn with', () => {
  assert.deepEqual(drawn, { L: ['wave'], R: ['wave', 'chin'] })
  assert.deepEqual(none, { L: [], R: [] })
  assert.equal(canGesture(drawn, 'chin', 'L'), false)
  assert.equal(canGesture(drawn, 'chin', 'R'), true)
  assert.equal(canGesture(drawn, 'chin', 'both'), false)
  assert.equal(canGesture(drawn, 'wave', 'both'), true)
  assert.equal(handFor(drawn, 'wave', 'L'), 'L')
  assert.equal(handFor(drawn, 'chin', 'L'), 'R')
  assert.equal(handFor(drawn, 'point', 'both'), null)
  assert.equal(canGesture(none, 'rest', 'L'), true)
})

test('a gesture raises the chosen hand, or both', () => {
  const up = (held: Partial<typeof AT_REST>) => Object.entries(driverOf({ ...AT_REST, ...held })).filter(([name]) => name.startsWith('hand'))
  assert.deepEqual(up({}), [])
  assert.deepEqual(up({ gesture: 'wave', hand: 'L' }), [['handWaveL', 1]])
  assert.deepEqual(up({ gesture: 'chin' }), [['handChinL', 1], ['handChinR', 1]])
})

test('how the head is held is called by its turns, tilts and lifts apart, one side the mirror of the other', () => {
  const called = (head: Partial<typeof AT_REST>) => posesOf({ ...AT_REST, ...head })
  assert.deepEqual(called({}), [])
  assert.deepEqual(called({ headYaw: -1 }), ['turn-left'])
  assert.deepEqual(called({ headPitch: 1 }), ['pitch-up'])
  assert.deepEqual(called({ headRoll: 0.5 }), ['tilt-right'])
  assert.deepEqual(called({ headYaw: 1, headPitch: -1, headRoll: -1 }), ['down-right', 'tilt-left'])
  // Barely turned: not straight, and not called anything.
  assert.deepEqual(called({ headYaw: 0.1 }), [])
  assert.equal(isTurned({ ...AT_REST, headYaw: 0.1 }), true)
  assert.equal(isPosed({ ...AT_REST, headRoll: 0.1 }), true)
})

test('the head goes as it is held', () => {
  const { headYaw, headPitch, headRoll } = driverOf({ ...AT_REST, headYaw: 0.4, headPitch: -1, headRoll: 0.2 })
  assert.deepEqual([headYaw, headPitch, headRoll], [0.4, -1, 0.2])
})

test('turned and lifted at once the head goes no farther than either alone', () => {
  for (const held of tourOf(none)) assert.equal(withinReach(held), held)
  assert.deepEqual(withinReach({ headYaw: -1, headPitch: 1 }), { headYaw: -0.7, headPitch: 0.7 })
  // The one moved stays, and the other gives way to it.
  assert.deepEqual(withinReach({ ...AT_REST, headYaw: 1, headPitch: -0.7 }, 'headYaw'), { ...AT_REST, headYaw: 1 })
  assert.deepEqual(withinReach({ headYaw: -0.7, headPitch: 0.8 }, 'headPitch'), { headYaw: -0.6, headPitch: 0.8 })
})

test('going through all turns the head each way it is named, one at a time', () => {
  const turned = tourOf(none).filter(held => isTurned(held)).map(held => posesOf(held))
  assert.equal(new Set(turned.map(String)).size, 10)
  assert.ok(turned.every(poses => poses.length === 1))
  assert.deepEqual(turned.filter(([pose]) => pose.startsWith('tilt')), [['tilt-left'], ['tilt-right']])
})

test('a gesture kept from another figure is not held by one without it', () => {
  const held = { ...AT_REST, gesture: 'chin' as const, hand: 'R' as const, wind: true }
  assert.equal(heldWith(held, drawn), held)
  assert.deepEqual(heldWith(held, none), { ...AT_REST, hand: 'R', wind: true })
  assert.equal(isPosed(held), true)
  assert.equal(isPosed(heldWith(held, none)), false)
})

test('going through all takes in only the gestures there are', () => {
  assert.deepEqual(tourOf(drawn).filter(held => held.gesture !== 'rest').map(held => [held.gesture, held.hand]), [['wave', 'both'], ['chin', 'R']])
  assert.equal(tourOf(drawn).length, tourOf(none).length + 2)
})

test('she is unlit until asked, and lit she is not at rest', () => {
  assert.equal(lightOf(AT_REST), null)
  assert.equal(isAtRest(AT_REST), true)
  assert.equal(isAtRest({ ...AT_REST, light: 'site' }), false)
  assert.equal(isPosed({ ...AT_REST, light: 'site' }), false)
  for (const light of LIGHTS.slice(1)) assert.ok(lightOf({ ...AT_REST, light })?.rim, light)
  assert.equal(lightOf({ ...AT_REST, light: 'sunset' }), FIGURE_LIGHT_PRESETS.sunset)
})

test('one thing of her set by itself takes the place of what the rest has it, and is given back', () => {
  const smiling = { ...AT_REST, face: 'smile' as const }
  for (const name of FINE_NAMES) {
    const held = fineWith(smiling, name, 0.7)
    assert.equal(fineIn(name, driverOf(held)), 0.7, name)
    assert.ok(!isAtRest(held))
    assert.deepEqual(fineWith(held, name, null), smiling)
  }
  assert.equal(driverOf(fineWith(AT_REST, 'lookY', 1)).gazeY, -1)
  assert.equal(driverOf(fineWith(AT_REST, 'lidLeft', 0.5)).autoBlink, false)
  assert.ok(isPosed(fineWith(AT_REST, 'armLeft', 1)) && !isPosed(fineWith(AT_REST, 'iris', 1.2)))
  assert.ok(isShifted(fineWith(AT_REST, 'lean', 1)) && !isShifted({ ...AT_REST, gesture: 'wave' }) && isPosed({ ...AT_REST, gesture: 'wave' }))
})

test('she talks, or keeps still, as told', () => {
  const talking = { ...AT_REST, talks: true as const }
  assert.ok(goesOn(talking) && !goesOn(AT_REST))
  const jaws = Array.from({ length: 60 }, (_, index) => driverOf(talking, undefined, index * 0.05).jaw!)
  assert.ok(Math.max(...jaws) > 0.5 && Math.min(...jaws) === 0)
  assert.deepEqual(driverOf({ ...AT_REST, idle: false, blinks: false }), { ...driverOf(AT_REST), idleSway: false, breathing: false, autoBlink: false })
})

test('she looks where the pointer is, no farther than she can', () => {
  const { headYaw, headPitch, gazeX, gazeY } = lookingTo(driverOf(AT_REST), { x: -5, y: -5 })
  assert.ok(headYaw! < 0 && headPitch! > 0 && gazeX === -1 && gazeY! < 0)
  assert.ok(Math.hypot(headYaw!, headPitch!) <= 1 + 1e-9)
})

test('arms that hang are not set by themselves', () => {
  const none = controlsOf({ layers: [] } as never)
  assert.ok(!['armLeft', 'armRight', 'armsAside', 'armsOut'].some(name => none.includes(name as never)) && none.includes('torso') && none.includes('iris'))
})
