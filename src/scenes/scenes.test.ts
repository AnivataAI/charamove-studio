import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { test } from 'node:test'
import { newFilm } from '../animate/document.ts'
import type { Segment } from '../animate/document.ts'
import { paramName, paramsIn, wrongValue, wrongValues } from './params.ts'
import { READY_SCENES, readyScene, sceneGuide } from './ready.ts'
import { BANDS, beatAt, hashed, lineAt, musicAt, noised, numbersFrom } from './sense.js'
import { counted, MOST_ROUNDS } from './shaders.js'
import { sheetOf } from './sheet.ts'
import { RATE } from './levels.ts'

test('chance is the same for the same keys, and spread evenly', () => {
  assert.equal(hashed(3, 1), hashed(3, 1))
  assert.notEqual(hashed(3, 1), hashed(1, 3))
  assert.notEqual(hashed(0.1), hashed(0.2))
  const all = Array.from({ length: 4000 }, (_, index) => hashed(index, 7))
  assert.ok(Math.abs(all.reduce((sum, value) => sum + value) / 4000 - 0.5) < 0.02 && all.every(value => value >= 0 && value < 1))
  const [one, other] = [numbersFrom(0.5), numbersFrom(0.5)]
  assert.deepEqual([one(), one(), one()], [other(), other(), other()])
  // Smooth: near places are near each other, and a whole one is as its neighbours meet.
  assert.ok(Math.abs(noised(4.999, 2) - noised(5.001, 2)) < 0.01)
})

const beats = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
const rhythm = { beats, bars: [{ start: 0.5, end: 2.5, loud: 1 }, { start: 2.5, end: 4.5, loud: 2 }], inBar: 4, each: 0.5 }
test('where in the music a moment is does not depend on what was asked before', () => {
  assert.deepEqual([beatAt(rhythm, 0.2).index, beatAt(rhythm, 0.2).pulse], [-1, 0])
  const on = beatAt(rhythm, 3)
  assert.deepEqual([on.index, on.pulse, on.phase, on.bar, on.inBar, on.loud], [5, 1, 0, 1, 1, 2])
  const between = beatAt(rhythm, 3.25)
  assert.ok(between.pulse < 0.2 && between.phase === 0.5)
  // A frame's time that is a hair before the beat shows it.
  assert.equal(beatAt(rhythm, 2.9998).index, 5)
  assert.equal(beatAt(rhythm, 9).pulse, 0)
  assert.equal(beatAt({ beats: [], bars: [], inBar: 4, each: 0.5 }, 1).known, false)
})

test('a scene is told of the film by its own time, and of sounds as loud as they are there', () => {
  const segment = (id: string, row: Segment['row'], kind: string, start: number, duration: number, more: Partial<Segment> = {}): Segment => ({ id, row, kind, start, duration, amount: 1, source: 'hand', ...more })
  const film = {
    ...newFilm('f', ''), seconds: 10,
    media: { m1: { name: 'b', kind: 'sound' as const, hash: 'h', bytes: 1, seconds: 10, beats: { at: Array.from({ length: 20 }, (_, index) => index / 2), bar: 4, first: 0, loud: [1, 1, 1, 1, 1] } } } as never,
    segments: [segment('b', 'sound', 'backing', 0, 10, { media: 'm1', gain: 0.5 }), segment('c', 'caption', 'line', 4, 2, { text: 'あ い' }), segment('m1', 'mouth', 'a', 4.5, 0.5, { text: 'あ' }), segment('m2', 'mouth', 'i', 5, 0.5, { text: 'い' })],
  }
  const loud = new Uint8Array(10 * RATE).fill(200)
  const bands = new Uint8Array(10 * RATE * BANDS).fill(100)
  // Cut two seconds in: its zero is where it would have begun.
  const sheet = sheetOf(film, { start: 3, into: 2, duration: 4 }, new Map([['m1', { loud, bands } as never]]))
  assert.deepEqual([sheet.lines[0].start, sheet.lines[0].end, sheet.lines[0].timed], [3, 5, true])
  assert.deepEqual(sheet.lines[0].letters.map(({ text, start }) => [text, start]), [['あ', 3.5], ['い', 4]])
  assert.ok(Math.abs(musicAt(sheet, 3).loud - 100 / 255) < 0.01 && Math.abs(musicAt(sheet, 3).low - 50 / 255) < 0.01)
  assert.equal(lineAt(sheet, 2), null)
  const now = lineAt(sheet, 4.25)!
  assert.deepEqual([now.letters[0].progress, now.letters[1].progress], [1, 0.5])
})

test('every loop of a shader ends, whatever it says', () => {
  const rounds = (source: string) => counted(source, 'N').split(/if\(\+\+N>\d+\)break;|\+\+N<=\d+&&\(/).length - 1
  assert.equal(counted('void main() {}', 'N'), 'void main() {}')
  assert.equal(rounds('void main() { for (;;) { x += 1.; } }'), 1)
  assert.equal(rounds('void main() { for (int i=0;i<3;i++) for (;;) x += 1.; }'), 2)
  assert.equal(rounds('void main() { do { while (true); } while (true); }'), 2)
  assert.equal(rounds('void main() { if (a) for(;;) x++; else while(b) { x--; } }'), 2)
  assert.match(counted('void main() { while (a(b)) x++; }', 'N'), new RegExp(`while \\(\\+\\+N<=${MOST_ROUNDS}&&\\(a\\(b\\)\\)\\) x\\+\\+;`))
  // What only looks like one is none, and what is hidden is found.
  assert.equal(rounds('// for (;;) {}\nvoid main() { float format = 1.; /* while */ }'), 0)
  // One written over two lines is none any more: it is not put together again.
  assert.doesNotMatch(counted('void main() { f\\\nor(;;) {} }', 'N'), /for|\\/)
  for (const hidden of [
    '#define L for(;;)\nvoid main() { L; }', '\f#define L for(;;)\nvoid main() { L; for(;;); }', '#define B {\nvoid main() { while(true) B } }', '#define while if\nvoid main() {}', 'void main() { for (;; }', '#define J(a,b) a##b\nvoid main() { for (;;); }',
    'void main() { for(;;\n#if 0\n) x; (\n#endif\n) { y; } }', 'void main() { for(;;)\n#if 0\n{ x; }\n#endif\n{ y; } }', 'void main() { while\n#if 0\n(a)\n#endif\n(true) y; }', 'void main() {\n#if 0\n{\n#endif\nfor(;;) x; }',
    '#define Z(a)\n#define break Z(\u2028)\nvoid main() { for(;;) { x; } }', '#define Z(a)\n#define L for(;;) Z(\u2028)\nvoid main() { L x; }', '#define Z(a)\nvoid main() { Z(\n\u00a0# ) for(;;) { x; } }',
  ]) assert.throws(() => counted(hidden, 'N'), hidden)
  assert.doesNotThrow(() => counted('// 光\u2028\nvoid main() { for (;;) x; }', 'N'))
  // Which while ends a do is not gone by: one that is not there takes no count away.
  assert.equal(rounds('void main() {\n#if 0\ndo {}\n#endif\nx; while(true) { y; } }'), 1)
  assert.equal(rounds('#define D(a)\nvoid main() { D(do {}) x; while(true) { y; } }'), 1)
})

test('what counts a shader’s loops leaves its lines where they were, and comes where it is always there', () => {
  /** The line, as the compiler counts them, that has `what`. */
  const lineOf = (made: string, what: string) => {
    let line = 0
    for (const row of made.split('\n')) {
      const said = /^#line (\d+)/.exec(row)
      line = said ? Number(said[1]) - 1 : line + 1
      if (row.includes(what)) return line
    }
  }
  const loop = 'void main() {\n  for (;;) {\n    x;\n  }\n}'
  for (const [before, line] of [['', 3], ['#version 300 es\n', 4], ['#version 300 es\n#define PI 3.14\n', 5], ['#ifdef GL_ES\nprecision highp float;\n#endif\n', 6], ['#version 300 es\n#ifdef A\n#extension A : enable\n#endif\nprecision highp float;\n', 8]] as const) {
    const made = counted(before + loop, 'N')
    assert.equal(lineOf(made, 'x;'), line, before)
    // Every # is the first on its line, the version first of all, and the count is told of in no branch.
    assert.ok(made.split('\n').every(row => !/\S.*#/.test(row)), before)
    assert.ok(!before.startsWith('#version') || made.startsWith('#version'), before)
    const until = made.slice(0, made.indexOf('int N=0'))
    assert.equal(until.split('#if').length, until.split('#endif').length, before)
  }
})

test('what a scene says can be set is taken only as far as it is sound', () => {
  const params = paramsIn([
    { key: 'speed', name: { zh: '速度', en: 'Speed', fr: 'x' }, kind: 'number', value: 1, min: 0, max: 4, step: 0.1 }, { key: 'bad key', kind: 'text', value: 'x' }, { key: 'n', kind: 'number', value: 1, min: 3, max: 2, step: 1 },
    { key: '__proto__', kind: 'toggle', value: true }, { key: 'c', kind: 'colour', value: 'url(x)' }, null, { key: 'w', kind: 'choice', value: 'a', choices: ['a', 'b'], names: [{ zh: '甲', en: 'A' }] }, { key: 'p', kind: 'image', value: null },
  ])
  assert.deepEqual((params[3] as { names?: unknown }).names, [{ zh: '甲', en: 'A' }, 'b'])
  assert.deepEqual(params.map(({ key }) => key), ['speed', '__proto__', 'c', 'w', 'p'])
  assert.deepEqual([paramName(params[0], 'zh'), paramName(params[0], 'ja'), params[2].value], ['速度', 'Speed', '#ffffff'])
  const [speed, , colour, way, picture] = params
  const has = (id: string) => id === 'm3'
  assert.deepEqual([wrongValue(speed, 2, has), wrongValue(colour, '#aabbcc', has), wrongValue(way, 'b', has), wrongValue(picture, 'm3', has)], [null, null, null, null])
  assert.deepEqual([[speed, 9], [speed, '2'], [colour, 'red'], [way, 'c'], [picture, 'm4']].map(([param, value]) => wrongValue(param as never, value, has) === null), [false, false, false, false, false])
  assert.equal(wrongValues({ a: 1, b: 'x', c: false }), null)
  for (const wrong of [[], null, { a: null }, { a: {} }, { 'a b': 1 }, { a: 'x'.repeat(501) }, { a: NaN }]) assert.notEqual(wrongValues(wrong), null)
})

test('the scenes that are there have code, and no loop in them is refused', async () => {
  for (const { id } of READY_SCENES) {
    const { name, code } = await readyScene(id, 'x')
    assert.ok(name === 'x' && /export (const|function) (draw|camera)/.test(code) && !/Date|performance/.test(code), id)
    for (const [, shader] of code.matchAll(/const [A-Z]+ = `([\s\S]*?)`/g)) assert.doesNotThrow(() => counted(shader, 'N'), id)
  }
  assert.match(await sceneGuide(), /export function draw/)
})

test('each that is there to begin with has a small picture to be chosen by', () => {
  const there = readdirSync(new URL('./ready/', import.meta.url))
  assert.deepEqual(READY_SCENES.filter(({ id }) => !there.includes(`${id}.webp`)).map(({ id }) => id), [])
})
