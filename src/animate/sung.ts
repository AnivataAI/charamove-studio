// When each letter of a line is said or sung.

import type { Segment } from './document.ts'
import type { Letter } from '../scenes/sense.js'
import { endOf } from './document.ts'
import { lettersIn } from '../scenes/type.js'

/** The mouth begins a little before what is heard. */
const SOONER = 0.15

/** How long each letter that is no space takes to say, by the others: a kana one, a kanji as many as it is read with. */
export function weightsOf(text: string, readings: Readonly<Record<string, string>> = {}): number[] {
  const letters = lettersIn(text)
  const read = Object.keys(readings).sort((a, b) => b.length - a.length)
  const weights: number[] = letters.map(letter => (/^[ゃゅょぁぃぅぇぉャュョァィゥェォ]$/.test(letter) ? 0 : /^\p{P}+$/u.test(letter) ? 0 : /^\p{sc=Han}/u.test(letter) ? 1.7 : letter > '\u2E80' ? 1 : 0.5))
  for (let index = 0; index < letters.length; index += 1) {
    const rest = letters.slice(index).join('')
    const word = read.find(word => word !== '' && rest.startsWith(word))
    if (word === undefined) continue
    const long = lettersIn(word).length
    weights.fill(weightsOf(readings[word]).reduce((sum, each) => sum + each, 0) / long, index, index + long)
    index += long - 1
  }
  return weights.filter((_, index) => letters[index].trim() !== '')
}

/** The letters of a line, each with when it is said: by how the mouth goes meanwhile, one after another, or where it does not, evenly. `until`: what is said from then on is of the next line; `weights`: how long each takes by the others, where they are not alike. */
export function letterTimes(line: Segment, mouth: readonly Segment[], until?: number, weights?: readonly number[]): { letters: Letter[], timed: boolean } {
  const ends = until ?? endOf(line)
  const letters = lettersIn(line.text!).filter(letter => letter.trim() !== '')
  const said = mouth.filter(({ start, who }) => who === line.who && start >= line.start - SOONER && start < ends)
    .flatMap(({ text, start, duration }) => [...text!].map((_, index, all) => [start + duration * index / all.length, start + duration * (index + 1) / all.length]))
  const at = (share: number) => {
    if (said.length === 0) return line.start + (until === undefined ? line.duration : until - line.start) * share
    const place = Math.min(said.length - 1e-9, share * said.length)
    const [from, to] = said[Math.floor(place)]
    return Math.min(ends, Math.max(line.start, from + (to - from) * (place % 1)))
  }
  const all = weights?.reduce((sum, each) => sum + each, 0) || 0
  let gone = 0
  const shares = all > 0 ? weights!.map(each => [gone / all, (gone += each) / all]) : letters.map((_, index) => [index / letters.length, (index + 1) / letters.length])
  return { letters: letters.map((text, index) => ({ text, start: at(shares[index][0]), end: at(shares[index][1]) })), timed: said.length > 0 }
}

/** What the mouth says of a kana: as it sounds, without what only lengthens or doubles. */
const heardAs = (kana: string) => [...kana.normalize('NFKC')].map(each => (/[ァ-ヶ]/.test(each) ? String.fromCharCode(each.charCodeAt(0) - 0x60) : each)).filter(each => !/[ゃゅょぁぃぅぇぉっー]/.test(each)).map(each => ({ は: 'わ', へ: 'え', を: 'お', づ: 'ず', ぢ: 'じ' })[each] ?? each)
const ROWS = ['あかさたなはまやらわがざだばぱ', 'いきしちにひみりぎじびぴ', 'うくすつぬふむゆるぐずぶぷ', 'えけせてねへめれげでべぺ', 'おこそとのほもよろごぞどぼぽ']
const rowOf = (kana: string) => ROWS.findIndex(row => row.includes(kana))

/**
 * When each letter that is no space of a Japanese line begins, by what is said about then: its kana are looked for in turn among those the mouth says,
 * so that what it says of the lines before and after is passed over. Null where too little of it is found. `until`: when the next line begins.
 */
export function kanaTimes(line: Segment, mouth: readonly Segment[], until: number, readings: Readonly<Record<string, string>> = {}): number[] | null {
  const letters = lettersIn(line.text!).filter(letter => letter.trim() !== '')
  if (!letters.some(letter => /[\u3041-\u30fa]/.test(letter))) return null
  const read = Object.keys(readings).filter(word => word !== '').sort((a, b) => b.length - a.length)
  /** The kana asked for, each with the place among the letters where it begins. */
  const asked: { kana: string, place: number }[] = []
  for (let index = 0; index < letters.length;) {
    const rest = letters.slice(index).join('')
    const word = read.find(word => rest.startsWith(word)) ?? letters[index]
    const long = lettersIn(word).length
    const own = readings[word] ?? word
    const kana = /^\p{P}+$/u.test(own) ? [] : /[\u3041-\u30fa]/.test(own) ? heardAs(own) : ['?', '?']
    asked.push(...kana.map((each, place) => ({ kana: each, place: index + long * place / kana.length })))
    index += long
  }
  const said = mouth.filter(({ start, duration, who }) => who === line.who && start + duration > line.start - 0.45 && start < until + 0.2)
    .flatMap(({ text, start, duration }) => heardAs(text!).map((kana, index, all) => ({ kana, start: start + duration * index / all.length })))
  if (asked.length === 0 || said.length === 0) return null
  const alike = (a: string, b: string) => (a === b ? 2 : a === '?' ? 0.3 : rowOf(a) >= 0 && rowOf(a) === rowOf(b) ? 0.6 : -1)
  // What is said before the first and after the last of them costs nothing.
  const GAP = -0.7
  const best = Array.from({ length: asked.length + 1 }, (_, a) => new Float64Array(said.length + 1).fill(a * GAP))
  for (let a = 1; a <= asked.length; a += 1) for (let b = 1; b <= said.length; b += 1) best[a][b] = Math.max(best[a - 1][b - 1] + alike(asked[a - 1].kana, said[b - 1].kana), best[a - 1][b] + GAP, best[a][b - 1] + (a === asked.length ? 0 : GAP))
  const found: { place: number, start: number }[] = []
  let same = 0
  for (let [a, b] = [asked.length, said.length]; a > 0 && b > 0;) {
    if (best[a][b] === best[a - 1][b - 1] + alike(asked[a - 1].kana, said[b - 1].kana)) {
      if (asked[a - 1].kana === said[b - 1].kana) same += 1
      found.unshift({ place: asked[a - 1].place, start: said[b - 1].start })
      a -= 1
      b -= 1
    } else if (best[a][b] === best[a - 1][b] + GAP) a -= 1
    else b -= 1
  }
  if (same < 0.5 * asked.filter(({ kana }) => kana !== '?').length || same === 0) return null
  // Those between two that were found come between them.
  const after = found.at(-1)!
  const points = [...(found[0].place > 0 ? [{ place: 0, start: Math.min(line.start, found[0].start) }] : []), ...found, ...(after.place < letters.length ? [{ place: letters.length, start: Math.max(until, after.start) }] : [])]
  return letters.map((_, index) => {
    const next = Math.max(1, points.findIndex(({ place }) => place > index))
    const [from, to] = [points[next - 1], points[next]]
    return Math.max(line.start, Math.min(until, from.start + (to.start - from.start) * (index - from.place) / (to.place - from.place)))
  })
}
