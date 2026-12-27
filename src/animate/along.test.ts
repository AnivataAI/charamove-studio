import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Along, FASTEST, Following, NEAR, paceAt, wheelAlong } from './along.ts'

const turn = (more: Partial<WheelEvent> = {}) => ({ deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: false, ...more })

test('a drag held at an edge takes the rows along there only, and faster further out', () => {
  assert.equal(paceAt(500, 92, 1000), 0)
  assert.equal(paceAt(1000 - NEAR, 92, 1000), 0)
  const [near, at] = [paceAt(990, 92, 1000), paceAt(1000, 92, 1000)]
  assert.ok(near > 0 && at > near)
  assert.equal(paceAt(1400, 92, 1000), FASTEST)
  assert.equal(paceAt(92, 92, 1000), -at)
  assert.equal(paceAt(-300, 92, 1000), -FASTEST)
})

test('what is pressed near an edge does not go along until it is taken further out', () => {
  assert.equal(paceAt(100, 92, 1000, 98), 0)
  assert.equal(paceAt(94, 92, 1000, 98), 0)
  assert.ok(paceAt(80, 92, 1000, 98) < 0)
  assert.equal(paceAt(985, 92, 1000, 980), 0)
  assert.ok(paceAt(999, 92, 1000, 980) > 0)
})

test('the wheel goes along the time on the ruler, with Shift, and where no rows are hidden', () => {
  assert.equal(wheelAlong(turn(), 800, true, true), 100)
  assert.equal(wheelAlong(turn({ shiftKey: true }), 800, false, true), 100)
  assert.equal(wheelAlong(turn({ deltaY: -100 }), 800, false, false), -100)
})

test('the wheel goes down the rows where there are more, and what goes sideways by itself is left to the page', () => {
  assert.equal(wheelAlong(turn(), 800, false, true), null)
  assert.equal(wheelAlong(turn({ deltaX: 40, deltaY: 3 }), 800, true, false), null)
  assert.equal(wheelAlong(turn({ deltaX: -20, deltaY: 30 }), 800, true, false), null)
})

test('a wheel that counts in lines or pages goes as far', () => {
  assert.equal(wheelAlong(turn({ deltaY: 3, deltaMode: 1 }), 800, true, true), 60)
  assert.equal(wheelAlong(turn({ deltaY: 1, deltaMode: 2 }), 800, true, true), 800)
})

/** A box 1000 px wide on a page drawn 60 times a second, `frames` of them as `during` goes. */
function drawn(during: (along: Along, box: { scrollLeft: number }, go: (frames: number) => void) => void) {
  let [now, waiting] = [performance.now(), null as FrameRequestCallback | null]
  const kept = { ask: globalThis.requestAnimationFrame, drop: globalThis.cancelAnimationFrame }
  globalThis.requestAnimationFrame = back => { waiting = back; return 1 }
  globalThis.cancelAnimationFrame = () => { waiting = null }
  let left = 0
  // As where only whole pixels are kept.
  const box = { clientWidth: 1000, getBoundingClientRect: () => ({ left: 0 }), get scrollLeft() { return left }, set scrollLeft(to) { left = Math.max(0, Math.min(5000, Math.trunc(to))) } }
  try {
    during(new Along(() => box as unknown as HTMLElement, 92), box, frames => {
      for (; frames > 0; frames -= 1) {
        const back = waiting
        waiting = null
        back?.(now += 1000 / 60)
      }
    })
  } finally {
    globalThis.requestAnimationFrame = kept.ask
    globalThis.cancelAnimationFrame = kept.drop
  }
}

test('held at an edge the box goes on until the pointer is back, or let go', () => drawn((along, box, go) => {
  along.from(500)
  assert.equal(along.held, true)
  let moves = 0
  along.to(995, () => { moves += 1 })
  go(30)
  const reached = box.scrollLeft
  assert.ok(reached > 50 && moves > 0)
  along.to(500, () => {})
  go(30)
  assert.equal(box.scrollLeft, reached)
  along.to(995, () => {})
  along.stop()
  go(30)
  assert.equal(box.scrollLeft, reached)
  assert.equal(along.held, false)
}))

test('a little over an edge it goes slowly, though by whole pixels', () => drawn((along, box, go) => {
  along.from(500)
  along.to(1000 - NEAR + 4, () => {})
  go(60)
  assert.ok(box.scrollLeft > 2 && box.scrollLeft < 20, `${box.scrollLeft}`)
}))

test('the playhead is followed a page at a time, until the user looks elsewhere', () => {
  const follow = new Following(92)
  assert.equal(follow.at(500, 0, 1000, 0), null)
  assert.equal(follow.at(990, 0, 1000, 0), 874)
  follow.put(874)
  follow.scrolled(874, true)
  assert.equal(follow.at(1980, 874, 1000, 0), 1864)
  // Elsewhere for however long, also where the film goes round to its beginning.
  follow.scrolled(3000, true)
  assert.equal(follow.at(1990, 3000, 1000, 0), null)
  assert.equal(follow.at(5000, 3000, 1000, 0), null)
  assert.equal(follow.at(92, 3000, 1000, 0), null)
  // In view again it is followed again.
  assert.equal(follow.at(3500, 3000, 1000, 0), null)
  assert.equal(follow.at(3990, 3000, 1000, 0), 3874)
})

test('taken to another time, or played anew, the playhead is followed again', () => {
  const follow = new Following(92)
  follow.scrolled(3000, true)
  assert.equal(follow.at(500, 3000, 1000, 0), null)
  assert.equal(follow.at(600, 3000, 1000, 1), 484)
  follow.put(484)
  follow.scrolled(3000, true)
  follow.again()
  assert.equal(follow.at(600, 3000, 1000, 1), 484)
})

test('going up or down the rows, or looked elsewhere while it does not play, is not looking elsewhere', () => {
  const follow = new Following(92)
  follow.scrolled(700, false)
  follow.scrolled(700, true)
  assert.equal(follow.at(1690, 700, 1000, 0), 1574)
})
