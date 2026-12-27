import type { StudioHost } from '../host.ts'
import type { HearingTold } from './hearing.worker.ts'
import type { LineHeard } from './captions.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'
import { captionsAmong } from './captions.ts'
import { readFilm } from './document.ts'

/** A studio whose voice is heard to say `heard`. */
async function studio(text: string, language: 'ja' | 'zh' | 'en' = 'zh') {
  const films = new Map<string, Film>()
  const host = {
    films: async () => [...films.values()].map(({ id, name }) => ({ id, name, changed: 0, action: false })),
    readFilm: async (id: string) => structuredClone(films.get(id)),
    writeFilm: async (film: Film) => { films.set(film.id, structuredClone(film)) },
    figures: async () => [],
    readings: async (lines: string[]) => lines,
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const agent = new Agent(host, bench, () => ({ state: 'none' }) as never, () => {})
  const ask = async (tool: string, args: Record<string, unknown> = {}) => (await agent.answer({ client: 'claude-code', from: 3, tool, args } as never)) as { ok: boolean, data: Record<string, never> }
  await bench.create('f')
  bench.perform([{ do: 'film', set: { seconds: 60, words: { text, language } } }], 'words')
  const hear = (...lines: [number, number][]) => {
    const told = { id: 1, mouth: [], lines: lines.map(([start, end], line): LineHeard => ({ line, start, end })), phrases: [{ start: 1, end: 3, loud: 0 }] } as unknown as HearingTold
    ;(bench as unknown as { hearing: { hear: () => Promise<HearingTold> } }).hearing.hear = async () => told
  }
  const caps = () => bench.film!.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start).map(({ start, duration, text }) => [start, Math.round((start + duration) * 1000) / 1000, text])
  const idOf = (text: string) => bench.film!.segments.find(segment => segment.text === text)!.id
  return { bench, ask, hear, caps, idOf, films }
}

test('captions are made the first time and again, not once they were all taken out, and always when asked for', async () => {
  const { bench, hear, caps } = await studio('一\n二')
  hear([1, 2], [3, 4])
  assert.equal((await bench.fit({ whole: false, captions: false })).captions, 0)
  assert.deepEqual(caps(), [])
  assert.equal((await bench.fit({ whole: false })).captions, 2)
  hear([1, 2], [5, 6])
  await bench.fit({ whole: true })
  assert.deepEqual(caps(), [[0.9, 2.4, '一'], [4.9, 6.4, '二']])
  bench.perform(bench.film!.segments.filter(({ row }) => row === 'caption').map(({ id }) => ({ do: 'remove', id })), 'remove')
  assert.equal(bench.film!.captions!.out, true)
  await bench.fit({ whole: false })
  assert.deepEqual(caps(), [])
  await bench.fit({ whole: false, mouth: false, captions: true })
  assert.equal(caps().length, 2)
  assert.equal(bench.film!.captions!.out, undefined)
})

test('how they look can be set before there are any', async () => {
  const { bench, ask, hear, caps } = await studio('空')
  hear([1, 2])
  const { data } = await ask('get_project')
  const set = await ask('edit_timeline', { base_rev: data.rev, label: 'look', steps: [{ do: 'film', set: { captions: { size: 0.08 } } }] })
  const fitted = await ask('fit_mouth', { base_rev: set.data.rev })
  assert.deepEqual([fitted.data.captions, caps().length, bench.film!.captions!.size], [1, 1, 0.08])
})

test('one changed by hand is kept, its line is not there twice, and the one beside it gives way but is not lost', async () => {
  const { bench, hear, caps, idOf } = await studio('一\n二\n三')
  hear([1, 2], [2.5, 4], [5, 6])
  await bench.fit({ whole: false })
  bench.perform([{ do: 'change', id: idOf('一'), set: { text: '一！' } }], 'caption')
  hear([1, 2], [2.48, 4], [5, 6])
  assert.equal((await bench.fit({ whole: false })).captions, 3)
  assert.deepEqual(caps(), [[0.9, 2.4, '一！'], [2.4, 4.4, '二'], [4.9, 6.4, '三']])
  // Made short, its line does not fill what it left.
  bench.perform([{ do: 'change', id: idOf('三'), set: { duration: 0.3 } }], 'caption')
  // Cut in two, both halves are of the one line.
  bench.perform([{ do: 'split', id: idOf('二'), at: 3 }], 'split')
  await bench.fit({ whole: false })
  assert.deepEqual(caps().map(([, , text]) => text), ['一！', '二', '二', '三'])
  assert.deepEqual(caps().at(-1), [4.9, 5.2, '三'])
})

test('made again for a part, the lines of that part are there once, wherever they are heard now', async () => {
  for (const [second, third] of [[[2.8, 4.5], [6, 8]], [[3.6, 4.6], [4.8, 8]], [[5.3, 5.9], [6, 8]]] as [number, number][][]) {
    const { bench, hear, caps } = await studio('一\n二\n三')
    hear([1, 2.3], [3.5, 5], [6, 8])
    await bench.fit({ whole: false })
    hear([1, 2.3], second, third)
    await bench.fit({ whole: false, from: 3, to: 5 })
    const there = caps() as [number, number, string][]
    assert.deepEqual(there.map(([, , text]) => text), ['一', '二', '三'])
    assert.equal(there[2][0], 5.9)
    for (const [index, [start]] of there.entries()) if (index > 0) assert.ok(start >= there[index - 1][1])
  }
})

test('of a line said again and again, the one that was changed is the nearest', () => {
  const line = (start: number, more = {}) => ({ row: 'caption' as const, kind: 'line', start, duration: 2, text: 'ラララ', ...more })
  const there = [{ ...line(10.2), id: 's1', amount: 1, source: 'hand' as const, locked: true, text: 'ららら', of: { text: 'ラララ', start: 10 } }]
  assert.deepEqual(captionsAmong([line(0), line(10), line(20)], there).map(({ start }) => start), [0, 20])
  // Dragged past the next, it is still the first; and all heard later are told apart by their turn.
  const three = (first: object) => [{ ...there[0], start: 21, of: { text: 'ラララ', start: 0 }, ...first }, ...[10, 20].map((start, index) => ({ ...line(start), id: `a${index}`, amount: 1, source: 'auto' as const }))]
  assert.deepEqual(captionsAmong([line(0), line(10), line(30)], three({})).map(({ start }) => start), [10, 30])
  assert.deepEqual(captionsAmong([line(7), line(17), line(27)], three({ start: 0 })).map(({ start }) => start), [17, 27])
  // One put in over the middle of a long line takes nothing from it.
  assert.equal(captionsAmong([{ ...line(0), duration: 6 }], [{ ...there[0], start: 2, duration: 1, of: undefined }])[0].duration, 6)
})

test('the words put right since, its caption is made again for a part, and one put right as well is not there twice', async () => {
  const { bench, hear, caps, idOf } = await studio('一\n二\n三')
  hear([1, 2], [3.5, 5], [7, 8])
  await bench.fit({ whole: false })
  bench.perform([{ do: 'film', set: { words: { text: '一\n二改\n三', language: 'zh' } } }], 'words')
  hear([1, 2], [2.8, 5], [7, 8])
  assert.equal((await bench.fit({ whole: false, from: 3, to: 5.5 })).captions, 3)
  assert.deepEqual(caps().map(([, , text]) => text), ['一', '二改', '三'])
  bench.perform([{ do: 'change', id: idOf('三'), set: { text: '三改', duration: 0.5 } }], 'caption')
  bench.perform([{ do: 'film', set: { words: { text: '一\n二改\n三改', language: 'zh' } } }], 'words')
  await bench.fit({ whole: false })
  assert.deepEqual(caps().map(([, , text]) => text), ['一', '二改', '三改'])
})

test('one put in and taken out before there are words does not keep the captions away', async () => {
  const { bench, hear, caps } = await studio('')
  bench.perform([{ do: 'film', set: { words: null } }], 'words')
  bench.perform([{ do: 'remove', id: bench.addCaption('x') }], 'remove')
  bench.perform([{ do: 'film', set: { words: { text: '一', language: 'zh' } } }], 'words')
  hear([1, 2])
  await bench.fit({ whole: false })
  assert.equal(caps().length, 1)
})

test('a line that is a whole paragraph is several captions, and the mouth is not lost for it', async () => {
  const said = 'I went to the sea with you that day, and we talked until it was dark. '.repeat(12).trim()
  const { bench, hear, caps } = await studio(said, 'en')
  hear([0.1, 50])
  const { captions } = await bench.fit({ whole: true })
  const there = caps() as [number, number, string][]
  assert.ok(captions > 3 && there.every(([start, end, text]) => text.length <= 160 && end > start))
  assert.equal(there.map(([, , text]) => text).join(' '), said)
  assert.deepEqual([there[0][0], there.at(-1)![1]], [0, 50.4])
  assert.ok(there.every(([start], index) => index === 0 || Math.abs(start - there[index - 1][1]) < 0.002))
})

test('words with times need no voice: each stays till the next, and one that cannot be read is there too', async () => {
  const { bench, caps } = await studio('[00:05]さよなら\n[00:15]またね\n[00:18]안녕', 'ja')
  assert.equal((await bench.fit({ whole: false })).captions, 3)
  assert.deepEqual(caps(), [[5, 13, 'さよなら'], [15, 18, 'またね'], [18, 26, '안녕']])
})

test('an AI that undoes what it did leaves the captions of others seen, now and when the film is opened again', async () => {
  const { bench, ask, films, caps } = await studio('一')
  const { data } = await ask('get_project')
  await ask('edit_timeline', { base_rev: data.rev, label: 'x', steps: [{ do: 'add', segment: { row: 'caption', kind: 'line', start: 0, duration: 2, text: 'its' } }] })
  bench.time = 4
  bench.addCaption('mine')
  assert.equal((await ask('undo')).ok, true)
  assert.deepEqual(caps().map(([, , text]) => text), ['mine'])
  assert.deepEqual([bench.film!.version, bench.film!.captions?.size], [21, 0.06])
  await bench.write()
  const kept = readFilm(structuredClone([...films.values()][0]))!.film
  assert.deepEqual([kept.version, kept.captions?.size, kept.segments.length], [21, 0.06, 1])
  const without = { ...kept, version: 1, captions: undefined }
  assert.deepEqual([readFilm(JSON.parse(JSON.stringify(without)))!.film.captions?.size, readFilm(JSON.parse(JSON.stringify(without)))!.film.version], [0.06, 2])
})

test('one who joins once the shots are laid out has near shots of their own with their draft; shots set by hand stay', async () => {
  const { bench, hear } = await studio('あ', 'ja')
  const run = { size: { width: 600, height: 800 }, face: { x: 230, y: 160, width: 140, height: 150 } }
  const her = { run, gestures: { L: [], R: [] }, without: [] }
  bench.member = () => her as never
  hear([1, 2])
  const hearing = (bench as unknown as { hearing: { hear: () => Promise<HearingTold> } }).hearing
  const told = { id: 1, mouth: Array.from({ length: 50 }, (_, at) => ({ row: 'mouth', kind: 'a', start: at + 1, duration: 0.9, amount: 1 })), lines: [], phrases: Array.from({ length: 14 }, (_, at) => ({ start: 1 + at * 4, end: 4 + at * 4, loud: -20 + at % 3 * 5 })) } as unknown as HearingTold
  hearing.hear = async () => structuredClone(told)
  const figure = (name: string) => ({ key: name, package: name, name })
  bench.perform([{ do: 'film', set: { figure: figure('one'), stand: { x: 0.3, y: 1.14, size: 1.1 } } }], 'figure')
  await bench.fit({ whole: true, captions: false })
  const near = () => bench.film!.segments.filter(({ row, kind }) => row === 'camera' && kind !== 'whole')
  assert.ok(near().length > 4)
  assert.ok(near().every(({ who }) => who === undefined))
  const [mine] = near()
  bench.perform([{ do: 'change', id: mine.id, set: { zoom: 2 } }, { do: 'join', id: 'c2', figure: figure('two'), stand: { x: 0.7, y: 1.14, size: 1.1 } } as never], 'join')
  // A draft asked for without shots leaves them.
  await bench.fit({ whole: true, captions: false, shots: false, who: 'c2' })
  assert.ok(near().every(({ who }) => who === undefined))
  bench.state.store!.undo()
  await bench.fit({ whole: true, captions: false, who: 'c2' })
  assert.deepEqual(bench.film!.segments.find(({ id }) => id === mine.id)?.who, undefined)
  const [one, two] = [undefined, 'c2'].map(who => near().filter(shot => shot.who === who).length)
  assert.ok(one > 1 && two > 1 && Math.abs(one - two) < 4, `${one} ${two}`)
  // Set so by the user, a new draft of c2 leaves the shots as they are.
  const before = near().map(({ id }) => id)
  await bench.fit({ whole: true, captions: false, who: 'c2' })
  assert.deepEqual(near().map(({ id }) => id), before)
})
