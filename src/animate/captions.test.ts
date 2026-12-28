import assert from 'node:assert/strict'
import { test } from 'node:test'
import { know } from './aside.ts'
import { captionAt, captionsOf, laidOn, layOut, lookOf, movedTo, parted } from './captions.ts'
import { captionsWrong } from './checking.ts'
import { done, Refused, type Step } from './commands.ts'
import { type Film, newFilm, readFilm, usualCaptions } from './document.ts'
import { linesOf } from './speech.ts'

/** As wide as its letters: a kanji as its size, a Latin letter half of it. */
const measure = (text: string, font: string) => [...text].reduce((sum, letter) => sum + (letter > '\u2E80' ? 1 : 0.5), 0) * Number(/([\d.]+)px/.exec(font)![1])
const line = (start: number, duration: number, text: string, more = {}) => ({ do: 'add', segment: { row: 'caption', kind: 'line', start, duration, text, ...more } }) as Step
const rowsOf = (film: Film, text: string, under?: string) => layOut(film, { ...usualCaptions(film.frame), ...film.captions }, { text, under }, measure)

test('a caption is timed by when it is heard, or by its own time, and one with the same time is what it means', () => {
  const plain = captionsOf(linesOf('a\nb\nc'), [{ line: 0, start: 1, end: 2 }, { line: 1, start: 2.5, end: 4 }, { line: 2, start: 7, end: 7.2 }], 10)
  // There a little before and after; near ones meet; a short one stays long enough.
  assert.deepEqual(plain.map(({ start, duration, text }) => [start, Math.round((start + duration) * 100) / 100, text]), [[0.9, 2.4, 'a'], [2.4, 4.4, 'b'], [6.9, 7.7, 'c']])
  const timed = captionsOf(linesOf('[00:01]空\n[00:01]sky\n[00:04]海\n[00:06]\n[00:08]山'), [{ line: 0, start: 1.2, end: 2 }], 30)
  assert.deepEqual(timed.map(({ start, duration, text, under }) => [start, Math.round((start + duration) * 100) / 100, text, under]), [[1, 2.4, '空', 'sky'], [4, 6, '海', undefined], [8, 16, '山', undefined]])
  assert.deepEqual(captionsOf(linesOf('a'), [], 10), [])
})

test('an SRT is lines with a beginning and an end, its other languages lines of their own', () => {
  assert.deepEqual(linesOf('1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>今日は</i>\r\n天気\r\n今天天气好\r\nNice\r\nday\r\n\r\n2\r\n00:01:00.000 --> 00:01:02.000\r\nHello\r\nthere\r\n'), [
    { text: '今日は天気', at: 1.5, until: 3 }, { text: '今天天气好', at: 1.5, until: 3 }, { text: 'Nice day', at: 1.5, until: 3 }, { text: 'Hello there', at: 60, until: 62 },
  ])
  // Short ones too, where the file has two languages; a file of one has rows of kanji alone.
  const cues = (...blocks: string[]) => linesOf(blocks.map((rows, index) => `${index + 1}\n00:00:0${index},000 --> 00:00:0${index + 1},000\n${rows}`).join('\n\n')).map(({ text }) => text)
  assert.deepEqual(cues('さようなら\n再见', '大丈夫\n没关系'), ['さようなら', '再见', '大丈夫', '没关系'])
  assert.deepEqual(cues('さようなら\n再见\nGoodbye', '君を\n愛してる\n我爱你', '大丈夫\n没关系\nOK'), ['さようなら', '再见', 'Goodbye', '君を愛してる', '我爱你', '大丈夫', '没关系', 'OK'])
  assert.deepEqual(cues('今天天气\n真好啊\nNice day', '走吧\nGo'), ['今天天气真好啊', 'Nice day', '走吧', 'Go'])
  assert.deepEqual(linesOf('[00:01]a\n[00:03]\n[00:04]\n[00:05]b\n[00:09]').map(({ until }) => until), [3, 9])
  assert.deepEqual(cues('これは\n一期一会', 'きっと\nまた会える', 'その日まで\nさよなら'), ['これは一期一会', 'きっとまた会える', 'その日までさよなら'])
  assert.deepEqual(linesOf('1\n00:00:01,000 --> 00:00:02,000\nHello\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n42').map(({ text }) => text), ['Hello', 'World 42'])
  const [first] = captionsOf(linesOf('00:01.000 --> 00:02.000\n空'), [{ line: 0, start: 1.3, end: 4 }], 10)
  assert.deepEqual([first.start, first.duration], [1, 1])
})

test('a long caption goes on rows that are even, parted after a mark, never within a word, and all of it is there', () => {
  const film = { ...newFilm('f', ''), frame: { width: 1080, height: 1080, fps: 30, background: '#000000' } }
  const said = '我们一起去看海吧，记得带上你的相机和一件外套'
  const { rows, width, x } = rowsOf(film, said)
  assert.deepEqual(rows.map(({ text }) => text), ['我们一起去看海吧，', '记得带上你的相机和一件外套'])
  assert.equal(rows.map(({ text }) => text).join(''), said)
  assert.ok(x >= 54 - 0.01 && x + width <= 1080 - 54 + 0.01)
  assert.deepEqual(rowsOf(film, 'Hold on to the light that never fades away').rows.every(({ text }) => !/^\s|\s$/.test(text)), true)
  // Kana that go on without a word's end are not cut within a word; a mark that opens goes with what it opens.
  const tall = { ...film, frame: { ...film.frame, height: 1920 } }
  for (const { text } of rowsOf(tall, 'どうしてもわすれられないあのひのことをいまもまだおぼえている').rows.slice(1)) assert.doesNotMatch(text, /^[っゃゅょーん]/)
  for (const said of ['She looked at me and said "hold on to the light that never fades"', 'Y entonces me dijo ¿dónde estás ahora mi amor?']) assert.ok(rowsOf(tall, said).rows.every(({ text }) => !/[\s]?["¿]$/.test(text) || text.endsWith('fades"')))
  // One word longer than the frame is wide.
  assert.equal(rowsOf(film, 'x'.repeat(200)).rows.map(({ text }) => text).join('').length, 200)
  const two = rowsOf(film, 'a\nb', '译')
  assert.deepEqual(two.rows.map(({ text }) => text), ['a', 'b', '译'])
  assert.ok(two.rows[2].size < two.rows[0].size)
})

test('captions stay in the frame wherever they are put, and go with the hand', () => {
  const film = newFilm('f', '')
  for (const x of [0, 0.5, 1]) for (const y of [0, 1]) {
    const laid = layOut(film, { ...usualCaptions(film.frame), x, y }, { text: 'さようなら' }, measure)
    assert.ok(laid.x >= 53.9 && laid.y >= 53.9 && laid.x + laid.width <= 1920 - 53.9 && laid.y + laid.height <= 1080 - 53.9)
  }
  const look = usualCaptions(film.frame)
  const laid = layOut(film, look, { text: 'さようなら' }, measure)
  const moved = { ...look, ...movedTo(film, look, laid, { x: -400, y: -300 }) }
  const there = layOut(film, moved, { text: 'さようなら' }, measure)
  assert.ok(Math.abs(there.x - laid.x + 400) < 2 && Math.abs(there.y - laid.y + 300) < 2)
  // A long one that is nearly as wide as the frame does not take the short ones to its side.
  const tall = { ...film, frame: { ...film.frame, width: 1080, height: 1920 } }
  const long = layOut(tall, look, { text: '我们一起去看海记得带上相机吧' }, measure)
  assert.equal(movedTo(tall, look, long, { x: -40, y: -300 }).x, 0.5)
  // Near the middle it is in the middle.
  assert.equal(movedTo(film, look, laid, { x: 20, y: 0 }).x, 0.5)
})

test('a film has a look for its captions once it has one, and keeps it; a film before captions stays as it was', () => {
  const plain = newFilm('f', '')
  const film = done(plain, [line(0, 2, 'a')], 'hand')
  assert.deepEqual([plain.version, plain.captions, film.version, film.captions], [1, undefined, 21, { ...usualCaptions(plain.frame), aside: true }])
  const tall = done(film, [{ do: 'film', set: { frame: { ...film.frame, width: 1080, height: 1920 } } }], 'hand')
  assert.equal(tall.captions!.y, 0.84)
  // Put elsewhere by hand it stays there.
  const put = done(film, [{ do: 'film', set: { captions: { y: 0.2 } } }, { do: 'film', set: { captions: { size: 0.1 }, frame: tall.frame } }], 'hand')
  assert.deepEqual([put.captions!.y, put.captions!.size], [0.2, 0.1])
  for (const captions of [{ size: 1 }, { colour: 'red' }, { font: 'a"b' }]) assert.throws(() => done(film, [{ do: 'film', set: { captions: captions as never } }], 'hand'), Refused)
  for (const text of ['', '  ', 'x'.repeat(501), undefined]) assert.throws(() => done(film, [line(3, 1, text as string)], 'hand'), Refused)
  const back = readFilm(JSON.parse(JSON.stringify(put)))!
  assert.deepEqual([back.film.captions, back.film.segments, back.lost], [put.captions, put.segments, 0])
  // Not wanted by one that was made before there were any.
  const old = { ...plain, words: { text: 'a', language: 'en' as const }, segments: [{ id: 's1', row: 'mouth', kind: 'a', start: 0, duration: 1, amount: 1, source: 'auto' }] }
  assert.equal(readFilm(JSON.parse(JSON.stringify(old)))!.film.captions!.out, true)
  assert.equal(readFilm(JSON.parse(JSON.stringify({ ...plain, words: old.words })))!.film.captions, undefined)
})

test('a caption cut in two says a part in each; of two at once the later is seen', () => {
  const film = done(newFilm('f', ''), [line(0, 4, '今日はいい天気、散歩に行こう', { under: 'nice weather, a walk' }), { do: 'split', id: 's1', at: 2 }], 'hand')
  assert.deepEqual(film.segments.map(({ text }) => text), ['今日はいい天気、', '散歩に行こう'])
  assert.equal(film.segments.map(({ under }) => under).join(' '), 'nice weather, a walk')
  assert.equal(parted('x', 0.5), null)
  assert.equal(done(newFilm('f', ''), [line(0, 4, '空'), { do: 'split', id: 's1', at: 2 }], 'hand').segments[1].text, '空')
  const over = done(newFilm('f', ''), [line(0, 4, 'a'), line(1, 1, 'b')], 'hand')
  assert.deepEqual([0.5, 1.5, 3, 4].map(time => captionAt(over, time)?.text), ['a', 'b', 'a', undefined])
})

test('a caption gone too soon, too large, or over her face is told of', () => {
  const film = done(newFilm('f', ''), [line(0, 0.5, 'これはとても長い言葉です'), line(1, 3, 'ok'), line(5, 2, 'a\nb\nc\nd'), line(7, 3, 'a\nb\nc', { under: 'd' })], 'hand')
  const face = { x: 860, y: 900, width: 200, height: 200 }
  const told = (face: ReturnType<Parameters<typeof captionsWrong>[4]>) => captionsWrong(film, 0, 10, segment => layOut(film, film.captions!, segment, measure), () => face).map(({ what, segments }) => [what, segments![0]])
  assert.deepEqual(told(null), [['caption_fast', 's1'], ['caption_large', 's3']])
  assert.ok(told(face).some(([what]) => what === 'caption_on_face'))
})

test('a caption that would lie over a face is at the other edge, all of a shot alike, and where it was put by hand it stays', () => {
  know('captions-test', { size: { width: 1000, height: 1500 }, face: { x: 380, y: 300, width: 240, height: 260 } })
  const pen = { font: '', measureText: (text: string) => ({ width: measure(text, pen.font) }) }
  const page = pen as never
  const shot = (kind: string, start: number, more = {}) => ({ do: 'add', segment: { row: 'camera', kind, start, duration: 4, ...more } }) as Step
  const begun: Film = { ...newFilm('f', ''), seconds: 12, figure: { key: 'a', package: 'captions-test', name: 'a' } }
  // Near, and aimed high: her chin is at the foot of the frame.
  const film = done(begun, [shot('whole', 0), shot('close', 4, { y: -0.3 }), line(1, 2, 'あ'), line(4.1, 1, 'い'), line(6, 1.5, 'さようなら、また明日')], 'hand')
  const seen = (film: Film) => film.segments.filter(({ row }) => row === 'caption').map(segment => { const { y, height } = laidOn(page, film, segment)!; return Math.round((y + height / 2) / film.frame.height * 10) / 10 })
  const plain = done(film, [{ do: 'film', set: { captions: { aside: false } } }], 'hand')
  assert.deepEqual(seen(plain), [0.9, 0.9, 0.9])
  assert.deepEqual(seen(film), [0.9, 0.1, 0.1])
  // A film of before is seen as it was, and is still of the version it was of.
  const { aside: _, ...before } = film.captions!
  const old = readFilm(JSON.parse(JSON.stringify({ ...film, version: 3, captions: before })))!.film
  assert.deepEqual([old.version, seen(old)], [3, [0.9, 0.9, 0.9]])
  // What is said in one shot is in one place, however long it is; one that comes a moment before the shot is of it already.
  const long = 'いつまでも忘れないでいてほしいと願っていたあの日の約束をもう一度だけここで聞かせてほしいと願っていたあの日の約束'
  for (const y of [-0.1, -0.2, -0.3]) {
    const three = done(begun, [shot('close', 0, { y }), line(0.5, 0.8, 'あ'), line(1.5, 1, long), line(3, 0.8, 'い')], 'hand')
    assert.equal(new Set(three.segments.filter(({ row }) => row === 'caption').map(segment => { const { y, height } = laidOn(page, three, segment)!; return y + height / 2 < 540 })).size, 1, String(y))
  }
  const early = done(begun, [shot('close', 0, { y: -0.3 }), shot('whole', 4), line(3.9, 1.5, 'あ'), line(6, 1, 'い')], 'hand')
  assert.deepEqual(seen(early), [0.9, 0.9])
  // Taken hold of beside a face it goes from there, not from where it would have been.
  const near = film.segments.filter(({ row }) => row === 'caption')[1]
  const put = done(film, [{ do: 'film', set: { captions: movedTo(film, film.captions!, laidOn(page, film, near)!, { x: 0, y: 200 }) } }], 'hand')
  assert.equal(put.captions!.aside, false)
  assert.ok(Math.abs(laidOn(page, put, near)!.y - laidOn(page, film, near)!.y - 200) < 2)
})

test('one caption may look otherwise and be somewhere else; the others stay as all are', () => {
  const pen = { font: '', measureText: (text: string) => ({ width: measure(text, pen.font) }) }
  const film = done({ ...newFilm('f', ''), seconds: 12 }, [line(1, 2, 'あ'), line(4, 2, 'い', { look: { size: 0.12, y: 0, colour: '#ff0000', spacing: 0.5 } }), line(7, 2, 'う', { look: {} })], 'hand')
  const [one, two, three] = film.segments
  assert.equal(three.look, undefined)
  const [a, b] = [one, two].map(each => laidOn(pen as never, film, each)!)
  assert.ok(a.y > 900 && b.y < 100)
  assert.equal(b.height, 2 * a.height)
  assert.deepEqual([lookOf(film, one).colour, lookOf(film, two).colour, lookOf(film, two).edge, lookOf(film, two).aside], ['#ffffff', '#ff0000', 'outline', false])
  // What is changed of all of them is changed of it but for what is its own.
  const all = done(film, [{ do: 'film', set: { captions: { edge: 'none', colour: '#00ff00', back: '#000000' } } }], 'hand')
  assert.deepEqual([lookOf(all, two).colour, lookOf(all, two).edge, lookOf(all, two).back, all.version], ['#ff0000', 'none', '#000000', 25])
  assert.throws(() => done(film, [{ do: 'change', id: two.id, set: { look: { vertical: true } } }], 'hand'), /text only/)
  const wide = layOut(film, { ...usualCaptions(film.frame), spacing: 1 }, { text: 'さよなら' }, measure)
  assert.equal(wide.width, layOut(film, usualCaptions(film.frame), { text: 'さよなら' }, measure).width * 7 / 4)
})
