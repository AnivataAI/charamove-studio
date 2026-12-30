// Words set in type for a scene to move: where each letter of a line goes, in rows or in columns, and what goes by itself
// with one written downwards. Part of the runtime (runtime.js); whoever writes a scene is told of it in guide.md.

/** What no row begins with, and what none ends with. */
const FOLLOWS = /^[\s\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々～〜!?…]/u
const OPENS = /([\p{Ps}\p{Pi}¿¡]|(^|\s)["'#@&*]+)$/u
/** Little words of two letters that go with the one before them; any of one letter does. */
const LITTLE = /^(から|まで|ので|のに|です|ます|ない|たい|って|だけ|ほど|より|でも|では|には|とは|へは|なら|たら|ても|とか|しか|など|れる|せる|てる|でる|たり|ながら|かな|よね|まま)$/u
/** Written downwards these lie on their side; these are moved within their square; and these are small in it. */
const TURNED = /^[ー～〜…‥—–\-_=:;：；｜|~→←\p{Ps}\p{Pe}]$/u
const STOPS = /^[、。，．]$/u
const SMALL = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]$/u
const PLAIN = /^(?![\uff00-\uffef])[!-~\p{Script=Latin}\p{Nd}’“”]\p{M}*$/u
/** The most rows a line is set on. */
const MOST_ROWS = 8

export const languageOf = (text, ja) => (/[\p{sc=Hiragana}\p{sc=Katakana}]/u.test(text) ? 'ja' : /\p{sc=Hangul}/u.test(text) ? 'ko' : /\p{sc=Han}/u.test(text) ? (ja ? 'ja' : 'zh') : 'en')

/** The letters of `text`, each with the marks that belong to it. */
const letterCutter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
export const lettersIn = text => Array.from(letterCutter.segment(text), ({ segment }) => segment)

const cutters = new Map()
/** `text` in the pieces that a row is not parted within: words, with the marks and the little words that follow them. */
export function piecesOf(text, language) {
  let cutter = cutters.get(language)
  if (!cutter) cutters.set(language, cutter = new Intl.Segmenter(language, { granularity: 'word' }))
  const found = []
  for (const { segment } of cutter.segment(text)) {
    const last = found.at(-1)
    if (last !== undefined && ((FOLLOWS.test(segment) && !(/^["'#@&*]/.test(segment) && /\s$/.test(last))) || OPENS.test(last) || (language === 'ja' && (/^\p{sc=Hiragana}$/u.test(segment) || LITTLE.test(segment))))) found[found.length - 1] = last + segment
    else found.push(segment)
  }
  return found
}

/** Which of `longs`, one after another, go on each of `count` rows, as even as they can be: where each row ends. */
function parted(longs, count) {
  const sums = [0]
  for (const long of longs) sums.push(sums.at(-1) + long)
  const even = sums.at(-1) / count
  let best = longs.map(() => null).concat({ cost: 0, ends: [] })
  for (let row = 0; row < count; row += 1) {
    best = best.map((_, from) => {
      let least = null
      for (let to = from + 1; to <= longs.length; to += 1) {
        const rest = best[to]
        if (!rest) continue
        const cost = rest.cost + (sums[to] - sums[from] - even) ** 2
        if (!least || cost < least.cost) least = { cost, ends: [to, ...rest.ends] }
      }
      return least
    })
  }
  return best[0]?.ends ?? null
}

/**
 * Where each letter of `text` goes in the room `width` × `height` about `x`, `y`: as large as `size` at most, on as many
 * rows as let it be largest. `wide` gives how wide a text is at 100 px. A row is a column where it goes `down`.
 */
export function typeset(text, { x, y, width, height, size, align, down, leading, gap, rows: most }, language, wide) {
  const [along, across] = down ? [height, width] : [width, height]
  /** Of each letter how far it takes one on, in shares of its size; `lies`: on its side with its word. */
  const far = (letter, lies) => (down && !lies ? (letter.trim() === '' ? 0.4 : 1) : wide(letter) / 100) + gap
  const lines = text.split('\n').map(line => line.trim()).filter(line => line !== '')
  if (lines.length === 0) return { letters: [], rows: 0, size: 0, x, y, width: 0, height: 0 }
  let word = 0
  const set = lines.map(line => piecesOf(line, language).map(piece => {
    const own = lettersIn(piece)
    const plain = own.filter(letter => PLAIN.test(letter))
    // One alone stands, and so do marks after what is no word of these letters.
    const lying = plain.length > 1 && plain.some(letter => !/^[!?]/.test(letter)) ? PLAIN : null
    const letters = own.map(letter => { const lies = lying?.test(letter) ?? false; return { text: letter, far: far(letter, lies), word, turned: down && (TURNED.test(letter) || lies) } })
    word += 1
    return letters
  }))
  const longOf = letters => letters.reduce((sum, letter) => sum + letter.far, 0)
  const ending = letters => { const end = letters.findLastIndex(({ text }) => text.trim() !== ''); return letters.slice(0, end + 1) }
  let best = null
  for (let each = 1; each <= MOST_ROWS; each += 1) {
    const rows = []
    for (const pieces of set) {
      const ends = parted(pieces.map(longOf), Math.min(each, pieces.length))
      ends.forEach((to, index) => rows.push(ending(pieces.slice(ends[index - 1] ?? 0, to).flat())))
    }
    if (best && (rows.length === best.rows.length || rows.length > Math.max(most, lines.length))) break
    const large = Math.min(size, along / Math.max(...rows.map(longOf)), across / (1 + (rows.length - 1) * leading))
    if (!best || large > best.large * 1.02) best = { rows, large }
  }
  const { rows, large } = best
  const longs = rows.map(row => longOf(row) * large)
  const [long, deep] = [Math.max(...longs), large * (1 + (rows.length - 1) * leading)]
  const letters = []
  rows.forEach((row, index) => {
    let at = (align === 'start' ? 0 : align === 'end' ? long - longs[index] : (long - longs[index]) / 2) - long / 2
    // The first column is the one to the right.
    const side = (down ? -1 : 1) * (-deep / 2 + large * (0.5 + index * leading))
    row.forEach(({ text, far, word, turned }, column) => {
      const half = far * large / 2
      if (text.trim() !== '') letters.push({ text, x: x + (down ? side : at + half), y: y + (down ? at + half : side), size: large, width: down ? large : half * 2, height: down ? half * 2 : large, row: index, column, word, index: letters.length, turned, ...(down && STOPS.test(text) ? { dx: 0.58, dy: -0.58 } : down && SMALL.test(text) ? { dx: 0.1, dy: -0.1 } : { dx: 0, dy: 0 }) })
      at += half * 2
    })
  })
  return { letters, rows: rows.length, size: large, x, y, width: down ? deep : long, height: down ? long : deep }
}
