import type { Stood } from './checking.ts'
import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { voiceOver } from './agentLook.ts'
import { cutOff, endsAt, jumps, mouthAgainst, seam, stiff, unlike } from './checking.ts'
import { changedFrom } from './changes.ts'
import { done } from './commands.ts'
import { BREATH, inBreaths, isClip, newFilm, readFilm } from './document.ts'
import { framesOf } from './exportFrames.ts'
import { around, once } from './loop.ts'
import { frameOf, GROUPS, READY_ACTIONS, WHOLE } from './readyActions.ts'
import { beginFrom, nextBy, startFor, STEP, stepOf } from './runUp.ts'
import { blinksIn, momentOf, seenShut } from './sample.ts'

let ids = 0
const seg = (over: Partial<Segment>): Segment => ({ id: `t${++ids}`, row: 'her', part: 'head', kind: 'turn-left', start: 1, duration: 1, amount: 1, source: 'hand', ...over })
const action = (loop: boolean, seconds: number, ...segments: Segment[]): Film => ({ ...newFilm('f', 'f'), stand: WHOLE, action: { clip: 'talk', loop }, seconds, segments })
const from = (clip: string): Film => {
  const ready = READY_ACTIONS.find(each => each.clip === clip)!
  return done(action(ready.loop, ready.seconds), ready.segments.map(segment => ({ do: 'add', segment })), 'auto')
}
const at = (film: Film, time: number) => momentOf(film, time).driver as unknown as Record<string, number>
/** When she blinks in the `round`th time round, seconds from its beginning. */
const blinksOf = (film: Film, round: number) => [...Array(stepOf(film.seconds)).keys()].filter(step => blinksIn(film, (step - 1) * STEP + round * film.seconds, step * STEP + round * film.seconds)).map(step => step * STEP)
const alike = (a: Record<string, unknown>, b: Record<string, unknown>, how: string) => {
  for (const name of Object.keys(a)) {
    if (typeof a[name] === 'number') assert.ok(Math.abs((a[name] as number) - (b[name] as number)) < 1e-6, `${how}: ${name} ${a[name]} is not ${b[name]}`)
    else assert.deepEqual(a[name], b[name], `${how}: ${name}`)
  }
}

test('a loop is the same each time round, in what goes over its end too', () => {
  const over = action(true, inBreaths(BREATH), seg({ start: 2.9, duration: 1 }), seg({ row: 'mouth', part: undefined, kind: 'a', start: 3.3, duration: 0.3 }), seg({ part: 'face', kind: 'smile', start: 0, duration: 1, then: 'hold' }))
  for (const film of [over, ...READY_ACTIONS.filter(({ loop }) => loop).map(({ clip }) => from(clip))]) {
    for (let time = 0; time < film.seconds; time += 0.11) alike(at(film, time), at(film, time + film.seconds), `${film.action!.clip} at ${time}`)
  }
  // What goes over the end is there at the beginning.
  assert.ok(at(over, 0.1).headYaw < -0.8)
  assert.ok(at(over, 0.05).jaw > 0.1)
  assert.equal(once(over, over.seconds + 0.5).toFixed(6), '0.500000')
  assert.equal(around(over, 1, 1).length, 9)
})

test('one frame of an action has both her eyes shut in a blink, however few there are', () => {
  for (const fps of [10, 20, 24, 30, 60]) {
    for (let at = 0; at < 3; at += 0.013) {
      const step = Math.round(seenShut(at, fps) / STEP)
      assert.ok(step >= 0 && Math.abs(step * STEP - at) <= 0.5 / fps + STEP, `${at} at ${fps}`)
      assert.ok([...Array(200).keys()].some(frame => Math.round(frame / fps / STEP) === step + 5), `${at} at ${fps}`)
    }
  }
  const film = from('blink')
  assert.ok(changedFrom(film, { ...film, frame: { ...film.frame, fps: 10 } }) === 0)
})

test('she blinks once in a loop, away from its ends', () => {
  const film = from('idle')
  for (const seed of [1, 2, 3, 77, 60000]) {
    const blinks = blinksOf({ ...film, seed }, 1)
    assert.equal(blinks.length, 1)
    assert.ok(blinks[0] > 0.7 && blinks[0] < film.seconds - 0.7)
  }
  // Asked for at any time, it is there once each time round.
  for (const seconds of [3.4, 6.8, 10.2]) {
    for (let start = 0; start < seconds - 0.01; start += 0.05) {
      const asked = action(true, seconds, seg({ part: 'face', kind: 'blink', start: Math.round(start * 1000) / 1000, duration: 0.2 }))
      for (const round of [0, 1, 7]) assert.equal(blinksOf(asked, round).filter(at => Math.abs(at - start) < 0.02).length, 1, `${start} of ${seconds}, round ${round}`)
    }
  }
})

test('one that ends begins at rest, and stays as it ends', () => {
  const rest = at(action(false, 0.8), 0)
  for (const { clip, loop, seconds, segments } of READY_ACTIONS) {
    if (loop) continue
    const film = from(clip)
    alike(at(film, 0), rest, clip)
    if (segments.length > 0 && clip !== 'blink') {
      const [end, later] = [at(film, seconds - 1 / 30), at(film, seconds)]
      assert.ok(Object.keys(rest).some(name => typeof rest[name] === 'number' && Math.abs(end[name] - rest[name]) > 0.3), `${clip} does nothing`)
      for (const name of Object.keys(end)) if (typeof end[name] === 'number') assert.ok(Math.abs(end[name] - later[name]) < 0.08, `${clip} still goes at its end: ${name}`)
    }
  }
})

test('the ready ones: a name of its own that a game can take, and as an engine bundle names them', () => {
  const clips = READY_ACTIONS.map(({ clip }) => clip)
  assert.equal(new Set(clips).size, clips.length)
  assert.ok(clips.every(isClip))
  assert.ok(READY_ACTIONS.every(({ group }) => GROUPS.includes(group)))
  for (const clip of ['idle', 'blink', 'mouth-a', 'mouth-o', 'smile', 'blush', 'look-n', 'look-se']) assert.ok(clips.includes(clip), clip)
  // Read again as it was written.
  const written = (film: Film) => JSON.parse(JSON.stringify(film))
  for (const clip of clips) {
    const { film, lost } = readFilm(written(from(clip)))!
    assert.equal(lost, 0)
    assert.deepEqual(written(film), written(from(clip)))
  }
})

test('an action has no sound and no picture, and a film does not become one', () => {
  const film = from('talk')
  const refused = (steps: Parameters<typeof done>[1], of = film) => assert.throws(() => done(of, steps, 'hand'))
  refused([{ do: 'add', segment: { row: 'sound', kind: 'voice', start: 0, duration: 1 } }])
  refused([{ do: 'film', set: { action: { clip: 'Not This', loop: true } } }])
  refused([{ do: 'film', set: { seconds: 2 } }])
  refused([{ do: 'film', set: { action: { clip: 'talk', loop: true } } }], newFilm('g', 'g'))
  assert.equal(done(film, [{ do: 'film', set: { seconds: inBreaths(7), action: { clip: 'talk-long', loop: true } } }], 'hand').seconds, 6.8)
})

test('whatever is changed of an action, all of it is drawn anew', () => {
  const film = from('talk')
  const [last] = film.segments.slice(-1)
  assert.equal(changedFrom(film, done(film, [{ do: 'change', id: last.id, set: { amount: 0.9 } }], 'hand')), 0)
})

test('its pictures: even sizes, as many as its length has', () => {
  assert.deepEqual(frameOf({ width: 1000, height: 1333 }, 768), { width: 768, height: 1024 })
  assert.equal(framesOf({ seconds: 3.4, frame: { width: 1, height: 1, fps: 30, background: '#000000' } }), 102)
})

test('a loop is gone up to and round without beginning again', () => {
  for (const film of [from('idle'), from('talk'), action(true, 6.8, seg({ part: 'gesture', kind: 'wave', side: 'R', start: 5.5, duration: 2 }), seg({ part: 'light', kind: 'warm', start: 1, duration: 2 }))]) {
    const round = stepOf(film.seconds)
    for (const wanted of [0, 7, round - 1]) {
      const begun = startFor(film, wanted)
      // From where she begins, a little at a time, she is there without another beginning.
      for (let at = begun; at < wanted; at += 5) {
        const next = nextBy(film, wanted, at, begun)
        assert.equal(next, wanted)
        assert.equal(beginFrom(film, next, at, begun), null)
      }
      // And round again from there.
      const again = nextBy(film, wanted, wanted + 1, begun)
      assert.equal(again, wanted + round)
      assert.equal(beginFrom(film, again, wanted + 1, begun), null)
    }
  }
})

const stood = (seconds: number, of: (time: number) => Record<string, number>): Stood[] => Array.from({ length: Math.round(seconds * 30) }, (_, index) => ({ time: index / 30, driver: of(index / 30) }))

test('checked: a jump, a stiff stretch, and a mouth that does not go with the voice', () => {
  const film = action(false, 20, seg({ start: 4, duration: 1 }))
  const [jump, ...others] = jumps(film, stood(8, time => ({ headYaw: time < 4 ? 0 : -1 })))
  assert.equal(others.length, 0)
  assert.deepEqual([jump.what, jump.part, jump.segments], ['jump', 'head', [film.segments[0].id]])
  assert.ok(Math.abs(jump.from - 4) < 0.1)
  assert.deepEqual(jumps(film, stood(8, time => ({ headYaw: Math.sin(time * 3) }))), [])

  const loud = () => 1
  assert.deepEqual(stiff(film, 0, 20, loud).map(({ from, to }) => [from, to]), [[5, 20]])
  assert.deepEqual(stiff(film, 0, 12, loud), [])
  assert.deepEqual(stiff(film, 0, 20, () => 0), [])
  assert.deepEqual(stiff({ ...film, segments: [...film.segments, seg({ kind: 'nod', start: 6, duration: 12 })] }, 0, 20, loud), [])

  const heard = (time: number) => (time < 3 ? 0.9 : 0)
  assert.deepEqual(mouthAgainst(stood(6, () => ({ jaw: 0 })), heard).map(({ what }) => what), ['mouth_shut'])
  assert.deepEqual(mouthAgainst(stood(6, () => ({ jaw: 0.5 })), heard).map(({ what }) => what), ['mouth_moves'])
  assert.deepEqual(mouthAgainst(stood(6, time => ({ jaw: time < 3 ? 0.5 : 0 })), heard), [])
  assert.deepEqual(mouthAgainst(stood(6, () => ({ jaw: 0.5 })), null), [])
  const look = seg({ part: 'face', kind: 'surprised', start: 2.5, duration: 4 })
  assert.deepEqual(mouthAgainst(stood(6, () => ({ jaw: 0.5 })), heard, [look]), [])
  assert.equal(mouthAgainst(stood(6, () => ({ jaw: 0.5 })), heard, [look, seg({ row: 'mouth', kind: 'a', start: 4, duration: 1 })]).length, 1)
  // Only a hum in a quiet stretch is no voice.
  assert.deepEqual(mouthAgainst(stood(6, () => ({ jaw: 0 })), () => 0.01), [])
})

test('checked: the ends of a loop', () => {
  const [plain, other] = [new Uint8ClampedArray(400).fill(200), new Uint8ClampedArray(400).fill(200)]
  assert.equal(unlike(plain, other), 0)
  other.fill(20, 0, 40)
  assert.equal(unlike(plain, other), 0.1)
  assert.equal(seam(from('idle'), 0.1, 0.02).length, 1)
  assert.equal(seam(from('idle'), 0.01, 0.02).length, 0)
})

test('a voice played softly is still heard as spoken, and one turned off is not', () => {
  const sound = { sampleRate: 1000, length: 4000, numberOfChannels: 1, getChannelData: () => new Float32Array(4000).fill(0.8) } as unknown as AudioBuffer
  const at = (gain: number, mixed?: boolean) => {
    const film = { ...newFilm('f', 'f'), segments: [{ id: 's1', row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 4, gain } as Segment] }
    return voiceOver(film, new Map([['m', sound]]), mixed)!(2)
  }
  assert.equal(at(0.1), at(1))
  assert.ok(at(1) > 0.5)
  assert.equal(at(0), 0)
  assert.ok(Math.abs(at(0.1, true) - at(1) / 10) < 1e-6)
})

test('a hand cut off at the side of her picture is told of; a fingertip, soft hair and a shoulder that was there are not', () => {
  const height = 700
  // How far in she begins on each row, and how solid she is there.
  const strip = (row: (y: number) => [number, number] | null) => {
    const data = new Uint8ClampedArray(20 * height * 4)
    for (let y = 0; y < height; y += 1) {
      const at = row(y)
      for (let x = at?.[0] ?? 20; x < 20; x += 1) data[(y * 20 + x) * 4 + 3] = x === at![0] ? at![1] : 255
    }
    return endsAt({ data, width: 20, height }, 'left')
  }
  const film = { ...newFilm('f', 'f'), segments: [seg({ part: 'gesture', kind: 'wave', side: 'L', start: 1, duration: 2 })].map((each, index) => ({ ...each, id: `s${index}` }) as Segment) }
  const none = new Uint8Array(height)
  const told = (ends: Uint8Array, still: Uint8Array = none) => cutOff(film, { left: still, right: none }, [1.4, 1.5].map(time => ({ time, side: 'left', ends })))
  const hand = strip(y => (y >= 100 && y < 110 ? [6, 255] : y >= 95 && y < 120 ? [9, 255] : null))
  const [found, ...more] = told(hand)
  assert.deepEqual([found.what, found.from, found.to, found.segments, more], ['cut_off', 1.4, 1.5, ['s0'], []])
  assert.deepEqual(told(strip(y => (Math.abs(y - 100) < 12 ? [6 + Math.round((y - 100) ** 2 / 12), 255] : null))), [])
  assert.deepEqual(told(strip(y => (y > 40 && y < 200 ? [8, 120] : null))), [])
  const shoulder = (from: number) => strip(y => (y >= from ? [6, 255] : null))
  assert.deepEqual(told(shoulder(290), shoulder(300)), [])
})

test('a voice that is silent beside the finished song is there for the mouth, and counts as heard', () => {
  const sound = { sampleRate: 1000, length: 4000, numberOfChannels: 1, getChannelData: () => new Float32Array(4000).fill(0.8) } as unknown as AudioBuffer
  const at = (more: Partial<Segment>, song: boolean, mixed = false) => voiceOver({ ...newFilm('f', 'f'), segments: [{ id: 's1', row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 4, ...more } as Segment, ...(song ? [{ id: 's2', row: 'sound', kind: 'backing', media: 'n', start: 0, duration: 4 } as Segment] : [])] }, new Map([['m', sound]]), mixed)!(2)
  assert.equal(at({ gain: 0 }, true), at({}, true))
  assert.equal(at({ gain: 0 }, true, true), at({}, true))
  assert.equal(at({ gain: 0 }, false), 0)
  // Turned down on its way it is not heard there.
  assert.equal(at({ gain: 0, keys: { gain: [{ at: 0, value: 1 }, { at: 1, value: 0 }] } }, true), 0)
})
