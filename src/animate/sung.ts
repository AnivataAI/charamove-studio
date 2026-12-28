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
