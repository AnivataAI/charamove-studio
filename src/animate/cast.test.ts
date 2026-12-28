import type { Asked, Step } from './commands.ts'
import type { Shown } from './compose.ts'
import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimOf, cutsOthers, halvesOf, highAt, leftIn, nearestIn, viewAt } from './camera.ts'
import { mouthless, shotsWrong } from './checking.ts'
import { allAlong, callOf, comes, everyone, filmOf, inOrder, isAlong, lined, placed, seenOf, placesOf, standing, standsMost, visitAt, visitBy, wholeFilm } from './cast.ts'
import { done, Refused } from './commands.ts'
import { onStage } from './compose.ts'
import { ALONE_SINCE, CAST_SINCE, MOST_CAST, newFilm, readFilm } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { shotHere } from './shots.ts'

const figure = (name: string) => ({ key: `k-${name}`, package: name.repeat(64).slice(0, 64), name })
const stand = { x: 0.5, y: 1, size: 0.9 }
const media = { hash: 'a'.repeat(64), ext: 'wav', name: 'v', kind: 'sound' as const, bytes: 1, seconds: 30 }
const alone = (): Film => ({ ...newFilm('f', 'f'), seconds: 20, figure: figure('a'), stand })
const join = (name: string, x = 0.7): Step => ({ do: 'join', figure: figure(name), stand: { ...stand, x } })
const nod = (start: number, who?: string): Asked => ({ row: 'her', part: 'head', kind: 'nod', start, duration: 1, ...(who ? { who } : {}) })
const add = (segment: Asked): Step => ({ do: 'add', segment })
const show = (start: number, duration: number, more: Partial<Asked> = {}): Step => add({ row: 'show', kind: 'on', start, duration, ...more })
const made = (steps: Step[], from = alone()) => done(from, steps, 'hand')
const two = () => made([join('b')])

test('a film of one is its own view, and is written as before', () => {
  const film = made([add(nod(1))])
  assert.equal(filmOf(film, undefined), film)
  assert.equal(wholeFilm(film), film)
  assert.ok(film.version < CAST_SINCE && !('others' in film))
})

test('each is seen as if alone, with what is no one’s', () => {
  const film = made([add(nod(1)), add(nod(2, 'c2')), add({ row: 'camera', kind: 'bust', start: 0, duration: 5, who: 'c2' })], two())
  assert.equal(film.version, CAST_SINCE)
  const [first, second] = [filmOf(film, undefined), filmOf(film, 'c2')]
  assert.deepEqual([first, second].map(({ segments }) => segments.map(({ row, start }) => [row, start])), [[['her', 1], ['camera', 0]], [['her', 2], ['camera', 0]]])
  assert.deepEqual([first.figure!.name, second.figure!.name, second.stand.x], ['a', 'b', 0.7])
  // The same one each time, and of a view too; and back to the whole.
  assert.equal(filmOf(second, 'c2'), second)
  assert.equal(filmOf(second, undefined), first)
  assert.equal(wholeFilm(second), film)
  // One who is in it no more is the first.
  assert.equal(filmOf(film, 'c9'), first)
  assert.notEqual(first.seed, second.seed)
})

test('a voice of their own is heard by them alone, and without one they go by the first’s', () => {
  const voice = (who?: string) => add({ row: 'sound', kind: 'voice', start: 0, duration: 9, media: 'm', ...(who ? { who } : {}) })
  const one = made([{ do: 'media', id: 'm', media }, voice(), { do: 'film', set: { words: { text: 'あ', language: 'ja' } } }], two())
  assert.equal(filmOf(one, 'c2').segments.length, 1)
  assert.equal(filmOf(one, 'c2').words!.text, 'あ')
  const both = made([voice('c2'), { do: 'cast', who: 'c2', set: { words: { text: 'い', language: 'ja' } } }], one)
  assert.deepEqual(filmOf(both, 'c2').segments.map(({ who }) => who), ['c2'])
  assert.deepEqual(filmOf(both, undefined).segments.map(({ who }) => who), [undefined])
  assert.deepEqual([filmOf(both, undefined).words!.text, filmOf(both, 'c2').words!.text], ['あ', 'い'])
  // Leaving, she takes hers with her; the first one’s goes with the first only where the next has their own.
  assert.equal(made([{ do: 'leave', who: 'c2' }], both).segments.length, 1)
  assert.deepEqual([made([{ do: 'leave' }], both).segments.map(({ who }) => who), made([{ do: 'leave' }], both).words!.text], [[undefined], 'い'])
  assert.deepEqual([made([{ do: 'leave' }], one).segments.length, made([{ do: 'leave' }], one).words!.text], [1, 'あ'])
})

test('without anything said one is seen all along; else from when to when, coming and going', () => {
  const film = made([show(2, 4, { who: 'c2', fadeIn: 1, fadeOut: 2 }), show(10, 10, { who: 'c2' })], two())
  assert.deepEqual([0, 5, 19.99].map(time => seenOf(film, undefined, time)), [1, 1, 1])
  assert.deepEqual([0, 1.99, 2.5, 3, 4, 5, 6, 9, 10, 20].map(time => Math.round(seenOf(film, 'c2', time) * 100) / 100), [0, 0, 0.5, 1, 1, 0.5, 0, 0, 1, 1])
  assert.deepEqual([0.5, 1, 2, 9].map(time => comes(film, 'c2', time)), [false, true, false, true])
  // A film of one can be without her for a while too.
  assert.equal(seenOf(made([show(2, 4)]), undefined, 1), 0)
})

test('what the timeline has for one who is seen all along is there once it is changed', () => {
  const film = two()
  const all = lined(filmOf(film, 'c2'))
  assert.deepEqual(all.segments.map(({ id, start, duration }) => [id, start, duration]), [['show-c1', 0, 20], ['show-c2', 0, 20]])
  assert.ok(all.segments.every(segment => isAlong(all, segment)))
  assert.equal(lined(filmOf(film, 'c2')), all)
  const changed = made([{ do: 'change', id: allAlong('c2'), set: { start: 5, duration: 3 } }], film)
  assert.deepEqual(changed.segments.map(({ id, who, start, duration }) => [id, who, start, duration]), [['show-c2', 'c2', 5, 3]])
  const [first, second] = lined(changed).segments.toSorted((a, b) => (a.id < b.id ? -1 : 1))
  assert.deepEqual([isAlong(changed, first), isAlong(changed, second)], [true, false])
  // Cut in two it is two; made longer, whoever was there at the end is still.
  const cut = made([{ do: 'split', id: allAlong('c2'), at: 8 }], film)
  assert.deepEqual(cut.segments.map(({ start, duration, who }) => [start, duration, who]), [[0, 8, 'c2'], [8, 12, 'c2']])
  assert.deepEqual(made([{ do: 'film', set: { seconds: 30 } }], cut).segments.map(({ duration }) => duration), [8, 22])
  assert.deepEqual([visitAt(changed, 'c2', 6), visitAt(changed, 'c2', 4), visitAt(changed, 'c2', 10)], [null, { start: 4, duration: 1 }, { start: 10, duration: 3 }])
})

test('one leaves with all they do, and the first gives their place to the next', () => {
  const film = made([join('c'), add(nod(1)), add(nod(2, 'c2')), add(nod(3, 'c3')), show(0, 5, { who: 'c2' }), add({ row: 'camera', kind: 'bust', start: 0, duration: 5, who: 'c2' })], two())
  const without = made([{ do: 'leave', who: 'c2' }], film)
  assert.deepEqual([everyone(without), without.segments.map(({ row, who }) => [row, who])], [[undefined, 'c3'], [['her', undefined], ['her', 'c3'], ['camera', undefined]]])
  // A name that was had is no one else’s, as long as anything there says it.
  assert.deepEqual(everyone(made([join('d')], without)), [undefined, 'c3', 'c4'])
  const next = made([{ do: 'leave' }], film)
  assert.deepEqual([next.figure!.name, next.stand.x, everyone(next)], ['b', 0.7, [undefined, 'c3']])
  assert.deepEqual(next.segments.map(({ row, who, start }) => [row, who, start]), [['her', undefined, 2], ['her', 'c3', 3], ['show', undefined, 0], ['camera', undefined, 0]])
  const last = made([{ do: 'leave', who: 'c3' }], next)
  assert.ok(last.others === undefined && last.order === undefined)
  assert.throws(() => made([{ do: 'leave' }], last), Refused)
})

test('who stands before whom', () => {
  const film = made([join('c')], two())
  assert.deepEqual(inOrder(film), [undefined, 'c2', 'c3'])
  const front = made([{ do: 'cast', set: { step: 1 } }], film)
  assert.deepEqual(inOrder(front), ['c2', undefined, 'c3'])
  assert.deepEqual(inOrder(made([join('d')], front)), ['c2', undefined, 'c3', 'c4'])
  assert.deepEqual(inOrder(made([{ do: 'leave' }], front)), [undefined, 'c3'])
  assert.deepEqual(inOrder(made([{ do: 'cast', who: 'c3', set: { step: 1 } }], film)), [undefined, 'c2', 'c3'])
})

test('what is wrong is refused', () => {
  for (const steps of [
    [add(nod(1, 'c5'))], [add(nod(1, 'c1'))], [add({ row: 'backdrop', kind: 'picture', start: 0, duration: 1, media: 'm', who: 'c2' })],
    [show(0, 5, { kind: 'off' })], [{ do: 'cast', who: 'c4', set: { stand } }], [{ do: 'cast', set: { stand } }], [{ do: 'film', set: { figure: null } }],
    [{ do: 'cast', who: 'c2', set: { stand: { ...stand, size: 9 } } }], Array.from({ length: MOST_CAST }, () => join('z')),
  ] as Step[][]) assert.throws(() => made(steps, two()), Refused, JSON.stringify(steps[0]))
  assert.throws(() => made([join('b')], { ...alone(), figure: null }), Refused)
})

test('it is read as it was written, and what cannot be read of it is left out', () => {
  const film = made([add(nod(1)), add(nod(2, 'c2')), show(1, 5, { who: 'c2', fadeIn: 0.4 }), { do: 'cast', who: 'c2', set: { step: -1, draft: { lively: 1.8, take: 3 } } }], two())
  const read = readFilm(JSON.parse(JSON.stringify(film)))!
  assert.equal(read.lost, 0)
  assert.deepEqual(JSON.parse(JSON.stringify(read.film)), JSON.parse(JSON.stringify(film)))
  const broken = readFilm({ ...JSON.parse(JSON.stringify(film)), others: [{ id: 'c2' }] })!
  assert.deepEqual([everyone(broken.film), broken.lost], [[undefined], 2])
})

test('those who are there are drawn from the back, each by the film as it is of them', () => {
  const film = made([show(2, 4, { who: 'c2', fadeIn: 1 }), { do: 'cast', set: { step: 1 } }], two())
  const canvas = {} as HTMLCanvasElement
  const [size, face] = [{ width: 1000, height: 1500 }, { x: 400, y: 300, width: 200, height: 200 }]
  const cast = new Map<string | undefined, Shown>()
  const [first, second]: Shown[] = [{ canvas, size, face, cast }, { canvas, size, face, cast }]
  cast.set(undefined, first).set('c2', second)
  const seen = (time: number, soon = false) => onStage(film, first, time, soon).map(({ who, share, film }) => [who, Math.round(share * 10) / 10, film.figure!.name])
  assert.deepEqual(seen(2.5), [['c2', 0.5, 'b'], [undefined, 1, 'a']])
  assert.deepEqual(seen(1), [[undefined, 1, 'a']])
  assert.deepEqual(seen(1, true), [['c2', 0, 'b'], [undefined, 1, 'a']])
  // A shot is of whom it says, whoever’s view of the film is asked.
  const near = made(shotHere(film, 'bust', 0, 'c2'), film)
  const middle = (film: Film) => { const { x, width } = viewAt(film, 1, first); return (x + width / 2) / film.frame.width }
  assert.ok(Math.abs(middle(near) - 0.7) < 0.02, String(middle(near)))
  assert.ok(Math.abs(middle(filmOf(near, undefined)) - 0.7) < 0.02)
  // She who is not in it is drawn no larger for it.
  const close = made([{ do: 'cast', who: 'c2', set: { stand: { ...stand, x: 0.9 } } }, ...shotHere(film, 'close', 0)], film)
  assert.ok(nearestIn(filmOf(close, undefined), 1, first) > 2)
  assert.equal(nearestIn(filmOf(close, 'c2'), 1, second), 1)
  // Its faults are told of whom it is of, and not of the others.
  const wrong = (film: Film, who?: string) => shotsWrong(filmOf(film, who), 0, 1, first.cast!.get(who)!, who).map(({ what }) => what).filter(what => what === 'face_out')
  assert.deepEqual([wrong(close), wrong(close, 'c2'), wrong(near, 'c2')], [[], [], ['face_out']])
  assert.deepEqual(shotHere(near, 'bust', 1, 'c2'), [])
  assert.equal(shotHere(near, 'bust', 1).length, 2)
})

test('one who is there with a shut mouth while the voice of one who is not is heard is told of', () => {
  const steps = [{ do: 'media', id: 'm', media } as Step, add({ row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 20 }), show(0, 5), show(5, 5, { who: 'c2' }), show(10, 5), show(12, 5, { who: 'c2' })]
  const film = made(steps, two())
  const told = (from: Film, loud = (_: number) => 1) => mouthless(from, 'c2', () => loud, 0, 20).map(({ from, to }) => [from, to])
  // Alone from 5 to 10; from 12 on with the singer, who goes at 15.
  assert.deepEqual(told(film), [[5, 10], [12, 17]])
  assert.deepEqual(told(film, time => Number(time < 6 || time > 16)), [])
  assert.deepEqual(told(made([add({ row: 'mouth', kind: 'a', start: 6, duration: 1, who: 'c2' })], film)), [])
  assert.deepEqual(told(made([show(0, 20)], two())), [])
  // There all along, with no segment that says so; and by who is heard, not who has a voice at all.
  const always = made([steps[0], steps[1], show(0, 5)], two())
  assert.deepEqual(told(always), [[0, 20]])
  const three = made([join('c', 0.2), add({ row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 20, who: 'c3' })], always)
  assert.deepEqual(mouthless(three, 'c2', who => () => Number(who === undefined), 0, 20).length, 1)
  assert.deepEqual(mouthless(three, 'c2', who => () => Number(who === 'c3'), 0, 20), [])
  assert.deepEqual(mouthless(three, 'c3', () => () => 1, 0, 20), [])
  // From one of them alone to another of them alone, at the same place, is another picture for a third too.
  const near = (who: string | undefined, start: number) => add({ row: 'camera', kind: 'bust', alone: true, start, duration: 5, ...(who ? { who } : {}) })
  const each = made([join('b', 0.5), join('c', 0.5), near(undefined, 0), near('c2', 5), show(12, 5, { who: 'c3' })])
  assert.deepEqual(shotsWrong(filmOf(each, 'c3'), 0, 20, { size: { width: 1133, height: 1511 }, face: { x: 367, y: 304, width: 433, height: 437 } }, 'c3').filter(({ what }) => what === 'cut_alike'), [])
})

test('a near shot that would have half of another at its side has its one alone', () => {
  const film = two()
  const canvas = {} as HTMLCanvasElement
  const [size, face, fills] = [{ width: 1000, height: 1500 }, { x: 400, y: 300, width: 200, height: 200 }, { x: 0.2, y: 0.1, width: 0.6, height: 0.9 }]
  const cast = new Map<string | undefined, Shown>()
  const first: Shown = { canvas, size, face, fills, cast }
  cast.set(undefined, first).set('c2', { ...first })
  const at = (x: number, from = film) => made([{ do: 'cast', who: 'c2', set: { stand: { ...stand, x } } }], from)
  const near = (kind: string, more: Partial<Asked> = {}) => ({ id: 's', row: 'camera', kind, start: 0, duration: 2, ...more }) as Segment
  // Beside her, half in; far off, not at all; and as large as all of it there is nobody cut off.
  assert.deepEqual([0.7, 1.9].map(x => cutsOthers(at(x), first, near('bust'))), [true, false])
  assert.equal(cutsOthers(at(0.7), first, near('whole')), false)
  assert.equal(cutsOthers(alone(), first, near('bust')), false)
  // One who is not there then is not cut off.
  assert.equal(cutsOthers(made([show(3, 2, { who: 'c2' })], at(0.7)), first, near('bust')), false)
  const steps = shotHere(film, 'bust', 0, 'c2', shot => cutsOthers(film, first, shot as Segment))
  const shown = made([add({ row: 'camera', kind: 'whole', start: 0, duration: 2 }), ...shotHere(made([add({ row: 'camera', kind: 'whole', start: 0, duration: 9 })], film), 'bust', 2, 'c2', () => true).filter(step => step.do === 'add')], film)
  assert.equal(steps.length, 1)
  assert.equal(shown.version, ALONE_SINCE)
  const seen = (film: Film, time: number, soon = false) => onStage(film, first, time, soon).map(({ who, share }) => [who, share])
  assert.deepEqual(seen(shown, 1), [[undefined, 1], ['c2', 1]])
  assert.deepEqual(seen(shown, 2.5), [['c2', 1]])
  // She moves on where she is not seen: the next shot may have her again.
  assert.deepEqual(seen(shown, 2.5, true), [[undefined, 0], ['c2', 1]])
  // Nor where whom it is of has gone: there would be nobody.
  const left = made([show(0, 2.4, { who: 'c2' })], shown)
  assert.deepEqual([seen(left, 2.2), seen(left, 3)], [[['c2', 1]], [[undefined, 1]]])
  assert.equal(cutsOthers(made([show(0, 1, { who: 'c2' })], at(0.7)), first, near('bust', { who: 'c2' })), false)
  // Coming with the shot itself, fading in, they have it from its first frame.
  const coming = made([show(2, 9, { who: 'c2', fadeIn: 0.5 })], shown)
  assert.deepEqual([2, 2.01, 2.3].map(time => seen(coming, time).some(([who]) => who === undefined)), [false, false, false])
  // Written and read it is so still.
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(shown)))!.film.segments, shown.segments)
  // Passed into, they go as it comes over; and of the whole nobody is left out.
  const shot = shown.segments.find(({ alone }) => alone)!
  const passing = made([{ do: 'change', id: shot.id, set: { fadeIn: 1 } }], shown)
  assert.deepEqual([2.001, 2.5, 3.1].map(time => Math.round(leftIn(passing, undefined, time) * 10) / 10), [1, 0.5, 0])
  assert.deepEqual(seen(made([{ do: 'change', id: shot.id, set: { kind: 'whole' } }], shown), 2.5).length, 2)
  // From one alone to another alone: a third is in neither, nor in between, though the first goes right then.
  const third = made([join('c', 0.5), show(0, 2, { fadeIn: 0 }), add({ row: 'camera', kind: 'bust', start: 0, duration: 2, alone: true }), add({ row: 'camera', kind: 'bust', start: 2, duration: 3, who: 'c2', alone: true, fadeIn: 1 })], film)
  assert.deepEqual([1.9, 2, 2.3, 2.9, 4].map(time => leftIn(third, 'c3', time)), [0, 0, 0, 0, 0])
  assert.throws(() => made([{ do: 'change', id: shot.id, set: { alone: 'yes' as never } }], shown), Refused)
  assert.throws(() => made([add({ ...nod(1), alone: true })], film), Refused)
  // It is told of, until it is set.
  const wrong = (set: Partial<Asked>) => { const film = made([{ do: 'change', id: shot.id, set }], shown); return shotsWrong(filmOf(film, 'c2'), 0, 9, cast.get('c2')!, 'c2').some(({ what }) => what === 'other_cut') }
  assert.deepEqual([wrong({ alone: undefined }), wrong({ alone: true })], [true, false])
})

test('one more stands beside those who were put there by themselves, and where there is room else', () => {
  const second = placed(alone(), stand)
  assert.deepEqual([second.stand.x, second.those.get(undefined)!.x], [0.7, 0.3])
  const film = made([{ do: 'film', set: { stand: second.those.get(undefined)! } }, join('b')])
  const third = placed(film, stand)
  assert.deepEqual([third.stand.x, third.those.get(undefined)!.x, third.those.get('c2')!.x], [0.8, 0.2, 0.5])
  const elsewhere = placed(made([{ do: 'film', set: { stand: { ...stand, x: 0.1 } } }], film), stand)
  assert.equal(elsewhere.those.size, 0)
  assert.deepEqual([callOf(film, undefined), callOf(made([join('b')], film), 'c3')], ['a', 'b 2'])
})

test('one who took another’s name keeps their own time on screen', () => {
  // Said of the second when they are seen, by the bar that stood for it; then they are the first, and there is a new second.
  const one = made([{ do: 'change', id: allAlong('c2'), set: { duration: 5 } }], two())
  const next = made([join('d')], made([{ do: 'leave' }], one))
  const { segments } = lined(next)
  assert.equal(new Set(segments.map(({ id }) => id)).size, segments.length)
  const theirs = segments.find(({ row, who }) => row === 'show' && who !== undefined)!
  const moved = made([{ do: 'change', id: theirs.id, set: { start: 3 } }], next)
  assert.deepEqual(moved.segments.filter(({ row }) => row === 'show').map(({ who, start }) => [who, start]), [[undefined, 0], ['c2', 3]])
})

test('what an AI takes back leaves nothing of one who is not there', () => {
  const [by, hand] = [{ source: 'agent' as const, name: 'AI', id: 1 }, { source: 'hand' as const }]
  const joined = new FilmStore(alone())
  joined.perform([join('b')], { by, label: 'join' })
  joined.perform([add(nod(1, 'c2'))], { by: hand, label: 'add' })
  assert.throws(() => joined.undoOwn(by), /conflict/)
  const taken = new FilmStore(made([add(nod(1, 'c2'))], two()))
  taken.perform([{ do: 'remove', id: taken.film.segments[0].id }], { by, label: 'remove' })
  taken.perform([{ do: 'leave', who: 'c2' }], { by: hand, label: 'leave' })
  assert.throws(() => taken.undoOwn(by), /conflict/)
  assert.deepEqual([taken.film.segments.length, taken.film.others], [0, undefined])
  // Nor one that is for them alone.
  const look = { do: 'scene' as const, id: 'x1', scene: { name: 'l', code: "export const uses = ['picture']\nexport const draw = f => {}" } }
  const put = add({ row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 1, only: 'c2' })
  const freed = new FilmStore(made([look, put], two()))
  freed.perform([{ do: 'change', id: freed.film.segments[0].id, set: { only: 'all' } }], { by, label: 'all' })
  freed.perform([{ do: 'leave', who: 'c2' }], { by: hand, label: 'leave' })
  assert.throws(() => freed.undoOwn(by), /conflict/)
  const none = new FilmStore(made([look, add({ row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 1, only: 'c1' })], { ...alone(), figure: null }))
  none.perform([{ do: 'film', set: { mouthShift: 0.01 } }], { by, label: 'shift' })
  none.undoOwn(by)
  const came = new FilmStore(alone())
  came.perform([join('b')], { by, label: 'join' })
  came.perform([look, put], { by: hand, label: 'look' })
  assert.throws(() => came.undoOwn(by), /conflict/)
  // Nor gives what one was given to another who takes that place again.
  const first = new FilmStore(two())
  first.perform([{ do: 'leave' }], { by, label: 'leave' })
  const { film } = first
  first.perform([add(nod(1))], { by: hand, label: 'add' })
  assert.throws(() => first.undoOwn(by), /conflict/)
  assert.equal(film.figure!.name, 'b')
  first.undo()
  first.undoOwn(by)
  assert.deepEqual([first.film.figure!.name, first.film.others!.length], ['a', 1])
})

const there = { x: 0.2, y: 1.2, size: 0.6 }

test('each time one is seen may have a place of its own', () => {
  const film = made([show(2, 3), show(8, 4, { stand: there }), show(0, 4, { who: 'c2' })], two())
  assert.equal(film.version, 13)
  const at = (time: number, of = film) => standing(filmOf(of, undefined), time).stand
  // Before they come, and between two times, they are where they next will be; after the last, where they were.
  assert.deepEqual([0, 2, 4.9, 5, 9, 12, 20].map(time => at(time).x), [0.5, 0.5, 0.5, 0.2, 0.2, 0.2, 0.2])
  assert.deepEqual(standing(filmOf(film, 'c2'), 9).stand.x, 0.7)
  // The same one each time, and the same again of one that is it; whole, it is the film.
  const second = standing(filmOf(film, undefined), 9)
  assert.equal(standing(film.others ? filmOf(film, undefined) : film, 10), second)
  assert.equal(standing(second, 9), second)
  assert.equal(standing(second, 3), filmOf(film, undefined))
  assert.equal(wholeFilm(second), film)
  assert.equal(filmOf(second, undefined), filmOf(film, undefined))
  assert.equal(standing(lined(filmOf(film, 'c2')), 9).stand.x, 0.7)
  // Where one time ends and the next begins, it is the next.
  const met = made([show(0, 5, { stand: there }), show(5, 5)])
  assert.deepEqual([4.9, 5].map(time => visitBy(met, undefined, time)!.start), [0, 5])
  assert.deepEqual(placesOf(met), [stand, there])
  // Alone in a film too.
  const one = made([show(2, 3, { stand: there })])
  assert.equal(standing(one, 3).stand.x, 0.2)
  assert.equal(wholeFilm(standing(one, 3)), one)
  assert.deepEqual([standsMost(film), standsMost(alone())], [there, stand])
  // Read again from its file, a place said twice is still one place.
  const twice = made([show(0, 3.5, { stand: there }), show(3.5, 3.5, { stand: there }), show(7, 3)])
  assert.deepEqual([twice, JSON.parse(JSON.stringify(twice)) as Film].map(standsMost), [there, there])
  assert.deepEqual([highAt(one, 3, { size: { width: 1, height: 1 }, face: null }, 100), highAt(alone(), 3, { size: { width: 1, height: 1 }, face: null }, 100)], [60, 90])
})

test('they are drawn where they stand then, and a shot stays aimed at where they stood as it began', () => {
  const run = { canvas: {} as never, size: { width: 500, height: 1000 }, face: { x: 200, y: 100, width: 100, height: 120 } } as unknown as Shown
  const film = made([show(0, 5), show(5, 5, { stand: there }), add({ row: 'camera', kind: 'bust', start: 0, duration: 10 })])
  assert.deepEqual([1, 6].map(time => onStage(film, run, time)[0].film.stand.x), [0.5, 0.2])
  const shot = film.segments.find(({ row }) => row === 'camera')!
  assert.deepEqual(viewAt(film, 1, run), viewAt(film, 6, run))
  // Cut in two where they stand elsewhere since, nothing is seen otherwise than it was; moving out about her face, nearly.
  for (const move of [{}, { move: 'in' as const, amount: 0.5 }, { move: 'out' as const, amount: 0.5 }]) {
    const moving = { ...film, segments: film.segments.map(each => (each === shot ? { ...each, ease: 'even' as const, ...move } : each)) }
    const [, second] = halvesOf(moving, run, { ...shot, ease: 'even', ...move }, 0.7)
    const then = { ...shot, ease: 'even' as const, ...move, ...second, start: 7, duration: 3 }
    const was = viewAt(moving, 7, run)
    const now = viewAt({ ...moving, segments: [...film.segments.filter(each => each !== shot), then] }, 7, run)
    for (const side of ['x', 'y', 'width', 'height'] as const) assert.ok(Math.abs(was[side] - now[side]) < (move.move === 'out' ? 20 : 6), `${move.move} ${side} ${was[side]} ${now[side]}`)
  }
  assert.ok(aimOf(film, run, { ...shot, start: 5 }).x < aimOf(film, run, shot).x)
  // Also where the time they are seen is moved in the same change.
  const [visit] = film.segments.slice(1)
  const moved = made([{ do: 'change', id: visit.id, set: { start: 2, duration: 8 } }], film)
  const both = made([{ do: 'change', id: visit.id, set: { start: 2, duration: 8 } }, { do: 'split', id: shot.id, at: 7, her: run }], film)
  assert.ok(Math.abs(viewAt(moved, 7, run).x - viewAt(both, 7, run).x) < 6)
})

test('a place of their own is of the row show, is read back, and one that is not sound is left out', () => {
  assert.throws(() => made([add({ ...nod(1), stand: there })]), Refused)
  assert.throws(() => made([show(0, 2, { stand: { ...there, size: 9 } })]), Refused)
  const film = made([show(0, 4, { stand: there })])
  assert.deepEqual(JSON.parse(JSON.stringify(readFilm(JSON.parse(JSON.stringify(film)))!.film)), JSON.parse(JSON.stringify(film)))
  const [segment] = film.segments
  assert.equal(readFilm({ ...film, segments: [{ ...segment, stand: { x: 'a' } }] })!.lost, 1)
  // Split, both have it; taken away, they stand as they do in the film.
  const cut = made([{ do: 'split', id: segment.id, at: 2 }], film)
  assert.deepEqual(cut.segments.map(({ stand }) => stand), [there, there])
  assert.equal(standing(made([{ do: 'change', id: segment.id, set: { stand: undefined } }], film), 1).stand, film.stand)
})

test('there is nothing to say of how a light comes and goes', () => {
  const film = made([add({ row: 'her', part: 'light', kind: 'sunset', start: 0, duration: 2, fadeIn: 1, fadeOut: 1, ease: 'crisp' })])
  assert.deepEqual(Object.keys(film.segments[0]).filter(name => /fade|ease/.test(name)), [])
})

test('a place that goes with someone goes with them when who is first changes, and with nobody else once they have left', () => {
  const code = "export const params = { a: { type: 'point', value: { x: 0, y: 0 } } }; export const draw = () => {}"
  const at = (who: string) => ({ x: 0, y: -1, with: who })
  const values = { a: at('c1'), b: at('c2'), c: { x: 0.5, y: 0.5 }, d: [{ at: 0, value: at('c1') }, { at: 1, value: at('c2') }], e: [{ at: 0, value: at('c2') }] }
  const film = made([{ do: 'scene', id: 'x1', scene: { name: 's', code } }, add({ row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 5, values })], two())
  const left = (who?: string) => { const next = made([{ do: 'leave', ...(who ? { who } : {}) }], film); return { next, values: next.segments.find(({ row }) => row === 'front')!.values } }
  assert.deepEqual(left('c2').values, { a: at('c1'), c: values.c, d: [{ at: 0, value: at('c1') }] })
  assert.deepEqual(left().values, { b: at('c1'), c: values.c, d: [{ at: 1, value: at('c1') }], e: [{ at: 0, value: at('c1') }] })
  // One written of who is not there yet is not theirs who come next.
  const early = made([{ do: 'scene', id: 'x1', scene: { name: 's', code } }, add({ row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 5, values: { a: at('c2') } })])
  assert.equal(made([join('b')], early).others![0].id, 'c3')
})

test('a place that goes with nobody does not stand in the way of undoing something else', () => {
  const code = "export const params = { a: { type: 'point', value: { x: 0, y: 0 } } }; export const draw = () => {}"
  const film = made([{ do: 'scene', id: 'x1', scene: { name: 's', code } }, add({ id: 'p', row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 5, values: { a: { x: 0, y: 0, with: 'c9' } } })])
  const by = { source: 'agent' as const, name: 'A', id: 1 }
  const store = new FilmStore(film)
  store.perform([add(nod(1))], { by, label: 'add' })
  store.undoOwn(by)
  assert.equal(store.film.segments.length, 1)
  // Where it would go with nobody only by that, it does stand.
  const joined = new FilmStore(made([{ do: 'scene', id: 'x1', scene: { name: 's', code } }]))
  joined.perform([join('b')], { by, label: 'join' })
  joined.perform([add({ row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 5, values: { a: { x: 0, y: 0, with: 'c2' } } })], { by: { source: 'hand' }, label: 'add' })
  assert.throws(() => joined.undoOwn(by), /conflict/)
})
