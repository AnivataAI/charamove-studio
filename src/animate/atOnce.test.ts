// What changes at one cut is seen to all at once, however its times were rounded.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import { sheetOf } from '../scenes/sheet.ts'
import { onceAt } from './atOnce.ts'
import { shotAt } from './camera.ts'
import { isOnAt } from './cast.ts'
import { cutsApart } from './checking.ts'
import { lettersSung } from './captions.ts'
import { done } from './commands.ts'
import { seenStep } from './cuts.ts'
import { newFilm, readFilm } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { behindAt, frontAt, sidesOf } from './sides.ts'
import { shotThen } from './changing.ts'

const figure = { key: 'a', package: 'a'.repeat(64), name: 'a' }
const thousandths = (time: number) => Math.round(time * 1000) / 1000
const code = 'export const params = { a: { type: \'number\', value: 0, min: 0, max: 1 } }\nexport function draw() {}'
const made = (segments: object[], more: Partial<Film> = {}): Film => done({ ...newFilm('f', ''), seconds: 40, figure, scenes: { x1: { name: 'x', code } }, ...more } as Film, segments.map((segment): Step => ({ do: 'add', segment: { amount: 1, ...segment } as Asked })), 'hand')
const scene = (id: string, start: number, end: number, more: object = {}) => ({ id, row: 'backdrop', kind: 'code', scene: 'x1', start, duration: thousandths(end - start), ...more })

test('who comes on, what is behind them, the shot and the pose are of one picture, whichever frame the cut is at', () => {
  for (const rate of [24, 30, 60]) {
    for (let frame = rate; frame < 12 * rate; frame += 7) {
      const cut = thousandths(frame / rate)
      const film = made([scene('b', 0, cut), scene('n', cut, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: cut }, { id: 'd', row: 'camera', kind: 'close', start: cut, duration: thousandths(40 - cut) },
        { id: 's', row: 'show', kind: 'on', start: cut, duration: 5 }, { id: 'h', row: 'her', part: 'head', kind: 'up', start: cut, duration: 3, cut: 'in' }])
      for (const each of [30, 60]) {
        for (let index = Math.floor(cut * each) - 2; index < cut * each + 3; index += 1) {
          const time = onceAt(film, index / each)
          const are = [behindAt(film, time).at(-1)!.id === 'n', shotAt(film, time)!.id === 'd', isOnAt(film, undefined, time), seenStep(film, time) >= Math.ceil(cut * 60 - 1e-6)]
          assert.ok(are.every(is => is === are[0]), `${cut} ${index}/${each}: ${are}`)
        }
      }
    }
  }
})

test('what was rounded apart, or set some thousandths beside, is one cut; what is not near one is looked at as it is', () => {
  // The first is over a thousandth before the next begins; a shot leaps some thousandths before what is behind it is another.
  const film = made([scene('b', 0, 4.999), scene('n', 5, 7.004), scene('m', 7.004, 40), scene('o', 1, 5.001, { row: 'front' }),
    { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 40, keys: { zoom: [{ at: 0, value: 1 }, { at: 6.99, value: 1, ease: 'hold' }, { at: 7, value: 2 }] } }])
  const at = (time: number) => { const now = onceAt(film, time); return [behindAt(film, now).map(({ id }) => id).join(), frontAt(film, now).length, shotThen(shotAt(film, now)!, now).zoom] }
  assert.deepEqual([at(4.998), at(4.9995), at(5.0005), at(5.002)], [['b', 1, 1], ['n', 0, 1], ['n', 0, 1], ['n', 0, 1]])
  assert.deepEqual([at(6.999), at(7), at(7.002), at(7.01)], [['n', 0, 1], ['m', 0, 2], ['m', 0, 2], ['m', 0, 2]])
  for (const time of [0, 0.4, 3, 4.98, 5.02, 6.98, 20]) assert.equal(onceAt(film, time), time)
  // By itself one comes as ever, and an action has no cuts.
  const alone = made([{ id: 's', row: 'show', kind: 'on', start: 1.667, duration: 5 }])
  assert.equal(onceAt(alone, 5 / 3), 5 / 3)
  assert.equal(onceAt({ ...film, action: { clip: 'a', loop: false } } as Film, 5.0005), 5.0005)
})

test('neither side of a transition has some of the other', () => {
  const film = made([scene('b', 0, 5), scene('n', 5, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 5.004 }, { id: 'd', row: 'camera', kind: 'close', start: 5.004, duration: 34.996 }, scene('t', 4.5, 5.5, { row: 'front', scene: 'x2' })],
    { scenes: { x1: { name: 'x', code }, x2: { name: 't', code: `export const uses = ['before', 'after']\n${code}` } } })
  const over = film.segments.find(({ id }) => id === 't')!
  for (const [time, wanted] of [[4.8, [4.8, 5.004]], [5.2, [4.999, 5.2]]] as const) assert.deepEqual(Object.values(sidesOf(film, over, time)), wanted)
})

test('two cuts that are nearly one are told of', () => {
  const told = (by: number, more: object = {}) => cutsApart(made([scene('b', 0, 5), scene('n', 5, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: thousandths(5 + by) }, { id: 'd', row: 'camera', kind: 'close', start: thousandths(5 + by), duration: thousandths(35 - by), ...more }]), 0, 40)
  assert.deepEqual([told(0), told(0.004), told(0.2), told(0.03).map(({ what, from, segments }) => [what, from, segments!.toSorted().join()])], [[], [], [], [['cuts_apart', 5, 'b,c,d,n']]])
})

test('a scene is given the letters as they are sung; one of a film made before that, as it was', () => {
  const words = { text: '花は咲く', language: 'ja' as const, readings: { 花: 'はな', 咲: 'さ' } }
  const sung = [['は', 1.4], ['な', 1.6], ['わ', 1.8], ['さ', 3], ['く', 3.5]].map(([text, start], index) => ({ id: `m${index}`, row: 'mouth', kind: 'a', start, duration: 0.2, text }))
  // Of the line before, and of the next: they are not this one's.
  const film = made([{ id: 'l', row: 'caption', kind: 'line', text: '花は咲く', start: 1, duration: 3 }, ...sung, { id: 'x', row: 'mouth', kind: 'a', start: 0.9, duration: 0.2, text: 'ら' }, { id: 'y', row: 'mouth', kind: 'a', start: 3.8, duration: 0.2, text: 'ら' }], { words })
  const starts = (film: Film) => sheetOf(film, { start: 0, duration: 10 }, new Map()).lines[0].letters.map(({ start }) => thousandths(start))
  assert.deepEqual(starts(film), [1.4, 1.8, 3, 3.5])
  const { letters } = sheetOf(film, { start: 0, duration: 10 }, new Map()).lines[0]
  assert.deepEqual(letters.map(({ text, end }) => [text, thousandths(end)]), [['花', 1.8], ['は', 3], ['咲', 3.5], ['く', 3.7]])
  const { letters: _, ...before } = JSON.parse(JSON.stringify(film))
  const old = readFilm(before)!.film
  assert.deepEqual([old.letters, readFilm(JSON.parse(JSON.stringify(film)))!.film.letters], [undefined, 'heard'])
  assert.notDeepEqual(starts(old), starts(film))
  // With its words put in anew it is as one made now.
  assert.deepEqual(starts(done(old, [{ do: 'film', set: { words } }], 'hand')), starts(film))
})

test('letters of a line in Chinese and in English go by what is said in it, not by the next line', () => {
  const said = (text: string, sounds: readonly string[], language: 'zh' | 'en') => {
    const film = made([{ id: 'l', row: 'caption', kind: 'line', text, start: 1, duration: 4 }, { id: 'k', row: 'caption', kind: 'line', text: 'x', start: 3, duration: 3 },
      ...sounds.map((each, index) => ({ id: `m${index}`, row: 'mouth', kind: 'a', start: thousandths(1.2 + index * 0.4), duration: 0.4, text: each }))], { words: { text, language } })
    return sheetOf(film, { start: 0, duration: 10 }, new Map()).lines[0]
  }
  const { letters, timed } = said('天空很蓝', ['天', '空', '很', '蓝', '下', '一', '句'], 'zh')
  assert.ok(timed && letters.every(({ start }, index) => index === 0 || start > letters[index - 1].start) && letters.at(-1)!.end <= 3)
  assert.ok(said('blue sky', ['blue', 'sky'], 'en').letters.at(-1)!.start < 2)
})

test('the film is never looked at past its end, nor is what is nearly one cut parted by what went a little before', () => {
  const film = made([scene('b', 0, 24.013), scene('o', 1, 24, { row: 'front' })], { seconds: 24.013 })
  for (const time of [24, 24.012]) assert.equal(behindAt(film, onceAt(film, time)).length, 1)
  const three = made([scene('o', 1, 4.99, { row: 'front' }), scene('b', 0, 5.004), scene('n', 5.004, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 5.006 }, { id: 'd', row: 'camera', kind: 'close', start: 5.006, duration: 34.994 }])
  assert.deepEqual([5, 5.005].map(time => onceAt(three, time)), [5, 5.006])
  // However many follow each other closely, none is looked at a picture's length away.
  const many = made(Array.from({ length: 3000 }, (_, index) => scene(`m${index}`, thousandths(1 + index * 0.01), thousandths(1.04 + index * 0.01), { row: index % 2 ? 'front' : 'backdrop', layer: index % 100 })))
  for (let time = 0.99; time < 32; time += 0.0037) assert.ok(Math.abs(onceAt(many, time) - time) <= 0.0156)
})

test('what one shot does by itself, and what is set at every moment, is as it was made', () => {
  const zoom = Array.from({ length: 100 }, (_, index) => ({ at: thousandths(1 + index * 0.01), value: 1 + index / 100 }))
  const shot = (keys: object, more: object[] = []) => made([{ id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 40, keys }, ...more])
  for (const film of [shot({ zoom }), shot({ zoom: [{ at: 1.2, value: 1 }, { at: 1.21, value: 2 }] }), shot({ zoom }, [{ id: 's', row: 'show', kind: 'on', start: 0, duration: 9 }])]) {
    for (let time = 0.99; time < 2.1; time += 0.0037) assert.equal(onceAt(film, time), time)
  }
})

test('what passes over, is covered, or follows one after another is no cut that came apart', () => {
  const none = (segments: object[], more: Partial<Film> = {}) => assert.deepEqual(cutsApart(made(segments, more), 0, 40), [])
  none([scene('b', 0, 5.03), scene('n', 5.03, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 5 }, { id: 'd', row: 'camera', kind: 'close', start: 5, duration: 35, fadeIn: 0.8 }])
  none([scene('b', 0, 5.03), { id: 'p', row: 'backdrop', kind: 'picture', media: 'm1', layer: 1, start: 4.5, duration: 35.5 }, { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 5 }, { id: 'd', row: 'camera', kind: 'close', start: 5, duration: 35 }], { media: { m1: { hash: 'a'.repeat(64), name: 'p', kind: 'picture', width: 100, height: 100 } as never } })
  none(Array.from({ length: 12 }, (_, index) => scene(`m${index}`, thousandths(5 + index / 24), thousandths(5 + (index + 1) / 24))))
  none([scene('b', 0, 5), scene('n', 5, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 40, keys: { zoom: Array.from({ length: 20 }, (_, index) => ({ at: thousandths(4.36 + index * 0.067), value: 1 + index % 2, ease: 'hold' })) } }])
  // With nothing between one and the next, and beside a leap of two moments, it does flash.
  const told = (segments: object[]) => cutsApart(made(segments), 0, 40).length
  assert.deepEqual([told([scene('b', 0, 5), scene('n', 5.03, 40)]), told([scene('b', 0, 5), scene('n', 5, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 40, keys: { zoom: [{ at: 5.02, value: 1 }, { at: 5.03, value: 2 }] } }])], [1, 1])
  // Three that are a moment apart each are told of once.
  assert.equal(cutsApart(made([scene('b', 0, 5), scene('n', 5, 40), { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 5.03 }, { id: 'd', row: 'camera', kind: 'close', start: 5.03, duration: 34.97 }, { id: 's', row: 'show', kind: 'on', start: 5.06, duration: 9 }]), 0, 40).length, 1)
})

test('a second figure\'s words are read as theirs, but not in a film made before', () => {
  const words = { text: '花は咲く', language: 'ja' as const, readings: { 花: 'はな', 咲: 'さ' } }
  const film = { ...made([{ id: 'l', row: 'caption', kind: 'line', text: '花は咲く', start: 1, duration: 3, who: 'c2' }, { id: 'v', row: 'sound', kind: 'voice', media: 'm1', start: 0, duration: 9, who: 'c2' }, ...[['は', 1.4], ['な', 1.6], ['わ', 1.8], ['さ', 3], ['く', 3.5]].map(([text, start], index) => ({ id: `m${index}`, row: 'mouth', kind: 'a', start, duration: 0.2, text, who: 'c2' }))], { others: [{ id: 'c2', figure, stand: { x: 0.5, y: 1, size: 1 }, words }] as never, media: { m1: { hash: 'b'.repeat(64), name: 'v', kind: 'sound', seconds: 9 } as never } }), letters: 'heard' as const }
  const starts = (film: Film) => lettersSung(film, film.segments.find(({ id }) => id === 'l')!).letters.map(({ start }) => thousandths(start))
  assert.deepEqual([starts(film)[2], starts({ ...film, letters: undefined })[2] === 3], [3, false])
})

test('words taken back leave the letters as they were, but not where others were put in since', () => {
  const { letters: _, ...before } = newFilm('f', '')
  const by = { source: 'agent' as const, name: 'A', id: 1 }
  const words = (text: string) => ({ text, language: 'ja' as const })
  const begun = () => { const store = new FilmStore({ ...before, figure, others: [{ id: 'c2', figure, stand: { x: 0.5, y: 1, size: 1 } }] } as never); store.perform([{ do: 'film', set: { words: words('a') } }], { by, label: 'words' }); return store }
  const alone = begun()
  alone.undoOwn(by)
  assert.deepEqual([alone.film.letters, alone.film.words], [undefined, undefined])
  const both = begun()
  both.perform([{ do: 'cast', who: 'c2', set: { words: words('b') } }], { by: { source: 'hand' }, label: 'words' })
  both.undoOwn(by)
  assert.deepEqual([both.film.letters, both.film.words, both.film.others![0].words?.text], ['heard', undefined, 'b'])
})
