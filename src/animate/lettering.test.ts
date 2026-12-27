import type { Film, Segment } from './document.ts'
import type { StudioHost } from '../host.ts'
import type { Context } from './backdrops.ts'
import assert from 'node:assert/strict'
import { compose } from './compose.ts'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { done } from './commands.ts'
import { usualCaptions, LETTERING_SINCE, newFilm, readFilm, usualLettering, VERSION } from './document.ts'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'
import { letteringOver } from './checking.ts'
import { BOARDS, CLEAR, cutsOf, DOWNWARDS, drawLettering, letteringFor, linesFor, planOf, roomBeside, stylesThere, styleOf } from './lettering.ts'
import { LAYOUT_NAMES, STYLE_NAMES } from './letteringNames.ts'
import { middleOf, stretchesOf, tonesFor, tonesOf, wantsTones } from './tones.ts'
import type { Backdrops } from './backdrops.ts'

const caption = (id: string, start: number, duration: number, text: string, more: Partial<Segment> = {}): Segment => ({ id, row: 'caption', kind: 'line', start, duration, amount: 1, source: 'hand', text, ...more })
const film = (more: Partial<Film> = {}): Film => ({ ...newFilm('f', 'f'), seconds: 12, segments: [caption('a', 2, 2, '夜明けの\n色を覚えてる'), caption('b', 4.5, 2, '透明なまま', { under: 'clear', strong: true }), caption('c', 9, 1, 'stay')], ...more })

test('the lines are the captions in their order, with only what is behind them where there are none for long', () => {
  const { lines, of } = linesFor(film())
  assert.deepEqual(lines.map(({ text, lrc, interlude, secs }) => [text, lrc, interlude ? secs : null]), [['', 0, 2], ['夜明けの色を覚えてる', 2, null], ['透明なまま', 4.5, null], ['', 6.5, 2.5], ['stay', 9, null], ['', 10, 2]])
  assert.deepEqual(of.map(segment => segment?.id ?? null), [null, 'a', 'b', null, 'c', null])
  assert.deepEqual(lines[1].manual, ['夜明けの', '色を覚えてる'])
  assert.deepEqual([lines[2].note, lines[2].impact], ['clear', true])
})

test('the lines go where she is not', () => {
  const at = (x: number, frame: [number, number] = [1920, 1080], stand = {}) => roomBeside({ segments: [], seconds: 10, stand: { x, y: 1, size: 0.96, ...stand } }, frame)!
  assert.deepEqual(at(0.5).map(({ side }) => side), ['left', 'right'])
  const [upper, lower] = at(0.25)
  assert.ok(upper.x > 0.25 * 1920 && lower.x === upper.x && upper.y + upper.h <= lower.y)
  assert.equal(at(0.8)[0].x, 0)
  // Tall: her face is free, and what is over her is used when there is room.
  assert.ok(at(0.5, [1080, 1920]).every(({ y, h }) => y >= 0.4 * 1920 && y + h <= 1920))
  assert.equal(at(0.5, [1080, 1920], { size: 0.7 })[0].y, 0)
  // Seen near she is in the middle, wherever she stands.
  const near = roomBeside({ segments: [{ ...caption('s', 0, 9, ''), row: 'camera', kind: 'bust' }], seconds: 10, stand: { x: 0.2, y: 1, size: 0.96 } }, [1920, 1080])!
  assert.deepEqual(near.map(({ side }) => side), ['left', 'right'])
})

test('lettering is put on, changed in part and taken off; a film with it is of the version that has it', () => {
  const on = done(film(), [{ do: 'film', set: { lettering: { direction: 'wa' } } }], 'hand')
  assert.deepEqual(on.lettering, { ...usualLettering, direction: 'wa' })
  assert.equal(on.version, LETTERING_SINCE)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(on)))!.film.lettering, on.lettering)
  const more = done(on, [{ do: 'film', set: { lettering: { take: 5 } } }], 'hand')
  assert.deepEqual(more.lettering, { ...usualLettering, direction: 'wa', take: 5 })
  assert.equal(done(more, [{ do: 'film', set: { lettering: null } }], 'hand').lettering, undefined)
  assert.throws(() => done(on, [{ do: 'film', set: { lettering: { much: 3 } } }], 'hand'))
  // The shell, which keeps the films, refuses one that is newer than it knows.
  assert.equal(/const VERSION: u64 = (\d+);/.exec(readFileSync(new URL('../../src-tauri/src/animations.rs', import.meta.url), 'utf8'))?.[1], String(VERSION))
})

const AWAY = '(taken away)'
/** All that is written: the engine keeps its canvases from one test to the next. */
const written: string[] = []
/** With as much of a page as the engine asks for; `written` has what is written on it. */
async function onPage(run: (page: Context, written: string[]) => Promise<void> | void) {
  written.length = 0
  const context = (canvas: object): object => new Proxy({ canvas, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) }, {
    get: (had, name) => {
      if (name in had) return had[name as 'canvas']
      if (name === 'measureText') return (text: string) => ({ width: 50 * text.length, actualBoundingBoxAscent: 40, actualBoundingBoxDescent: 10, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 50 * text.length })
      if (name === 'createImageData' || name === 'getImageData') return (...at: number[]) => { const [width, height] = at.slice(-2); return { width, height, data: new Uint8ClampedArray(4 * width * height) } }
      return (...all: unknown[]) => { if (name === 'fillText' || name === 'strokeText') written.push(String(all[0])); if (name === 'fillRect' && (had as { globalCompositeOperation?: string }).globalCompositeOperation === 'destination-out') written.push(AWAY); return { addColorStop() {}, setTransform() {} } }
    },
    set: (had, name, value) => Reflect.set(had, name, value),
    // Some effects ask for the usual ways to draw.
    getPrototypeOf: () => ({ fillRect() {}, clearRect() {}, drawImage() {}, fill() {}, stroke() {} }),
  })
  const canvas = () => { const made = { width: 2, height: 2, style: {}, getContext: () => own }; const own = context(made); return made }
  class Path2D { moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} addPath() {} quadraticCurveTo() {} bezierCurveTo() {} ellipse() {} arcTo() {} }
  // What one of its parts cannot draw it leaves out, and says so there.
  const { warn, error } = console
  const said: unknown[] = []
  const say = (...what: unknown[]) => { said.push(what) }
  const globals = globalThis as Record<string, unknown>
  Object.assign(console, { warn: say, error: say })
  Object.assign(globals, { window: globalThis, Path2D, document: { createElement: canvas, head: { append: say, appendChild: say } } })
  try {
    await letteringFor({ lettering: usualLettering })
    await run(context({ width: 320, height: 180 }) as Context, written)
    assert.deepEqual(said, [])
  } finally {
    Object.assign(console, { warn, error })
    for (const name of ['document', 'window', 'Path2D']) delete globals[name]
  }
}
const lettered = (lettering: Partial<Film['lettering'] & object> = {}, more: Partial<Film> = {}): Film => film({ lettering: { ...usualLettering, ...lettering }, ...more })
const TAKES = Array.from({ length: 30 }, (_, index) => index + 1)

test('the engine has every style and layout that is named, draws at every place, and gives the same design for the same number', () => onPage(async (page) => {
  assert.deepEqual(stylesThere().map(({ key }) => key).filter(key => !STYLE_NAMES[key]), [])
  assert.deepEqual(Object.keys(STYLE_NAMES).filter(key => !stylesThere().some(style => style.key === key)), [])
  const { default: engine } = await import('../../vendor/jizura/engine.js') as unknown as { default: { LAYOUTS: Record<string, object> } }
  assert.deepEqual(Object.keys(LAYOUT_NAMES).filter(key => !(key in engine.LAYOUTS)), [])
  // (Its sources can be read here, not in the app, where they are made small.)
  assert.deepEqual(Object.keys(engine.LAYOUTS).filter(key => Object.values(engine.LAYOUTS[key]).some(part => typeof part === 'function' && /vertical: ?true/.test(String(part)))).sort(), [...DOWNWARDS].sort())
  assert.equal(styleOf(lettered({ style: 'sakura' }))!.key, 'sakura')
  // Of a later version, or no name at all: the design's own.
  for (const name of ['later', 'constructor']) assert.equal(styleOf(lettered({ style: name }, { segments: [caption('a', 2, 2, '夜明け', { layout: name })] }))!.key, styleOf(lettered())!.key)
  assert.deepEqual(planOf(lettered({ take: 7 })), planOf(structuredClone(lettered({ take: 7 }))))
  assert.ok(new Set(TAKES.map(take => styleOf(lettered({ take }))!.key)).size > 3)
  for (const place of ['sides', 'behind', 'front'] as const) for (const pass of ['all', 'ground', 'back', 'front'] as const) for (const time of [0, 2.5, 5, 9.5, 12]) drawLettering(page, lettered({ place }), time, pass)
}))

test('words that turn into the next ones are there when the ground was drawn first', () => onPage((page, written) => {
  let seen = 0
  for (const take of TAKES) for (const place of ['sides', 'front'] as const) {
    const film = lettered({ take, place })
    const cut = planOf(film)!.cuts.find(({ morph }) => morph)
    if (!cut) continue
    const time = cut.start + cut.morph!.dur / 2
    drawLettering(page, film, time, 'ground')
    written.length = 0
    drawLettering(page, film, time, 'front')
    assert.ok(written.length > 0, `take ${take}, ${place}`)
    seen++
  }
  assert.ok(seen > 5)
}))

test('a caption is there as long as it is said to be, and comes and goes soon enough to be read, at both sides', () => onPage(() => {
  for (const take of TAKES) for (const segments of [[caption('a', 4, 8, 'stay')], [caption('a', 1, 8, 'stay with me'), caption('b', 9.2, 2.8, '透明なままじゃ終われない')]]) {
    const { cuts, lines } = planOf(lettered({ take }, { segments }))!
    assert.deepEqual(cuts.map(({ index }) => index), cuts.map((_, index) => index))
    for (const { index, end } of lines.filter(({ interlude }) => !interlude)) {
      const own = cuts.filter(({ line }) => line === index)
      assert.ok(own.every(({ layout }) => layout !== 'interlude'))
      assert.ok(Math.abs(own.at(-1)!.end - end) < 1e-6 && own.at(-1)!.end >= Math.min(12, segments.at(-1)!.start - 0.3))
      for (const cut of own.flatMap(each => (each.companion ? [each, each.companion] : [each]))) {
        assert.ok(Math.abs(cut.dur - (cut.end - cut.start)) < 1e-6)
        assert.ok(cut.inDur <= Math.max(0.12, cut.dur * 0.3) + 1e-9 && cut.outDur <= cut.dur * 0.2 + 1e-9)
      }
    }
  }
}))

test('the design goes by the beats once they are found, and by the colours chosen in all of its cuts', () => onPage(() => {
  const before = lettered()
  const beats = Array.from({ length: 24 }, (_, index) => index * 0.5 + 0.13)
  const segments = [...before.segments, { id: 'm', row: 'sound', kind: 'backing', media: 'm', start: 0, duration: 12, amount: 1, source: 'hand' } as Segment]
  const with_ = (more: object): Film => ({ ...before, segments, media: { m: { kind: 'sound', name: 'm', file: 'm', seconds: 12, ...more } } as unknown as Film['media'] })
  assert.deepEqual(planOf(with_({}))!.beats, [])
  assert.deepEqual(planOf(with_({ beats: { at: beats, first: 0, bar: 4, loud: [] } }))!.beats, beats.filter(at => at < 12))
  // Of a film too short for anything, too.
  assert.deepEqual(planOf(lettered({}, { segments: [], seconds: 0.04 }))!.lines, [])
  const colours = { ground: '#112233', text: '#ffffff', accent: '#ff0000' }
  for (const take of TAKES) assert.ok(planOf(lettered({ take, place: 'behind', colours }))!.style.schemes.every(({ bg, fg }) => bg.toLowerCase() === '#112233' && fg.toLowerCase() === '#ffffff'))
}))

test('the words of a cut are gone where the next one has come, with nothing under them to cover them', () => onPage((page, written) => {
  const film = TAKES.map(take => lettered({ take, place: 'front' })).find(film => planOf(film)!.cuts.some(({ trans }) => trans === 'wipe' || trans === 'clockWipe' || trans === 'blinds'))!
  const { start } = planOf(film)!.cuts.find(({ trans }) => trans === 'wipe' || trans === 'clockWipe' || trans === 'blinds')!
  written.length = 0
  drawLettering(page, film, start + 0.1, 'ground')
  assert.ok(!written.includes(AWAY))
  drawLettering(page, film, start + 0.1, 'front')
  assert.ok(written.includes(AWAY))
}))

test('before her, neither a cut nor a board covers her', () => onPage(async () => {
  const { default: engine } = await import('../../vendor/jizura/engine.js') as unknown as { default: { TRANS: object, LAYOUTS: object } }
  assert.deepEqual(CLEAR.filter(name => !(name in engine.TRANS)), [])
  assert.deepEqual(BOARDS.filter(name => !(name in engine.LAYOUTS)), [])
  const ways = (place: 'sides' | 'behind' | 'front') => TAKES.flatMap(take => planOf(lettered({ take, place }))!.cuts.flatMap(({ trans }) => trans ?? []))
  for (const place of ['sides', 'front'] as const) {
    assert.ok(ways(place).length > 0)
    assert.deepEqual(ways(place).filter(name => !CLEAR.includes(name)), [])
  }
  // Nor is she behind a board, unless the user chose one.
  const cuts = (place: 'behind' | 'front') => TAKES.flatMap(take => planOf(lettered({ take, place }))!.cuts.map(({ layout }) => layout))
  assert.ok(cuts('behind').some(name => BOARDS.includes(name)))
  assert.deepEqual(cuts('front').filter(name => BOARDS.includes(name)), [])
  assert.ok(ways('behind').some(name => !CLEAR.includes(name)))
  // Every word of it is under her face, in a frame of either shape, and the ground fills all of the frame.
  for (const [width, height] of [[1920, 1080], [1080, 1920]]) {
    const plan = planOf(lettered({ place: 'front' }, { frame: { ...film().frame, width, height } }))!
    assert.deepEqual([plan.W, plan.H], [width, height])
    assert.ok(plan.cuts.every(({ zone }) => zone && zone.y > 0.4 * height && zone.y + zone.h === height && zone.w === width))
  }
}))

test('a caption made into two leaves nearly all others their design', () => onPage(() => {
  const song = ['夜明けの色を覚えてる', 'ほどけた声が遠くで鳴った', 'まだ間に合うかな', '透明なままじゃ終われない', 'となりでいま生きている', '机の上でも手のひらでも', 'きみのそばで揺れていたい'].map((text, index) => caption(`s${index}`, 1 + index * 3, 2.9, text))
  const layouts = (film: Film) => new Map([...cutsOf(film)].map(([id, cuts]) => [id, cuts.map(({ pattern }) => pattern).join()]))
  let [same, all] = [0, 0]
  for (const take of TAKES) {
    const [before, after] = [song, song.toSpliced(3, 1, { ...song[3], duration: 1.4, text: '透明なままじゃ' }, caption('s9', song[3].start + 1.5, 1.4, '終われない'))].map(segments => layouts(lettered({ take, place: 'behind' }, { seconds: 24, segments })))
    for (const [id, layout] of before) {
      if (id === 's3') continue
      all += 1
      if (after.get(id) === layout) same += 1
    }
  }
  assert.ok(same > 0.8 * all, `${same} of ${all}`)
}))

test('captions made again keep their design, and what is drawn is not of an older film', () => onPage(() => {
  const texts = ['夜明けの色を覚えてる', 'ほどけた声が遠くで鳴った', 'まだ間に合うかな', '透明なままじゃ終われない']
  const made = (texts: string[], off = 0) => texts.map((text, index) => { const { id: _, source: __, ...asked } = caption('x', 1 + index * 3 + off, 2.9, text); return asked })
  const redo = (film: Film, texts: string[], off?: number) => done(film, [{ do: 'redo', rows: ['caption'], segments: made(texts, off), all: true }], 'auto')
  const first = redo(lettered({ take: 5 }, { seconds: 14, segments: [] }), texts)
  const ids = (film: Film) => film.segments.map(({ id }) => id)
  const again = redo(first, texts, 0.1)
  assert.deepEqual(ids(again), ids(first))
  assert.deepEqual([...cutsOf(again).values()].flat().map(({ pattern }) => pattern), [...cutsOf(first).values()].flat().map(({ pattern }) => pattern))
  // One left out: the others are theirs still.
  assert.deepEqual(ids(redo(again, texts.slice(1), 3)), ids(first).slice(1))
  // All of them later by more than half a line, and one put otherwise.
  assert.deepEqual(ids(redo(first, texts, 1.8)), ids(first))
  assert.deepEqual(ids(redo(first, ['夜明けの色を覚えている', ...texts.slice(1)])), ids(first))
  // The same words at the same times, but others' ones.
  const others = { ...first, segments: first.segments.map(segment => ({ ...segment, id: `${segment.id}x` })) }
  assert.notDeepEqual(planOf(others), planOf(first))
}))

test('an agent is told what became of each caption, and where the letters are over her face', () => onPage(() => {
  const told = cutsOf(lettered({}))
  assert.deepEqual([...told.keys()], ['a', 'b', 'c'])
  // Beside her a line is parted where the user broke it.
  assert.deepEqual(told.get('a')!.map(({ words }) => words), [['夜明けの', '色を覚えてる']])
  assert.ok([...told.values()].flat().every(({ from, to, pattern }) => to > from && pattern))
  assert.deepEqual(cutsOf(film()).size, 0)
  const over = letteringOver(film(), 0, 12, time => (time > 2.5 && time < 3 ? 0.3 : 0))
  assert.deepEqual(over.map(({ what, segments }) => [what, segments]), [['lettering_on_face', ['a']]])
  assert.deepEqual(letteringOver(film(), 0, 12, time => (time > 2.5 && time < 2.7 ? 0.3 : 0)), [])
}))

test('an agent looks at several designs beside each other, and the film stays as it is', () => onPage(async () => {
  const films = new Map<string, Film>()
  const host = { films: async () => [], readFilm: async (id: string) => structuredClone(films.get(id)), writeFilm: async (film: Film) => { films.set(film.id, structuredClone(film)) }, figures: async () => [] } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const agent = new Agent(host, bench, () => ({ state: 'none' }) as never, () => {})
  const seen: Film[][] = []
  ;(agent as unknown as { looker: object }).looker = { look: async (_: Bench, { tries }: { tries: Film[] }) => { seen.push(tries); return { image: { type: 'image/jpeg', data: '' }, moments: [] } } }
  const ask = async (tool: string, args: object) => (await agent.answer({ client: 'x', from: 1, tool, args } as never)) as { ok: boolean, data: Record<string, never> & { tries: { design: { style: string }, cuts: { segment: string }[] }[] } }
  await bench.create('f')
  bench.perform([{ do: 'film', set: { seconds: 12 } }], 'length')
  const { data } = await ask('get_project', {})
  const put = await ask('edit_timeline', { base_rev: data.rev, label: 'x', steps: [{ do: 'add', segment: { row: 'caption', kind: 'line', start: 2, duration: 2, text: '夜明けの色を覚えてる' } }] })
  const [{ id }] = bench.film!.segments
  const before = structuredClone(bench.film)

  const told = await ask('look', { at: [3], tries: [{ lettering: { take: 1 } }, { lettering: { take: 2, direction: 'wa' }, id, strong: true }] })
  assert.ok(told.ok)
  assert.deepEqual(told.data.tries.map(({ design, cuts }) => [typeof design.style, cuts[0].segment]), [['string', id], ['string', id]])
  assert.deepEqual(seen[0].map(film => [film.lettering!.take, film.lettering!.direction, film.segments[0].strong]), [[1, 'free', undefined], [2, 'wa', true]])
  // Nothing to try, nothing lettering has, no such caption, plain captions, a caption's own without which, no such layout, or more pictures than a sheet has.
  for (const wrong of [{ tries: [{}] }, { tries: [{ lettering: { size: 2 } }] }, { tries: [{ lettering: {}, id: 'none', take: 1 }] }, { tries: [{ id, take: 1 }] }, { tries: [{ lettering: {}, take: 9 }] }, { tries: [{ lettering: {}, id, layout: 'nosuch' }] }, { at: [1, 2, 3], tries: Array(9).fill({ lettering: {} }) }]) assert.equal((await ask('look', { at: [3], ...wrong })).ok, false)
  assert.equal(seen.length, 1)
  assert.deepEqual(bench.film, before)

  // Turned on, the design and the caption's cuts are told.
  const on = await ask('edit_timeline', { base_rev: put.data.rev, label: 'x', steps: [{ do: 'film', set: { lettering: {} } }] }) as unknown as { data: { film: { design: { style: string } } } }
  assert.equal(on.data.film.design.style, styleOf(bench.film!)!.key)
  const { data: { segments } } = await ask('get_project', { rows: ['caption'] }) as unknown as { data: { segments: { cuts: object[] }[] } }
  assert.deepEqual(segments[0].cuts, cutsOf(bench.film!).get(id))
}))

test('nothing written downwards goes where the room is low, or where she is', () => onPage(() => {
  for (const place of ['behind', 'front'] as const) for (const take of TAKES) assert.ok(!planOf(lettered({ take, place }))!.cuts.some(({ layout }) => DOWNWARDS.includes(layout)))
  for (const take of TAKES) assert.deepEqual(planOf(lettered({ take }, { frame: { ...film().frame, width: 1080, height: 1920 } }))!.cuts.map(({ layout }) => layout).filter(layout => DOWNWARDS.includes(layout)), [])
}))

test('where a scene shows the words itself, neither the lettering nor the captions do', () => onPage((page, written) => {
  const film = lettered({}, { segments: [caption('a', 0, 4, '夜明け')], captions: usualCaptions(newFilm('f', '').frame) })
  const told = (says: boolean, lettering: Film['lettering']) => {
    written.length = 0
    compose(page, { ...film, lettering }, 2, null, { still: () => null, says: () => says })
    return written.length > 0
  }
  assert.deepEqual([told(false, film.lettering), told(true, film.lettering), told(false, undefined), told(true, undefined)], [true, false, true, false])
}))

const picture = (id: string, start: number, duration: number, more: Partial<Segment> = {}): Segment => ({ id, row: 'backdrop', kind: 'picture', start, duration, amount: 1, source: 'hand', media: id, ...more })
const video = (id: string, start: number, duration: number, more: Partial<Segment> = {}): Segment => picture(id, start, duration, { kind: 'video', ...more })
const shown = (grounds: Segment[], lettering: Partial<Film['lettering'] & object> = {}): Film => {
  const plain = lettered(lettering)
  return { ...plain, media: Object.fromEntries(grounds.map(({ media, kind }) => [media!, { hash: media!, ext: 'png', name: media!, kind, bytes: 1 }])) as Film['media'], segments: [...plain.segments, ...grounds] }
}
type Light = number | ((time: number) => number)
/** Looks at `film` where what is on it is as light as `lights` says, 0 to 255, by its media; one that is not named is not there. Gives the times it was looked at. */
async function looked(film: Film, lights: Record<string, Light>, how?: Parameters<typeof tonesFor>[2], onReady = (_: Film): void | Promise<void> => {}): Promise<number[]> {
  const [times, had] = [[] as number[], globalThis.OffscreenCanvas]
  let [light, now] = [0, 0]
  const context = new Proxy({} as Record<string, unknown>, { get: (own, name) => own[name as string] ?? (name === 'canvas' ? { width: 4, height: 2 } : name === 'getImageData' ? () => ({ data: new Uint8ClampedArray(32).fill(light) }) : () => {}) })
  globalThis.OffscreenCanvas = class { getContext() { return context } } as never
  const drawn = (media: string) => { const own = lights[media]; light = typeof own === 'function' ? own(now) : own }
  const backdrops = { ready: async (film: Film, time: number) => { times.push(Math.round(time * 1000) / 1000); now = time; await onReady(film) }, still: ({ media }: Segment) => (media! in lights ? { width: 4, height: 2, draw: () => { drawn(media!) } } : null), says: () => false, ask: () => true, mask: () => null }
  try { await tonesFor(film, backdrops as unknown as Backdrops, how) } finally { globalThis.OffscreenCanvas = had }
  return times
}
const contrast = async () => (await import('../../vendor/jizura/engine.js') as unknown as { default: { contrast: (one: string, other: string) => number } }).default.contrast
const grey = (light: number) => `#${light.toString(16).padStart(2, '0').repeat(3)}`
/** The colours of a cut at a time. */
const coloursAt = (film: Film, index: number, time?: number) => { const { cuts, style: { schemes } } = planOf(film, time)!; return schemes[cuts[index].scheme % schemes.length] }

test('a stretch goes from one change of what is under the words to the next, where a backdrop covers the ground', () => {
  const at = (grounds: Segment[], lettering = {}) => stretchesOf(shown(grounds, lettering)).map(({ from, to, looks }) => [from, to, looks])
  assert.deepEqual(at([picture('a', 0, 6), picture('b', 6, 20)]), [[0, 6, 1], [6, 12, 1]])
  assert.deepEqual(at([picture('a', 0, 10), picture('b', 4, 2, { layer: 1 })]), [[0, 4, 1], [4, 6, 1], [6, 10, 1]])
  assert.deepEqual(at([picture('a', 2, 4, { blend: 'screen' }), picture('c', 8, 2, { mask: 'figures' })]), [])
  // What may change is looked at again and again.
  assert.deepEqual(at([video('a', 0, 4), picture('b', 4, 2, { fadeOut: 1 })]), [[0, 4, 8], [4, 6, 4]])
  // What is before her is under the words too, but where they are behind her.
  assert.deepEqual(at([picture('a', 0, 6), picture('b', 2, 1, { row: 'front' })]), [[0, 2, 1], [2, 3, 1], [3, 6, 1]])
  assert.deepEqual(at([picture('a', 0, 6), picture('b', 2, 1, { row: 'front' })], { place: 'behind' }), [[0, 6, 1]])
  assert.deepEqual(at([]), [])
  // Sums that are a hair off leave nothing between them.
  assert.ok(0.1 + 1.1 !== 1.2)
  assert.deepEqual(at([picture('a', 0.1, 1.1), picture('b', 1.2, 2)]), [[0.1, 1.2, 1], [1.2, 3.2, 1]])
})

test('the tone is that of the middle: a small sun does not make a night light', () => {
  const night = new Uint8ClampedArray(400).fill(20)
  night.fill(255, 0, 120)
  assert.equal(middleOf(night), '#141414')
})

test('what is behind the words is looked at once, at the same moments whatever is looked at', async () => {
  const film = shown([video('dark1', 0, 2), picture('gone', 10, 2)])
  assert.ok(wantsTones(film))
  assert.deepEqual(await looked(film, { dark1: time => (time < 1 ? 10 : 200) }), [0.25, 0.75, 1.25, 0.813, 0.875, 0.938, 1, 1.75, 11])
  const tones = [[0, 0.5, '#0a0a0a'], [0.5, 1, '#0a0a0a'], [1, 1.5, '#c8c8c8'], [1.5, 2, '#c8c8c8']]
  const told = (film: Film) => tonesOf(film).map(({ from, to, colour }) => [from, to, colour])
  assert.deepEqual(told(film), tones)
  // What could not be seen is not tried with each change, but for a file.
  assert.ok(!wantsTones(film))
  assert.deepEqual([await looked(film, {}), await looked(film, {}, { again: true })], [[], [11]])
  assert.deepEqual(told(structuredClone(film)), tones)
  // Of its length, its size, its picture and its hearing another: looked at anew.
  const changed = (more: Partial<Film>) => wantsTones({ ...film, ...more })
  assert.ok(changed({ seconds: 1.5 }) && changed({ frame: { ...film.frame, width: 500 } }) && changed({ media: { ...film.media, dark1: { ...film.media.dark1, hash: 'other' } } }))
  assert.ok(changed({ segments: film.segments.map(segment => (segment.id === 'dark1' ? { ...segment, into: 3 } : segment)) }))
  // Moved or set otherwise, it has those it had until then.
  const moved = shown([video('dark1', 1, 2, { opacity: 0.9 })])
  assert.deepEqual([told(moved).map(([, , colour]) => colour), wantsTones(moved)], [tones.map(([, , colour]) => colour), true])
  // Nothing goes by it: not looked at.
  assert.ok(!wantsTones({ ...moved, lettering: undefined }) && !wantsTones({ ...moved, lettering: { ...moved.lettering!, colours: { ground: '#ffffff', text: '#111111', accent: '#ff0000' } } }))
})

test('where it is suddenly dark the tone changes then, not at the next moment that is looked at', async () => {
  const film = shown([video('sudden', 0, 4), video('strobe', 4, 4)])
  const times = await looked(film, { sudden: time => (time < 2.2 ? 240 : 10), strobe: time => (Math.floor(time / 0.5) % 2 ? 240 : 10) })
  const [before, after] = [tonesOf(film).findLast(({ to, colour }) => to < 4 && colour === '#f0f0f0')!, tonesOf(film).find(({ colour }) => colour === '#0a0a0a')!]
  assert.ok(before.to === after.from && after.from >= 2.2 && after.from < 2.27, String(after.from))
  // Where it flashes it is not looked at closer each time.
  assert.ok(times.length < 2 * 8 + 3 * 8, String(times.length))
})

test('a long one is looked at bit by bit: what is known stays, only what is asked for is looked at, and what is sudden between two bits is seen', async () => {
  const film = shown([video('long', 0, 300)], {})
  film.seconds = 300
  const lights = { long: (time: number) => (time < 11.9 ? 240 : 10) }
  const edges = stretchesOf(film)
  assert.deepEqual([edges.length, edges[0].from, edges.at(-1)!.to, edges.every(({ from }, index) => index === 0 || from === edges[index - 1].to)], [50, 0, 300, true])
  const times = await looked(film, lights, { spans: [[10, 13]] })
  assert.ok(times.length < 40 && Math.min(...times) >= 6 && Math.max(...times) <= 18, `${times.length}`)
  const sudden = tonesOf(film).find(({ colour }) => colour === '#0a0a0a')!.from
  assert.ok(sudden >= 11.9 && sudden < 11.97, String(sudden))
  const stopping = new AbortController()
  let many = 0
  await looked(film, lights, { signal: stopping.signal }, () => { if (++many === 100) stopping.abort() })
  const rest = await looked(film, lights)
  assert.ok(rest.length < 48 * 14 - 80 && Math.min(...rest) > 36, `${rest.length} ${Math.min(...rest)}`)
  assert.ok(!wantsTones(film))
})

test('before a cut what comes after it is seen in a transition: another there is looked at anew', async () => {
  const code = 'export const uses = ["before", "after"]\nexport function draw() {}'
  const at = (after: string) => {
    const film = shown([picture('one', 0, 5), picture(after, 5, 5)])
    return { ...film, scenes: { over: { name: 'over', code } } as unknown as Film['scenes'], segments: [...film.segments, picture('cross', 4, 2, { row: 'front', kind: 'code', scene: 'over', media: undefined })] }
  }
  const [had, now] = [stretchesOf(at('two')), stretchesOf(at('three'))]
  assert.deepEqual(had.map(({ key }, index) => key === now[index].key), [true, false, false, false])
})

test('only what is asked for is looked at; stopped, half of a stretch is not taken, and the words themselves are not looked at', async () => {
  const film = shown([video('v1', 0, 4), video('v2', 4, 4)])
  assert.deepEqual(await looked(film, { v1: 10, v2: 10 }, { spans: [[4.5, 5]] }).then(times => [times[0], times.length]), [4.25, 8])
  assert.deepEqual(tonesOf(film)[0].from, 4)
  const stopping = new AbortController()
  let many = 0
  const never = new Promise<void>(() => {})
  await looked(film, { v1: 10, v2: 10 }, { signal: stopping.signal }, (seen) => {
    assert.ok(!seen.lettering && seen.segments.every(({ row }) => row !== 'caption'))
    if (++many < 3) return
    // One that never comes does not keep it.
    stopping.abort()
    return never
  })
  assert.deepEqual([many, tonesOf(film)[0].from], [3, 4])
})

test('words that are not read on what is behind them have the colours of their style that are; all else stays', () => onPage(async (page) => {
  const read = await contrast()
  let [turned, stayed] = [0, 0]
  // On what is dark it takes more: a deep red on near black has 3.
  for (const [name, light, least] of [['night', 12, 4], ['day', 240, 3], ['fog', 150, 3]] as const) {
    for (const { key: style } of stylesThere()) for (const take of [1, 2]) {
      const plain = lettered({ style, take })
      const film = shown([picture(name, 0, 12)], { style, take })
      if (wantsTones(film)) await looked(film, { [name]: light })
      const [before, after] = [planOf(plain)!, planOf(film)!]
      assert.equal(after.cuts.length, before.cuts.length)
      after.cuts.forEach((cut, index) => {
        const [was, is] = [coloursAt(plain, index), coloursAt(film, index)]
        assert.ok(read(is.fg, grey(light)) >= least, `${style} on ${name}: ${is.fg}`)
        const same = read(was.fg, grey(light)) >= least
        for (const each of ['accent', 'accent2'] as const) assert.ok(read(is[each], grey(light)) >= 1.9, `${style} on ${name}: ${is[each]}`)
        // What is read as it is stays as it is.
        if (same) for (const [each, colour] of Object.entries(was)) if (typeof colour === 'string' && (/^(bg|fg|ink|dim)$/.test(each) || read(colour, grey(light)) >= 0.8 * least)) assert.equal(is[each as 'fg'], colour, `${style} on ${name}: ${each}`)
        same ? stayed++ : turned++
        // The rest of the design is the same.
        const { scheme: _, companion: one, ...rest } = cut
        const { scheme: __, companion: other, ...had } = before.cuts[index]
        assert.deepEqual(rest, had)
        if (one) assert.deepEqual({ ...one, scheme: 0 }, { ...other, scheme: 0 })
        if (one) assert.equal(one.scheme, cut.scheme)
      })
      for (const time of [2.5, 5, 9.5]) drawLettering(page, film, time, 'front')
      // Those chosen by hand stay, known or not.
      const chosen = { ground: '#ffffff', text: '#101010', accent: '#ff0000' }
      assert.equal(coloursAt({ ...film, lettering: { ...film.lettering!, colours: chosen } }, 0).fg, '#101010')
    }
  }
  assert.ok(turned > 50 && stayed > 50, `${turned} ${stayed}`)
}))

test('where what is behind it changes, a cut is read before and after, and has other colours once at the most', () => onPage(async () => {
  const read = await contrast()
  const ways: Record<string, (time: number) => number> = {
    dims: time => (time < 5 ? 245 : 10),
    lights: time => (time < 3 ? 10 : 245),
    slowly: time => Math.round(245 - time * 19),
    flashes: time => (Math.floor(time / 0.5) % 2 ? 245 : 10),
    toAndFro: time => (Math.floor(time / 2) % 2 ? 245 : 10),
  }
  for (const [name, light] of Object.entries(ways)) {
    for (const { key: style } of stylesThere()) {
      const film = shown([video(name, 0, 12)], { style, take: 1 })
      if (wantsTones(film)) await looked(film, { [name]: light })
      planOf(film)!.cuts.forEach(({ start, end }, index) => {
        const seen: string[] = []
        for (const tone of tonesOf(film)) {
          const [from, to] = [Math.max(start, tone.from), Math.min(end, tone.to)]
          if (to - from < 0.01) continue
          const { fg } = coloursAt(film, index, (from + to) / 2)
          if (seen.at(-1) !== fg) seen.push(fg)
          // Half dark is read worse by all that is read on both.
          assert.ok(read(fg, tone.colour) >= (name === 'slowly' ? 2 : 3), `${style} ${name} ${from}: ${fg} on ${tone.colour}`)
        }
        assert.ok(seen.length <= 2, `${style} ${name}: ${seen}`)
      })
    }
  }
}))

test('its own ground stays its own, and is read on where a backdrop is gone', () => onPage(async () => {
  const read = await contrast()
  for (const { key: style } of stylesThere()) {
    const film = shown([picture('begins', 0, 5)], { style, take: 1 })
    if (wantsTones(film)) await looked(film, { begins: 10 })
    const plain = lettered({ style, take: 1 })
    planOf(film)!.cuts.forEach(({ start, end }, index) => {
      const { bg } = coloursAt(plain, index)
      if (start < 4.9) assert.ok(read(coloursAt(film, index, start + 0.01).fg, '#0a0a0a') >= 3, style)
      if (end > 5.1) assert.ok(read(coloursAt(film, index, end - 0.01).fg, bg) >= Math.min(3, read(coloursAt(plain, index).fg, bg)), `${style} on its own`)
    })
  }
}))

test('what is drawn has the colours of its time', () => onPage(async (page) => {
  const plain = lettered({ style: 'mono', take: 1 })
  const { start, end } = planOf(plain)!.cuts.reduce((most, cut) => (cut.end - cut.start > most.end - most.start ? cut : most))
  const middle = Math.round(5 * (start + end)) / 10
  const film = shown([picture('first', 0, middle), picture('second', middle, 12 - middle)], { style: 'mono', take: 1 })
  await looked(film, { first: 10, second: 245 })
  // One of which the words have the same other colours before and after what is behind them is gone.
  const still = lettered({ style: 'crimson', take: 2, place: 'behind' })
  const gone = shown([picture('mist', 0, 5.2)], still.lettering)
  let learnt = 0
  await looked(gone, { mist: 150 }, { onLearnt: () => { learnt += 1 } })
  assert.equal(learnt, 1)
  const plans: unknown[] = []
  const J = (await import('../../vendor/jizura/engine.js') as unknown as { default: { Renderer: { prototype: { frame: (...all: unknown[]) => void } } } }).default
  const { frame } = J.Renderer.prototype
  J.Renderer.prototype.frame = function (...all) { plans.push(all[1]); frame.apply(this, all) }
  try {
    for (const [time, pass, at] of [[middle - 0.1, 'front'], [middle, 'front'], [middle, 'back', middle - 0.1], [middle, 'ground']] as const) drawLettering(page, film, time, pass, 1, at)
    // Where nothing covers it any more its own ground is as it was made, under words that have other colours for what was there.
    drawLettering(page, gone, 5.5, 'all')
    // Far from it all is drawn at once, as if it had never been there.
    drawLettering(page, gone, 10, 'all')
  } finally { J.Renderer.prototype.frame = frame }
  const [ground, words, far, ...none] = plans.splice(4)
  assert.equal(none.length, 0)
  assert.deepEqual([ground, words, far], [planOf(still), planOf(gone, 5.5), planOf(still)])
  assert.notDeepEqual(ground, words)
  assert.deepEqual(plans, [planOf(film, middle - 0.1), planOf(film, middle), planOf(film, middle - 0.1), planOf(plain)])
  assert.notDeepEqual(plans[0], plans[1])
}))
