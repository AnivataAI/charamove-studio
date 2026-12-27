import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from './document.ts'
import { facesIn, headsIn, know, knownOf, largestAbout, liesOver, roomAbout } from './aside.ts'
import { newFilm } from './document.ts'

const SIZE = [1920, 1080] as const
const shot = (id: string, start: number, duration: number, more: Partial<Segment> = {}): Segment => ({ id, row: 'camera', kind: 'bust', start, duration, amount: 1, source: 'hand', ...more })
const film = (segments: Segment[]): Film => ({ ...newFilm('f', ''), seconds: 12, segments, figure: { key: 'a', package: 'aside-test', name: 'a' } })
const her = { size: { width: 1000, height: 1500 }, face: { x: 380, y: 300, width: 240, height: 260 } }

test('no room is given that lies over the head, in a wide frame or a tall one', () => {
  for (const size of [SIZE, [1080, 1920], [1440, 1440]] as const) for (let x = 0; x < 0.9; x += 0.07) for (let y = 0; y < 0.8; y += 0.1) for (const width of [0.15, 0.3, 0.5, 0.8]) {
    const head = { x, y, width: Math.min(width, 1 - x), height: Math.min(width * 1.2, 1 - y) }
    const zones = [...roomAbout(head, size) ?? [], ...[largestAbout(head, size)].filter(zone => zone !== null)]
    for (const zone of zones) {
      assert.ok(!liesOver(zone, head, size))
      assert.ok(zone.w >= 0.2 * size[0] && zone.h >= 0.09 * size[1] && zone.x >= 0 && zone.y >= 0 && zone.x + zone.w <= size[0] + 1 && zone.y + zone.h <= size[1] + 1, JSON.stringify([head, zone]))
    }
  }
  assert.equal(roomAbout({ x: 0.02, y: 0.02, width: 0.96, height: 0.96 }, SIZE), null)
})

test('the head is where the shots have it, and nowhere before she was once drawn', () => {
  const one = film([shot('a', 0, 4, { x: 0.25 }), shot('b', 4, 4, { x: -0.25 }), shot('c', 8, 4)])
  const before = knownOf(one)
  assert.equal(headsIn(one, 0, 3), null)
  know('another', { ...her, face: { ...her.face, x: 0 } })
  assert.equal(knownOf(one), before)
  know('aside-test', her)
  assert.notEqual(knownOf(one), before)
  const middle = (from: number, to: number) => { const { x, width } = headsIn(one, from, to)!; return x + width / 2 }
  assert.ok(middle(0.1, 3.9) < 0.4 && middle(4.1, 7.9) > 0.6, `${middle(0.1, 3.9)} ${middle(4.1, 7.9)}`)
  // One it has hardly come to counts for nothing; one that is seen for a while does.
  assert.equal(middle(0.1, 4.2), middle(0.1, 4))
  assert.ok(headsIn(one, 1, 7)!.width > headsIn(one, 1, 4)!.width * 1.5)
  // Whoever comes in only later is not here now, however far off that is; what is held is until something ends it.
  const two = { ...one, seconds: 200, others: [{ id: 'b', name: '', figure: one.figure!, stand: { x: 0.62, y: 1, size: 1 }, seed: 2 }] } as unknown as Film
  const both = headsIn(two, 1, 3)!
  const later = { ...two, segments: [...two.segments, { id: 'w', row: 'show', kind: 'stand', who: 'b', start: 100, duration: 10, amount: 1, source: 'hand' }] } as unknown as Film
  assert.ok(headsIn(later, 1, 3)!.width < both.width / 1.5)
  know('aside-lean', { ...her, leans: { bodyLean: [{ x: -150, y: 0 }, { x: 150, y: 0 }] } })
  const held = { ...two, others: undefined, figure: { ...one.figure!, package: 'aside-lean' }, segments: [{ id: 'l', row: 'her', part: 'body', kind: 'lean-left', start: 5, duration: 1, amount: 1, then: 'hold', source: 'hand' }, { id: 'n', row: 'her', part: 'body', kind: 'lean-right', start: 20, duration: 1, amount: 1, source: 'hand' }] } as unknown as Film
  const freed = headsIn(held, 60, 62)!
  assert.notDeepEqual(headsIn({ ...held, segments: held.segments.slice(0, 1) }, 60, 62), freed)
  // What is of no face changes nothing; a shot that is put elsewhere does.
  const [first, ...rest] = one.segments
  assert.equal(headsIn({ ...one, segments: [...one.segments, { id: 'v', row: 'sound', kind: 'voice', start: 0, duration: 2, amount: 1, source: 'hand' }] }, 0.1, 3.9), headsIn(one, 0.1, 3.9))
  assert.ok(headsIn({ ...one, segments: [{ ...first, x: -0.25 }, ...rest] }, 0.1, 3.9)!.x > headsIn(one, 0.1, 3.9)!.x + 0.2)
})

test('beside another, a face is where the shot of them has it, as large as it is there', () => {
  know('aside-a', her)
  know('aside-b', her)
  const at = (package_: string) => ({ key: package_, package: package_, name: package_ })
  const made = (who?: string): Film => ({ ...film([shot('a', 0, 4, { kind: 'close', ...(who ? { who } : {}) })]), figure: at('aside-a'), stand: { x: 0.3, y: 1.14, size: 1.1 }, others: [{ id: 'b', name: '', figure: at('aside-b'), stand: { x: 0.7, y: 1.14, size: 1.1 }, seed: 2 }] }) as unknown as Film
  const alone = { ...made(), others: undefined } as unknown as Film
  const [face] = facesIn(alone, 0.5, 3.5)
  for (const who of [undefined, 'b']) assert.ok(facesIn(made(who), 0.5, 3.5).some(each => Math.abs(each.height - face.height) < 0.01 && Math.abs(each.x + each.width / 2 - 0.5) < 0.1), who)
})
