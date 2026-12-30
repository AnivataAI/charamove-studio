import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFilm } from '../animate/document.ts'
import type { Film } from '../animate/document.ts'
import { roomsOf } from './sheet.ts'
import { languageOf, piecesOf, typeset } from './type.js'

const room = { x: 500, y: 300, width: 800, height: 400, size: 100, align: 'middle', down: false, leading: 1.25, gap: 0, rows: 8 }
// Square letters, and Latin ones half as wide.
const wide = (letter: string) => (/[a-z ]/i.test(letter) ? 50 : 100)
const set = (text: string, more: Partial<typeof room> = {}) => typeset(text, { ...room, ...more }, languageOf(text, true), wide)
const rowsOf = ({ letters }: ReturnType<typeof set>) => letters.reduce<string[]>((rows, { text, row }) => { rows[row] = (rows[row] ?? '') + text; return rows }, [])

test('a line that fits stays on one row, in the middle of its room', () => {
  const { letters, size, width, rows } = set('夜の星')
  assert.deepEqual([rows, size, width, letters.map(({ x }) => x), letters[0].y], [1, 100, 300, [400, 500, 600], 300])
  assert.deepEqual(set('夜の星', { align: 'start' }).letters.map(({ x }) => x), [400, 500, 600])
})

test('a long one is parted between words, and no row begins with a mark', () => {
  const long = set('夜の窓に、星が降るように「君の声」を探してる。', { width: 700, size: 90 })
  assert.ok(long.rows > 1)
  for (const row of rowsOf(long)) assert.ok(!/^[、。」ーっ]/.test(row) && !/[「]$/.test(row), row)
  assert.ok(long.letters.every(({ x, y, width, size }) => x - width / 2 >= 99 && x + width / 2 <= 901 && y - size / 2 >= 99 && y + size / 2 <= 501))
  assert.deepEqual(rowsOf(set('one two three four', { width: 500, height: 900 })).length > 1, true)
  assert.ok(set('あ'.repeat(200)).size > 0)
  assert.deepEqual(rowsOf(set('上\n下')), ['上', '下'])
  assert.ok(rowsOf(set('夜の窓に星が降るように君の声を探してる', { rows: 1 })).length === 1)
})

test('Korean is a language of its own, parted at its spaces', () => {
  assert.deepEqual([languageOf('사랑해', false), languageOf('사랑(愛)', true), languageOf('愛', true)], ['ko', 'ko', 'ja'])
  assert.deepEqual(piecesOf('같이 바다로 가자, 응?', 'ko').map(piece => piece.trim()), ['같이', '바다로', '가자,', '응?'])
})

test('little words go with what they follow, others begin anew', () => {
  assert.deepEqual(piecesOf('夜には星が降るから', 'ja').at(0), '夜には')
  assert.ok(piecesOf('ひとりぼっちのよるにはほしをかぞえて', 'ja').length > 2)
  assert.deepEqual(piecesOf('She said "hello to you" #one', 'en').map(piece => piece.trim()), ['She', 'said', '"hello', 'to', 'you"', '#one'])
})

test('downwards the first column is to the right, and what lies on its side does', () => {
  const { letters, width, height } = set('空ー、\nっ「a」', { down: true })
  assert.ok(letters[0].x > letters[3].x && letters[0].y < letters[1].y && height > 0 && width > 0)
  assert.deepEqual(letters.map(({ text, turned }) => [text, turned]), [['空', false], ['ー', true], ['、', false], ['っ', false], ['「', true], ['a', false], ['」', true]])
  assert.deepEqual(set('ＬＯＶＥ love', { down: true }).letters.map(({ turned }) => turned), [false, false, false, false, true, true, true, true])
  // Marks after no Latin word stand, each in a square of its own.
  assert.deepEqual(set('好き!?', { down: true }).letters.map(({ turned, height }) => [turned, height]), [[false, 100], [false, 100], [false, 100], [false, 100]])
  assert.deepEqual(set('love!!', { down: true }).letters.map(({ turned }) => turned), [true, true, true, true, true, true])
  assert.ok(letters[2].dx > 0.4 && letters[2].dy < -0.4 && letters[3].dx > 0)
})

test('each letter that is seen has its number, as the times of a line go by', () => {
  assert.deepEqual(set('ab c\nd').letters.map(({ text, index, word }) => [text, index, word]), [['a', 0, 0], ['b', 1, 0], ['c', 2, 1], ['d', 3, 2]])
  assert.deepEqual(set('  \n ').letters, [])
  assert.deepEqual(set('❤️é👨‍👩‍👧').letters.map(({ text }) => text), ['❤️', 'é', '👨‍👩‍👧'])
})

test('the rooms are beside her, and all of the frame without her', () => {
  const plain = newFilm('f', '')
  const { width, height } = plain.frame
  assert.deepEqual(roomsOf(plain), [{ x: width / 2, y: height / 2, width, height, side: 'all' }])
  const rooms = roomsOf({ ...plain, figure: { key: 'k', package: 'p', name: 'n' } } as unknown as Film)
  assert.equal(rooms.length, 2)
  for (const { x, y, width: w, height: h } of rooms) assert.ok(x - w / 2 >= -1 && x + w / 2 <= width + 1 && y - h / 2 >= -1 && y + h / 2 <= height + 1)
})
