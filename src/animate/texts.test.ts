// Text in the picture: how its rows and columns lie, how large it is, and what is taken of it.

import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fillsAt, isOver, largeAs } from './changing.ts'
import { done } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { laidText, naturalOf } from './texts.ts'

const film: Film = { ...newFilm('f', ''), seconds: 10 }
const put = (more: Partial<Segment> = {}) => done(film, [{ do: 'add', segment: { id: 't', row: 'front', kind: 'text', start: 0, duration: 5, text: '春の海', place: { x: 0.5, y: 0.5, size: 0.1 }, ...more } }], 'hand')
const refused = (more: Partial<Segment>, why: RegExp) => assert.throws(() => put(more), why)

test('a text is as large as its letters are said to be, however much it says', () => {
  const [one, two] = ['春の海', '春の海\n海'].map(text => naturalOf(film, { kind: 'text', text })!)
  const large = [one, two].map(size => largeAs({ x: 0, y: 0, size: 0.1 }, size, { width: 1920, height: 1080 }))
  assert.equal(large[0].width, 3 * 108)
  assert.equal(large[1].width, large[0].width)
  assert.equal(large[1].height, 2 * large[0].height)
  const at = { x: 0.5, y: 0.5, size: 0.1 }
  assert.ok(isOver(at, one, film.frame, { x: 960 + 150, y: 540 }))
  assert.ok(!isOver(at, one, film.frame, { x: 960 + 170, y: 540 }))
  assert.equal(fillsAt(film, put({ place: { x: 0.5, y: 0.5, size: 9 } }).segments[0], 1), false)
})

test('rows lie to the side that is said, with room between the letters', () => {
  const xs = (look: Segment['look']) => laidText(film, { text: '春の海\n海', look }).letters.map(({ x }) => x)
  assert.deepEqual([xs({ align: 'left' }), xs({}), xs({ align: 'right' })], [[0, 0], [0, 100], [0, 200]])
  assert.equal(laidText(film, { text: '春の海', look: { spacing: 0.5 } }).width, 400)
})

test('written down, columns go from the right; marks, long sounds and Latin words lie as they do there', () => {
  const { width, height, letters } = laidText(film, { text: '「ラー。\n12月 love', look: { vertical: true } })
  assert.equal(Math.round(height), 470)
  const by = (text: string) => letters.find(each => each.text === text)!
  assert.deepEqual(['「', 'ラ', 'ー', '。', 'love'].map(text => Boolean(by(text).turned)), [true, false, true, false, true])
  assert.ok(by('ラ').x > width / 2 && by('love').x < width / 2)
  assert.ok(by('。').x - by('ラ').x > 50 && by('。').y - by('ー').y < 100)
  assert.deepEqual(letters.map(({ text }) => text), ['「', 'ラ', 'ー', '。', '12', '月', 'love'])
})

test('it is of its own kind: with words and a place, a look, and nothing of a picture', () => {
  const made = put({ look: { font: 'Klee', vertical: true, back: '#00000080', align: undefined } })
  assert.equal(made.version, 25)
  assert.deepEqual(readFilm(structuredClone(made))!.film.segments[0].look, { font: 'Klee', vertical: true, back: '#00000080' })
  assert.equal(put({ row: 'backdrop', keys: { x: [{ at: 0, value: 0 }] } }).segments[0].kind, 'text')
  refused({ text: ' ' }, /text must be 1 to/)
  refused({ place: undefined }, /needs a place/)
  refused({ look: { colour: 'red' } }, /#rrggbb/)
  refused({ look: { font: 'a"b' } }, /font must be/)
  refused({ look: { x: 0.5 } }, /set in place/)
  refused({ look: { wild: 1 } as Segment['look'] }, /no wild/)
  refused({ look: { out: true } as Segment['look'] }, /no out/)
  refused({ look: { font: 'a\rb' } }, /font must be/)
  // A film whose look makes no sense opens without what has it.
  for (const look of [null, 'abc', 5, true, []]) for (const row of ['front', 'caption'] as const) {
    const bad = structuredClone(row === 'front' ? made : done(film, [{ do: 'add', segment: { row, kind: 'line', start: 0, duration: 2, text: 'a' } }], 'hand'))
    assert.equal(readFilm({ ...bad, segments: bad.segments.map(segment => ({ ...segment, look })) })!.film.segments.length, 0, String(look))
  }
})

test('what is as wide as a kana stands as it does, and what one sees as one letter is one', () => {
  const by = (text: string) => laidText(film, { text, look: { vertical: true, back: '#000000' } }).letters.map(({ text, turned }) => (turned ? `${text}>` : text))
  assert.deepEqual(by('〇〇さん１２月ＡＢ①'), ['〇', '〇', 'さ', 'ん', '１', '２', '月', 'Ａ', 'Ｂ', '①'])
  assert.deepEqual(by('👨‍👩‍👧❤️Café 12 a'), ['👨‍👩‍👧', '❤️', 'Café 12 a>'])
  const { columns, width } = laidText(film, { text: '春、\n夏の海', look: { vertical: true } })
  assert.deepEqual(columns!.map(({ x, height }) => [Math.round(x), height]), [[Math.round(width / 2), 200], [0, 300]])
})
