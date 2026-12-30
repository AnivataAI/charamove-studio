import assert from 'node:assert/strict'
import { kanaTimes } from './sung.ts'
import { test } from 'node:test'
import { facesIn, know } from './aside.ts'
import { captionsAmong, captionsAt, captionsOf, draggedTo, drawCaptions, laidBelow, laidOn, layOut, lookOf, movedTo, parted } from './captions.ts'
import { captionsWrong } from './checking.ts'
import { done, Refused, type Step } from './commands.ts'
import { type Film, newFilm, readFilm, usualCaptions } from './document.ts'
import { barred, roomFor } from './room.ts'
import { linesOf } from './speech.ts'
import { weightsOf } from './sung.ts'
import { phrasesOf } from './arranged.ts'
import { copied } from './arrange.ts'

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
  // Korean is parted at its spaces alone, and in letters of its own.
  const korean = '우리 함께 바다를 보러 가자, 카메라와 겉옷도 꼭 챙겨 와'
  const { rows: parts } = rowsOf(film, korean)
  assert.ok(parts.length > 1 && parts.every(({ font }) => font.includes('"Malgun Gothic"')))
  assert.equal(parts.map(({ text }) => text).join(' '), korean)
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

test('a caption cut in two says a part in each; of two at once both are seen', () => {
  const film = done(newFilm('f', ''), [line(0, 4, '今日はいい天気、散歩に行こう', { under: 'nice weather, a walk' }), { do: 'split', id: 's1', at: 2 }], 'hand')
  assert.deepEqual(film.segments.map(({ text }) => text), ['今日はいい天気、', '散歩に行こう'])
  assert.equal(film.segments.map(({ under }) => under).join(' '), 'nice weather, a walk')
  assert.equal(parted('x', 0.5), null)
  assert.equal(done(newFilm('f', ''), [line(0, 4, '空'), { do: 'split', id: 's1', at: 2 }], 'hand').segments[1].text, '空')
  const over = done(newFilm('f', ''), [line(0, 4, 'a'), line(1, 1, 'b')], 'hand')
  assert.deepEqual([0.5, 1.5, 3, 4].map(time => captionsAt(over, time).map(({ text }) => text).join('')), ['a', 'ab', 'a', ''])
  // One that only runs into the next gives way to it.
  const into = done(newFilm('f', ''), [line(0, 1.2, 'a'), line(1, 1, 'b')], 'hand')
  assert.deepEqual([0.9, 1.1, 1.5].map(time => captionsAt(into, time).map(({ text }) => text).join('')), ['a', 'b', 'b'])
})

test('two captions there at once are one above the other, and neither jumps as the other comes or goes', () => {
  const pen = { font: '', measureText: (text: string) => ({ width: measure(text, pen.font) }) }
  const page = pen as never
  const made = (...steps: Step[]) => done({ ...newFilm('f', ''), seconds: 12 }, steps, 'hand')
  const laid = (film: Film) => film.segments.map(segment => laidOn(page, film, segment)!)
  const film = made(line(0, 4, 'a'), line(1, 5, 'b'), line(5, 3, 'c'), line(8, 2, 'd'))
  const [a, b, c, d] = laid(film)
  assert.ok(Math.abs(b.y + b.height - a.y) < 0.01, 'above the one before')
  assert.deepEqual([c.y, d.y], [a.y, a.y], 'where there is room again they are in their place')
  assert.ok(Math.abs(b.rows[0].y - b.y - (a.rows[0].y - a.y)) < 0.01)
  // At the top they go down; three at once are three.
  const top = laid(done(film, [{ do: 'film', set: { captions: { y: 0 } } }], 'hand'))
  assert.ok(Math.abs(top[0].y + top[0].height - top[1].y) < 0.01)
  const three = laid(made(line(0, 4, 'a'), line(0, 4, 'b'), line(1, 3, 'c'))).map(({ y }) => y)
  assert.ok(three[0] > three[1] && three[1] > three[2])
  // One put somewhere by hand stays, and is kept off by the other, whichever begins first.
  const own = laid(made(line(0, 4, 'a'), line(1, 3, 'b', { look: { y: 1 } })))
  assert.equal(own[1].off, undefined)
  assert.ok(Math.abs(own[0].y + own[0].height - own[1].y) < 0.01)
  // Those at either side are in no one's way.
  assert.equal(laid(made(line(0, 4, 'a', { look: { x: 0, y: 1 } }), line(1, 3, 'b', { look: { x: 1, y: 1 } }))).some(({ off }) => off), false)
  // Taken hold of, all go by as much as it does.
  const put = done(film, [{ do: 'film', set: { captions: movedTo(film, film.captions!, b, { x: 0, y: -200 }) } }], 'hand')
  assert.ok(laid(put).every((each, index) => Math.abs(each.y - [a, b, c, d][index].y + 200) < 2))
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
  assert.throws(() => done(film, [{ do: 'change', id: two.id, set: { look: { align: 'left' } } }], 'hand'), /text only/)
  const wide = layOut(film, { ...usualCaptions(film.frame), spacing: 1 }, { text: 'さよなら' }, measure)
  assert.equal(wide.width, layOut(film, usualCaptions(film.frame), { text: 'さよなら' }, measure).width * 7 / 4)
})

/** A page to draw on that keeps what was written, how much of it is seen, and where. */
const paper = () => {
  const written: { text: string, alpha: number, x: number, y: number }[] = []
  let [dx, dy] = [0, 0]
  const page = {
    written, font: '', globalAlpha: 1, canvas: { width: 1920, height: 1080 },
    save() {}, restore() {}, beginPath() {}, rect() {}, fill() {}, rotate() {}, translate(x: number, y: number) { [dx, dy] = [x, y] }, setTransform() { [dx, dy] = [0, 0] }, getTransform: () => ({ a: 1, b: 0 }),
    measureText: (text: string) => ({ width: measure(text, page.font) }),
    strokeText() {}, fillText(text: string, x: number, y: number) { written.push({ text, alpha: Math.round(page.globalAlpha * 100) / 100, x: x + dx, y: y + dy }) },
  }
  return page
}
const inside = (film: Film, { x, y, width, height }: { x: number, y: number, width: number, height: number }) => x >= -0.01 && y >= -0.01 && x + width <= film.frame.width + 0.01 && y + height <= film.frame.height + 0.01

test('the phrases of a caption each have a place: in rows, in steps, one large, on either side; along or down; and all of it stays in the frame', () => {
  for (const frame of [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }]) {
    const film = done({ ...newFilm('f', ''), frame: { ...newFilm('f', '').frame, ...frame }, seconds: 12 }, [line(1, 2, 'まどのむこう　電車がとおる', { under: '窗外有电车经过' })], 'hand')
    const [one] = film.segments
    for (const arrange of ['rows', 'steps', 'big', 'sides'] as const) for (const vertical of [false, true]) for (const size of [0.08, 0.4]) for (const x of [0, 0.5, 1]) {
      const laid = laidOn(paper() as never, film, { ...one, look: { arrange, vertical, size, x, y: 0.5 } })!
      assert.ok(inside(film, laid), `${arrange} ${vertical} ${size} ${x} ${JSON.stringify([laid.x, laid.y, laid.width, laid.height])}`)
      assert.equal(laid.rows.filter(({ under }) => !under).map(({ text }) => text).join(''), 'まどのむこう電車がとおる')
      assert.equal(laid.rows.filter(({ under }) => under).length, 1)
      const boxes = laid.rows.map(row => (row.turned ? { x: row.x + (row.width - row.size) / 2, y: row.y - row.width / 2, width: row.size, height: row.width } : { x: row.x, y: row.y - row.size / 2, width: row.width, height: row.size }))
      for (const box of boxes) assert.ok(inside(film, box), `${arrange} ${vertical} ${size} ${JSON.stringify(box)}`)
      // None lies on another.
      for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) assert.ok(Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) < 0.5 || Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) < 0.5, `${arrange} ${vertical}`)
    }
  }
  const film = done({ ...newFilm('f', ''), seconds: 12 }, [line(1, 2, 'ひだりに　みぎ')], 'hand')
  const look = (look: object) => laidOn(paper() as never, film, { ...film.segments[0], look: { size: 0.1, x: 0.5, y: 0.5, ...look } })!.rows
  const [first, second] = look({ arrange: 'steps' })
  assert.ok(second.x > first.x && second.y > first.y)
  const [large, small] = look({ arrange: 'big' })
  assert.ok(small.size < large.size / 2)
  const [left, right] = look({ arrange: 'sides' })
  assert.ok(left.x + left.width < 960 * 0.9 && right.x > 960 * 1.1)
  // Columns are read from the right, and so are the two sides.
  const down = look({ vertical: true })
  assert.ok(down[0].x > down.at(-1)!.x && down[1].y > down[0].y)
  const beside = look({ vertical: true, arrange: 'sides' })
  assert.ok(beside[0].x > 960 && beside.at(-1)!.x < 960)
})

test('of two there at once, the one that is dragged stays under the pointer all the way', () => {
  const page = { font: '', measureText: (text: string) => ({ width: measure(text, page.font) }) }
  const pen = page as never
  for (const frame of [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }, { width: 3840, height: 2160 }]) {
    for (const look of [undefined, { colour: '#102030' }]) {
      const film = done({ ...newFilm('f', ''), frame: { ...newFilm('f', '').frame, ...frame }, seconds: 12 }, [line(0, 4, 'a'), line(1, 4, 'b', look ? { look } : {})], 'hand')
      const [a, b] = film.segments
      const was = laidOn(pen, film, b)!
      for (let by = 0; by > -(was.y - 0.15 * frame.height); by -= 0.01 * frame.height) {
        const to = draggedTo(pen, film, b, was, { x: 0, y: by })
        const now = done(film, [look ? { do: 'change', id: b.id, set: { look: { ...look, x: to.x, y: to.y } } } : { do: 'film', set: { captions: to } }], 'hand')
        const [one, two] = now.segments.map(segment => laidOn(pen, now, segment)!)
        assert.ok(Math.abs(two.y - was.y - by) < 0.0015 * frame.height, `${frame.height} ${by}: ${two.y - was.y}`)
        assert.ok(Math.min(one.y + one.height, two.y + two.height) - Math.max(one.y, two.y) < 0.002 * frame.height)
      }
      // To the side the other stays where it is.
      const to = draggedTo(pen, film, b, was, { x: -0.1 * frame.width, y: 0 })
      if (look) assert.equal(laidOn(pen, done(film, [{ do: 'change', id: b.id, set: { look: { ...look, x: to.x, y: to.y } } }], 'hand'), a)!.off, undefined)
    }
  }
})

test('one that is dragged is as near the pointer as it can be, beside a longer one or past one that stays', () => {
  const page = { font: '', measureText: (text: string) => ({ width: measure(text, page.font) }) }
  const pen = page as never
  const long = 'さようならまた明日いつまでも忘れないでさようならまた明日いつまでも忘れないで'
  const films: [Step[], number][] = [
    [[line(0, 4, long), line(1, 4, 'b')], 1],
    [[line(0, 4, 'a'), line(1, 4, long)], 1],
    [[line(0, 4, 'a'), line(1, 4, 'p', { look: { y: 0.5 } })], 0],
  ]
  for (const [steps, held] of films) {
    const film = done({ ...newFilm('f', ''), seconds: 12 }, steps, 'hand')
    const segment = film.segments[held]
    const was = laidOn(pen, film, segment)!
    const at = (captions: object) => laidOn(pen, { ...film, captions: { ...film.captions!, ...captions } }, segment)!.y
    const all = Array.from({ length: 1001 }, (_, index) => at({ y: index / 1000, aside: false }))
    for (let y = 60; y + was.height < 1020; y += 12) {
      const best = Math.min(...all.map(one => Math.abs(one - y)))
      const far = Math.abs(at(draggedTo(pen, film, segment, was, { x: 0, y: y - was.y })) - y)
      assert.ok(far <= best + 2, `${held} at ${y}: ${far}, not ${best}`)
    }
  }
})

test('each caption that runs into the next for as long as a film may go is laid out', () => {
  const page = { font: '', measureText: (text: string) => ({ width: measure(text, page.font) }) }
  const pen = page as never
  const film = { ...done(newFilm('f', ''), [line(0, 1, 'w')], 'hand'), seconds: 5000, segments: Array.from({ length: 4000 }, (_, index) => ({ id: `s${index}`, row: 'caption', kind: 'line', amount: 1, text: 'w', start: index, duration: 1.8 })) } as never as Film
  const first = laidOn(pen, film, film.segments[0])!
  const last = laidOn(pen, film, film.segments[3999])!
  assert.ok(Math.abs(last.y - first.y) <= first.height + 2)
})

test('a caption moved for another keeps off the face too where there is room', () => {
  const page = { font: '', measureText: (text: string) => ({ width: measure(text, page.font) }) }
  know('beside', { size: { width: 1000, height: 1500 }, face: { x: 380, y: 300, width: 240, height: 260 } } as never)
  const film = done({ ...newFilm('f', ''), seconds: 6, figure: { key: 'a', package: 'beside', name: 'a' } } as never, [{ do: 'add', segment: { row: 'camera', kind: 'close', start: 0, duration: 6, y: -0.1 } } as Step, line(0.5, 4, 'さようならまた明日'), line(1, 4, 'いつまでも忘れないで')], 'hand')
  const head = facesIn(film, 0, 6)[0]
  const [brow, chin] = [(head.y + 0.22 * head.height) * film.frame.height, (head.y + 0.96 * head.height) * film.frame.height]
  const laid = film.segments.filter(({ row }) => row === 'caption').map(segment => laidOn(page as never, film, segment)!)
  for (const { y, height } of laid) assert.ok(y + height <= brow + 1 || y >= chin - 1, `${y} ${y + height}, ${brow} ${chin}`)
})

test('letters go on coming as they are sung when another caption is seen beside them', () => {
  const alone = done({ ...newFilm('f', ''), seconds: 12 }, [line(0, 8, 'あいうえおかきく', { look: { comes: 'sung' } })], 'hand')
  const seen = (film: Film) => { const on = paper(); drawCaptions(on as never, film, 1.9); return on.written.filter(({ text }) => 'あいうえおかきく'.includes(text)).length }
  assert.equal(seen(done(alone, [line(2, 6, 'さ')], 'hand')), seen(alone))
  // Where she is heard, what comes once the next has begun is not this one's.
  const sings = [0, 0.5, 1, 1.5, 2, 2.5].map(start => ({ do: 'add', segment: { row: 'mouth', kind: 'a', start, duration: 0.5, text: start < 2 ? 'la' : 'da' } }) as Step)
  const shown = (long: number) => { const on = paper(); drawCaptions(on as never, done({ ...newFilm('f', ''), seconds: 12 }, [...sings, line(0, long, 'abcd', { look: { comes: 'sung' } }), line(2, 2, 'x')], 'hand'), 1.8); return on.written.filter(({ text }) => 'abcd'.includes(text)).length }
  assert.deepEqual([shown(2), shown(2.5), shown(3)], [4, 4, 4])
})

test('those with places of their own are seen beside others, with what they mean in one place', () => {
  const film = done({ ...newFilm('f', ''), seconds: 12 }, [
    line(1, 6, 'あ', { under: 'a', look: { arrange: 'rows', x: 0, y: 0 } }), line(3, 4, 'い', { under: 'b', look: { arrange: 'rows', x: 1, y: 0.3 } }), line(4, 1, 'う'), line(4.2, 1, 'え'),
    { do: 'film', set: { captions: { below: { x: 0.5, y: 1, size: 0.04 } } } },
  ], 'hand')
  assert.equal(film.version, 32)
  assert.deepEqual([2, 3.5, 4.1, 4.5].map(time => captionsAt(film, time).map(({ text }) => text).join('')), ['あ', 'あい', 'あいう', 'あいうえ'])
  const seen = paper()
  drawCaptions(seen as never, film, 3.5)
  assert.deepEqual(seen.written.map(({ text }) => text), ['あ', 'い', 'b'])
  assert.equal(laidBelow(paper() as never, done(film, [{ do: 'change', id: film.segments[1].id, set: { look: { arrange: 'rows', colour: '#102030' } } }], 'hand'), 3.5)!.look.colour, '#102030')
  assert.ok(seen.written[2].y > 980 && Math.abs(seen.written[2].x - 960) < 30)
  // One dragged there goes over the others; none is cut short for it, and it for none.
  assert.deepEqual(roomFor(film, { ...film.segments[1], start: 1.5 }), [])
  assert.deepEqual(barred(film, new Set([film.segments[0].id])), [])
  const again = JSON.parse(JSON.stringify(film)) as Film
  assert.deepEqual(JSON.parse(JSON.stringify(readFilm(again)!.film)).captions, again.captions)
  for (const wrong of [{ arrange: 'circle' }, { comes: 'late' }, { behind: 1 }, { below: { x: 0.5, y: 1, size: 0.04 } }]) assert.throws(() => done(film, [{ do: 'change', id: film.segments[0].id, set: { look: wrong as never } }], 'hand'), Refused)
  for (const wrong of [{ x: 0.5, y: 1 }, { x: 0.5, y: 2, size: 0.04 }, { x: 0.5, y: 1, size: 0.04, z: 1 }]) assert.throws(() => done(film, [{ do: 'film', set: { captions: { below: wrong as never } } }], 'hand'), /below/)
})

test('letters come as they are sung, those of a page each with their own line; and some lie behind her', () => {
  const sung = (start: number, text: string) => ({ do: 'add', segment: { row: 'mouth', kind: 'a', start, duration: 0.5, text } }) as Step
  const film = done({ ...newFilm('f', ''), seconds: 12 }, [
    line(1, 6, 'あい　うえ', { look: { arrange: 'steps', comes: 'sung' } }), line(4, 3, 'お', { look: { arrange: 'rows', comes: 'sung', behind: true, x: 0, y: 0 } }),
    ...['あ', 'い', 'う', 'え'].map((text, index) => sung(1.5 + index * 0.5, text)), sung(4.5, 'お'),
  ], 'hand')
  const at = (time: number, behind = false) => { const page = paper(); drawCaptions(page as never, film, time, behind); return page.written.map(({ text, alpha }) => `${text}${alpha}`).join(' ') }
  assert.equal(at(1.2), '')
  assert.equal(at(1.55), 'あ0.5')
  assert.equal(at(2.55), 'あ1 い1 う0.5')
  assert.equal(at(3.9), 'あ1 い1 う1 え1')
  assert.equal(at(4.2, true), '')
  assert.equal(at(4.9, true), 'お1')
  assert.equal(at(4.9), 'あ1 い1 う1 え1')
})

test('a letter takes as long as it is read', () => {
  assert.deepEqual(weightsOf('きゃっ　空！'), [1, 0, 1, 1.7, 0])
  assert.deepEqual(weightsOf('図書館の空', { 図書館: 'としょかん', 空: 'そら', 館: 'やかた' }).map(each => Math.round(each * 100) / 100), [1.33, 1.33, 1.33, 1, 2])
})

test('what phrases with places of their own do to what is beside them', () => {
  const base = newFilm('f', '')
  const sung = (start: number, text: string) => ({ do: 'add', segment: { row: 'mouth', kind: 'a', start, duration: 0.5, text } }) as Step
  // What a line means is there from its first letter on.
  const one = done({ ...base, seconds: 12 }, [line(1, 6, 'あい', { under: 'abc', look: { comes: 'sung' } }), sung(1.5, 'あ'), sung(4.5, 'い')], 'hand')
  const page = paper()
  drawCaptions(page as never, one, 1.9)
  assert.deepEqual(page.written.map(({ text }) => text), ['あ', 'abc'])
  // Made again, lines go beside one that was made longer; and one copied over another leaves it whole.
  const rows = done({ ...base, seconds: 20 }, [{ do: 'film', set: { captions: { arrange: 'rows' } } }, line(1, 2, 'あ'), line(8, 6, 'い')], 'hand')
  const fresh = [1, 3, 5].map(start => ({ row: 'caption', kind: 'line', start, duration: 2, text: `${start}` })) as never
  assert.equal(captionsAmong(fresh, [{ ...rows.segments[0], duration: 6, locked: true }], 0, Infinity, rows).length, 3)
  const { steps } = copied(rows, [rows.segments[0]], 9)
  assert.deepEqual(done(rows, steps, 'hand').segments.map(({ start, duration }) => [start, duration]), [[1, 2], [8, 6], [9, 2]])
  // Spaces part what is written without them, not words.
  assert.deepEqual(phrasesOf('사랑해 너를 정말'), ['사랑해 너를 정말'])
  assert.deepEqual(phrasesOf('Love you 君'), ['Love you', '君'])
  assert.deepEqual(phrasesOf('あ い\nう　え'), ['あ', 'い', 'う', 'え'])
})

test('one behind whoever is there covers no face, nor does it move the others', () => {
  know('behind-test', { size: { width: 1000, height: 1500 }, face: { x: 380, y: 300, width: 240, height: 260 } } as never)
  const base = { ...newFilm('f', ''), seconds: 12, figure: { package: 'behind-test', key: 'a', name: 'x' }, stand: { x: 0.5, y: 1.3, size: 1 } } as Film
  const of = (more: Step[]) => done(base, [line(1, 2, 'こんにちは、げんき'), ...more, { do: 'film', set: { captions: { aside: true, y: 0.5 } } }], 'hand')
  const top = (film: Film, index = 0) => Math.round(laidOn(paper() as never, film, film.segments[index])!.y)
  const both = of([line(4, 2, 'ひだりに　みぎ', { look: { behind: true, size: 0.3 } })])
  assert.ok(top(of([])) > 800)
  assert.equal(top(both), top(of([])))
  assert.ok(Math.abs(top(both, 1) + laidOn(paper() as never, both, both.segments[1])!.height / 2 - 540) < 1)
})

test('those with places of their own go where they are dragged, and one put right in the words stays the line it was', () => {
  const base = newFilm('f', '')
  for (const y of [0, 0.5]) {
    const film = done({ ...base, seconds: 12 }, [line(1, 2, 'ひだりに　みぎ', { under: 'left and right', look: { arrange: 'sides', x: 0.5, y } })], 'hand')
    const [one] = film.segments
    const at = (look: object) => laidOn(paper() as never, film, { ...one, look: { ...one.look, ...look } })!
    assert.ok(Math.abs(at(movedTo(film, lookOf(film, one), at({}), { x: 0, y: 10 })).rows[0].y - at({}).rows[0].y - 10) < 1)
  }
  const rows = done({ ...base, seconds: 20 }, [{ do: 'film', set: { captions: { x: 0.5 } } }], 'hand')
  const fresh = [1, 3, 5].map(start => ({ row: 'caption', kind: 'line', start, duration: 2, text: `${start}` })) as never
  const put = { id: 's9', row: 'caption', kind: 'line', start: 1, duration: 6, text: 'x', source: 'auto', locked: true, of: { text: 'x', start: 1 }, look: { arrange: 'rows', x: 0, y: 0 } } as never
  assert.deepEqual(captionsAmong(fresh, [put], 0, Infinity, rows).map(({ start }) => start), [3, 5])
})

test('letters that come as they are sung come with their own kana, not with those of the lines beside', () => {
  const mouth = [['さ', 0.7], ['だたら', 1], ['ねえ', 2.2], ['う', 3.6], ['ご', 3.8]].map(([text, start]) => ({ row: 'mouth', kind: 'a', text, start, duration: text === 'だたら' ? 0.9 : 0.2 })) as never
  const asked = { row: 'caption', kind: 'line', text: 'だったら　ねえ', start: 1, duration: 3 } as never
  const near = (found: number[] | null, wanted: number[]) => assert.ok(found?.length === wanted.length && found.every((at, index) => Math.abs(at - wanted[index]) < 0.02), `${found}`)
  near(kanaTimes(asked, mouth, 4), [1, 1.15, 1.3, 1.6, 2.2, 2.3])
  // A kanji takes as many as it is read with; one without a reading comes between those beside it.
  const flowers = [['は', 1], ['な', 1.3], ['が', 1.6], ['さ', 2], ['く', 2.5]].map(([text, start]) => ({ row: 'mouth', kind: 'a', text, start, duration: 0.3 })) as never
  const line = { row: 'caption', kind: 'line', text: '花が咲く', start: 1, duration: 3 } as never
  near(kanaTimes(line, flowers, 4, { 花: 'はな', 咲: 'さ' }), [1, 1.6, 2, 2.5])
  const guessed = kanaTimes(line, flowers, 4)!
  assert.ok(guessed[1] === 1.6 && guessed[2] > 1.6 && guessed[2] < 2.5 && guessed[3] === 2.5)
  const sky = [['き', 1], ['み', 1.3], ['と', 1.6], ['そ', 2.4], ['ら', 2.7], ['え', 3]].map(([text, start]) => ({ row: 'mouth', kind: 'a', text, start, duration: 0.3 })) as never
  near(kanaTimes({ ...line as object, text: '君と　空へ' } as never, sky, 4, { '君と　空へ': 'きみと　そらへ' }), [1, 1.45, 2.4, 2.85])
  // One sung twice over does not go by the second, and what makes no sound of its own does not wait for the next line.
  const again = [['ららら', 1.04], ['ららら', 2.24]].map(([text, start]) => ({ row: 'mouth', kind: 'a', text, start, duration: 1.1 })) as never
  near(kanaTimes({ ...line as object, text: 'ラララ', duration: 1.2 } as never, again, 2.2), [1.04, 1.407, 1.773])
  const over = [['さ', 1], ['く', 1.3], ['ら', 1.6]].map(([text, start]) => ({ row: 'mouth', kind: 'a', text, start, duration: 0.3 })) as never
  near(kanaTimes({ ...line as object, text: 'さくらー。', duration: 9 } as never, over, 10), [1, 1.3, 1.6, 1.9, 2])
  // Nothing of it is heard, or it is not Japanese: they are shared out as before.
  assert.equal(kanaTimes({ ...line as object, start: 20 } as never, flowers, 23), null)
  assert.equal(kanaTimes({ ...line as object, text: '放学时的天空' } as never, flowers, 4), null)
})
