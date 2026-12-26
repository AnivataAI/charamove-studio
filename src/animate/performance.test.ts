import type { Seen } from './face.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCORES } from './face.ts'
import { recordingOf } from './performance.ts'
import { recordedAt, wrongRecording } from './recording.ts'

const radians = Math.PI / 180
/** A face turned so far to the picture's right, up, and over to its right, degrees, as the reader tells of one. */
function turned(yaw = 0, pitch = 0, roll = 0): number[] {
  const [y, p, r] = [yaw * radians, -pitch * radians, -roll * radians]
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(y), Math.sin(y), Math.cos(p), Math.sin(p), Math.cos(r), Math.sin(r)]
  // Rz(r) Ry(y) Rx(p), a column after another.
  return [cr * cy, sr * cy, -sy, 0, cr * sy * sp - sr * cp, sr * sy * sp + cr * cp, cy * sp, 0, cr * sy * cp + sr * sp, sr * sy * cp - cr * sp, cy * cp, 0, 0, 0, 0, 1]
}
type Did = { yaw?: number, pitch?: number, roll?: number } & Partial<Record<typeof SCORES[number], number>>
/** `seconds` of a face that does what `does` says at each time; null: it is not seen. */
const seen = (seconds: number, does: (time: number) => Did | null): Seen[] => Array.from({ length: Math.round(seconds * 30) }, (_, index) => {
  const did = does(index / 30)
  if (!did) return { at: index / 30, face: null }
  const { yaw, pitch, roll, ...scores } = did
  return { at: index / 30, face: { matrix: turned(yaw, pitch, roll), scores: { ...Object.fromEntries(SCORES.map(name => [name, 0])), eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05, ...scores } as never } }
})
const between = (time: number, from: number, to: number) => time >= from && time < to
const near = (a: number, b: number, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('she goes the way the face goes in the picture, by how it mostly is', () => {
  // Held a little from below and aside, as a camera is.
  const face = recordingOf(seen(10, time => ({ yaw: 4 + (between(time, 2, 4) ? 23 : 0), pitch: 8 + (between(time, 5, 6) ? -9 : 0), roll: between(time, 7, 9) ? 10 : 0, mouthSmileLeft: between(time, 5, 6) ? 0.8 : 0, mouthSmileRight: between(time, 5, 6) ? 0.8 : 0 })), 10, 'me.mov')
  assert.equal(wrongRecording(face), null)
  assert.deepEqual([face.name, face.seconds], ['me.mov', 10])
  near(recordedAt(face, 'headYaw', 1), 0)
  near(recordedAt(face, 'headYaw', 3), 1)
  near(recordedAt(face, 'headPitch', 3), 0)
  assert.ok(recordedAt(face, 'headPitch', 5.5) < -0.4)
  assert.ok(Math.abs(recordedAt(face, 'headRoll', 8)) > 0.2)
  assert.ok(recordedAt(face, 'lipCurve', 5.5) > 0.6)
  near(recordedAt(face, 'lipCurve', 3), 0)
})

test('the eye on the picture’s left is her eye there, and a blink is a blink', () => {
  const face = recordingOf(seen(10, time => ({ ...(between(time, 2, 2.17) ? { eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8 } : {}), ...(between(time, 5, 6.5) ? { eyeBlinkRight: 0.8 } : {}) })), 10, '')
  assert.equal(face.blinks.length, 1)
  near(face.blinks[0], 2.08, 0.09)
  near(recordedAt(face, 'lidL', 5.8), 0, 0.1)
  near(recordedAt(face, 'lidR', 5.8), 1, 0.1)
  // The blink is no longer in the curves: it is hers to do.
  near(recordedAt(face, 'lidL', 2.08), 1, 0.1)
})

test('an eye shut alone is shut, though it is read as half so; one a little further shut than the other is not', () => {
  const face = recordingOf(seen(10, time => (between(time, 2, 2.17) ? { eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8 } : between(time, 5, 6) ? { eyeBlinkRight: 0.5 } : between(time, 7, 8) ? { eyeBlinkRight: 0.3 } : {})), 10, '')
  near(recordedAt(face, 'lidL', 5.5), 0, 0.1)
  near(recordedAt(face, 'lidR', 5.5), 1)
  assert.ok(recordedAt(face, 'lidL', 7.5) > 0.6)
})

test('a face lost for a moment went on; lost for longer she is herself again, and none at all is said', () => {
  const face = recordingOf(seen(10, time => (between(time, 3, 3.2) || between(time, 6, 8) ? null : { yaw: between(time, 2, 4) ? 23 : 0 })), 10, '')
  near(recordedAt(face, 'here', 3.1), 1)
  near(recordedAt(face, 'headYaw', 3.1), 1)
  near(recordedAt(face, 'here', 7), 0)
  near(recordedAt(face, 'here', 9), 1)
  assert.throws(() => recordingOf(seen(10, time => (time < 0.5 ? {} : null)), 10, ''), /no-face/)
  assert.throws(() => recordingOf([], 10, ''), /no-face/)
})

test('the same video is always the same recording', () => {
  const what = seen(3, time => ({ yaw: Math.sin(time * 3) * 20, jawOpen: Math.abs(Math.sin(time * 9)) / 2 }))
  assert.deepEqual(recordingOf(what, 3, 'a'), recordingOf(what, 3, 'a'))
})
