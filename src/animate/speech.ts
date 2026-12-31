// What is said, as sounds and as shapes of the mouth: Japanese by its kana, Chinese by its pinyin,
// Korean by its letters as they sound together, English by how a dictionary has it. Kanji are read by the shell before this (host.readings).

import type { Unit } from './align.ts'
import type { Words } from './document.ts'
import type { Mouth } from './mouthShapes.ts'
import { koreanSaid, syllableOf } from './korean.ts'

/** A sound of what is said. */
export interface Said extends Unit {
  /** The shape the mouth takes for it; null: it goes on as it was. */
  shape: Mouth | null
  /** What it is of, as it was written: on the first vowel of each. */
  text?: string
  /** The line it is in. */
  line: number
}

export interface Line {
  text: string
  /** When it begins, where the text says (LRC, SRT), seconds; and when it ends. */
  at?: number
  until?: number
}

const PAUSE: Omit<Said, 'line'> = { sound: '_', usual: 0.1, least: 6, skip: 25, shape: null }
const vowel = (sound: 'a' | 'i' | 'u' | 'e' | 'o', text?: string, usual = 1): Omit<Said, 'line'> => ({ sound, usual, least: 3, shape: sound, text })
const sound = (kind: 'M' | 'T' | 'D' | 'S' | 'R', shape: Mouth | null, usual = 0.06): Omit<Said, 'line'> => ({ sound: kind, usual, least: 2, shape })
type Piece = Omit<Said, 'line'>

/** Korean's letters, whole or in their parts. */
const HANGUL = /[\u1100-\u11FF\u3131-\u318E\uAC00-\uD7A3]/
/** What language a text is in, by its letters. */
export function languageOf(text: string): Words['language'] {
  return /[ぁ-ヿ]/.test(text) ? 'ja' : HANGUL.test(text) ? 'ko' : /[\u3400-\u9FFF]/.test(text) ? 'zh' : 'en'
}

const timeOf = (hours: string | undefined, minutes: string, seconds: string) => Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds.replace(/[,:]/, '.'))
/** A line of an SRT that says from when to when. */
const CUE = /^\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2}[,.]\d{1,3})\s*-->\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2}[,.]\d{1,3})/

const CUE_REFERENCES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': '\u00a0', '&lrm;': '\u200e', '&rlm;': '\u200f',
}

/** Whether two rows are of one language. A few kanji may only be a part of what is said in Japanese. */
function isOne(a: string, b: string): boolean {
  const [one, two] = [languageOf(a), languageOf(b)]
  return one === two || ([one, two].every(each => each === 'ja' || each === 'zh') && (one === 'zh' ? a : b).length < 4)
}

/**
 * The lines of an SRT, one for each of its times. Where at least half of those with several rows have them in other
 * languages, a row of another language is a line of its own, with the same time; else they are one line's.
 */
function cuesOf(text: string): Line[] {
  const cues: { at: number, until: number, rows: string[] }[] = []
  let cue: (typeof cues)[number] | null = null
  const all = text.split('\n')
  for (const [index, raw] of all.entries()) {
    const time = CUE.exec(raw)
    if (time) {
      cue = { at: timeOf(time[1], time[2], time[3]), until: timeOf(time[4], time[5], time[6]), rows: [] }
      if (cue.until > cue.at) cues.push(cue)
      continue
    }
    // Decode once after stripping markup, so &lt;i&gt; stays visible and &amp;lt; stays &lt;.
    const row = raw.replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/&[a-z]+;/g, name => CUE_REFERENCES[name] ?? name).trim()
    if (raw.trim() === '') cue = null
    // The next one's number, where no empty row is between.
    else if (cue && row !== '' && !(/^\d+$/.test(row) && CUE.test(all[index + 1] ?? ''))) cue.rows.push(row)
  }
  const spoken = cues.map(({ rows }) => new Set(rows.map(languageOf)))
  const several = cues.filter(({ rows }) => rows.length > 1).length
  const other = several > 0 && spoken.filter(({ size }) => size > 1).length * 2 >= several
  // Of two rows of kanji alone the first is Japanese, where others are.
  const both = other && spoken.some(languages => languages.has('ja') && languages.has('zh'))
  return cues.sort((a, b) => a.at - b.at).flatMap(({ at, until, rows }) => {
    const parts: string[] = []
    // The last row of kanji alone is Chinese, however short, where the file has both.
    const chinese = both ? rows.findLastIndex(row => languageOf(row) === 'zh') : -1
    const kana = rows.some(row => languageOf(row) === 'ja')
    for (const [index, row] of rows.entries()) {
      const last = parts.at(-1)
      const apart = last !== undefined && other && (!isOne(last, row) || (index === chinese && (languageOf(last) === 'ja' || !kana)))
      if (last === undefined || apart) parts.push(row)
      else parts[parts.length - 1] = `${last}${['en', 'ko'].includes(languageOf(row)) ? ' ' : ''}${row}`
    }
    return parts.map(text => ({ text, at, until }))
  })
}

/**
 * The lines of what was pasted: an LRC's times, or an SRT's, are taken off and kept, an LRC's headings left out. One
 * without a time among those with stays after the one it was written under; a time with nothing said ends the one before.
 */
export function linesOf(text: string): Line[] {
  text = text.replace(/\r\n?/g, '\n')
  if (text.split('\n').some(row => CUE.test(row))) return cuesOf(text)
  const lines: { line: Line, after: number }[] = []
  const ends: number[] = []
  let after = 0
  for (const raw of text.split('\n')) {
    const times = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)].map(([, minutes, seconds]) => timeOf(undefined, minutes, seconds))
    const said = raw.replace(/\[[^\]]*\]|<\d{1,3}:[^>]*>/g, '').trim()
    if (said === '') {
      ends.push(...times)
      continue
    }
    if (times.length === 0) lines.push({ line: { text: said }, after })
    for (const at of times) lines.push({ line: { text: said, at }, after: after = at })
  }
  const sorted = lines.sort((a, b) => a.after - b.after).map(({ line }) => line)
  ends.sort((a, b) => a - b)
  let [next, end] = [Infinity, ends.length - 1]
  const untils = new Map<number, number>()
  for (const { at } of sorted.toReversed()) {
    if (at === undefined || untils.has(at)) continue
    // The first of the ends between it and the next.
    let until = Infinity
    for (; end >= 0 && ends[end] > at; end -= 1) if (ends[end] < next) until = ends[end]
    untils.set(at, until)
    next = at
  }
  return sorted.map(line => {
    const until = line.at === undefined ? Infinity : untils.get(line.at)!
    return Number.isFinite(until) ? { ...line, until } : line
  })
}

/**
 * The lines that go together by an LRC's times: from each that has one, and before `seconds`, to the next. Of two
 * with the same time only the first is said: the other is what it means in another language.
 */
export function timedOf(lines: readonly Line[], seconds: number): { at: number, until: number, first: number, past: number }[] {
  const starts = lines.flatMap(({ at }, index) => (at === undefined ? [] : [{ at, index }]))
  return starts.flatMap(({ at, index }, place) => {
    if (at >= seconds || starts[place - 1]?.at === at) return []
    return [{ at, until: Math.min(seconds, lines[index].until ?? seconds, starts.find(other => other.at > at)?.at ?? seconds), first: index, past: starts[place + 1]?.index ?? lines.length }]
  })
}

// Japanese

const ROWS: Record<string, string> = {
  '': 'アイウエオ', k: 'カキクケコ', g: 'ガギグゲゴ', s: 'サシスセソ', z: 'ザジズゼゾ', t: 'タチツテト', d: 'ダヂヅデド', n: 'ナニヌネノ',
  h: 'ハヒフヘホ', b: 'バビブベボ', p: 'パピプペポ', m: 'マミムメモ', r: 'ラリルレロ',
}
const VOWELS = ['a', 'i', 'u', 'e', 'o'] as const
const KANA = new Map<string, [string, (typeof VOWELS)[number]]>(Object.entries(ROWS).flatMap(([row, kana]) => [...kana].map((one, index) => [one, [row, VOWELS[index]]] as [string, [string, (typeof VOWELS)[number]]])))
for (const [kana, row, own] of [['ヤ', 'y', 'a'], ['ユ', 'y', 'u'], ['ヨ', 'y', 'o'], ['ワ', 'w', 'a'], ['ヲ', '', 'o'], ['ヴ', 'v', 'u'], ['ヰ', '', 'i'], ['ヱ', '', 'e'], ['ヷ', 'v', 'a']] as const) KANA.set(kana, [row, own])
const SMALL: Record<string, (typeof VOWELS)[number]> = { ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o', ャ: 'a', ュ: 'u', ョ: 'o', ヮ: 'a' }

/** What a consonant is, by its letter: its kind of sound and what the mouth does. */
const CONSONANTS: Record<string, Piece[]> = {
  '': [], k: [sound('T', null)], g: [sound('D', null)], s: [sound('S', 'narrow', 0.09)], z: [sound('S', 'narrow')], t: [sound('T', null)], d: [sound('D', null)],
  n: [sound('M', null)], h: [sound('S', null)], b: [sound('D', 'closed')], p: [sound('T', 'closed')], m: [sound('M', 'closed')], r: [sound('R', null, 0.04)],
  y: [sound('R', null)], w: [sound('R', 'u')], v: [sound('D', 'narrow')], f: [sound('S', 'narrow')], c: [sound('S', 'narrow', 0.09)], l: [sound('R', null)], j: [sound('S', 'narrow')],
}

const katakana = (text: string) => text.normalize('NFKC').replace(/[ぁ-ゖ]/g, one => String.fromCharCode(one.charCodeAt(0) + 0x60))

/** Whether kana are all there is to read in `text`. */
export const isKana = (text: string) => !/[\u3400-\u9FFF々〆ヶ]/.test(text)

/** Words in Latin letters, whatever they stand among. */
const LATIN = /[a-z]+(?:['’][a-z]+)*/gi

/** `text` in turn: what is in Latin letters, and what is between. */
function apart(text: string): { latin: boolean, text: string }[] {
  const parts: { latin: boolean, text: string }[] = []
  let from = 0
  for (const found of text.matchAll(LATIN)) {
    if (found.index > from) parts.push({ latin: false, text: text.slice(from, found.index) })
    parts.push({ latin: true, text: found[0] })
    from = found.index + found[0].length
  }
  if (from < text.length) parts.push({ latin: false, text: text.slice(from) })
  return parts
}

function japanese(text: string): Piece[] {
  const pieces: Piece[] = []
  const kana = [...katakana(text)]
  for (let index = 0; index < kana.length; index += 1) {
    const one = kana[index]
    if (one === 'ー' || one === '～' || one === '~') {
      // The vowel before goes on.
      const last = pieces.findLast(({ sound }) => sound !== '_')
      if (last && 'aiueo'.includes(last.sound)) last.usual += 1
      continue
    }
    if (one === 'ッ') {
      pieces.push({ sound: '_', usual: 0.08, least: 2, skip: 0, shape: null })
      continue
    }
    if (one === 'ン') {
      const next = KANA.get(kana[index + 1] ?? '')?.[0]
      pieces.push({ ...sound('M', next !== undefined && 'bpm'.includes(next) && next !== '' ? 'closed' : 'narrow', 0.09), least: 3, text: 'ん' })
      continue
    }
    const read = KANA.get(one) ?? (SMALL[one] ? ['', SMALL[one]] as const : null)
    if (!read) {
      if (/[\p{P}\p{S}\s]/u.test(one)) pieces.push({ ...PAUSE })
      continue
    }
    const [row, own] = read
    const small = kana[index + 1] !== undefined && KANA.has(one) && one !== 'ア' ? SMALL[kana[index + 1]] : undefined
    const glide = small !== undefined && 'ャュョ'.includes(kana[index + 1])
    const written = one + (small === undefined ? '' : kana[index + 1])
    if (small !== undefined) index += 1
    const letter = one === 'フ' ? 'f' : one === 'シ' || one === 'チ' || one === 'ツ' ? 'c' : row
    pieces.push(...CONSONANTS[letter].map(piece => ({ ...piece })))
    if (glide && !'c'.includes(letter)) pieces.push(...CONSONANTS.y.map(piece => ({ ...piece })))
    // ウィ, ウェ, ウォ: lips first round.
    if (one === 'ウ' && small !== undefined) pieces.push({ ...CONSONANTS.w[0] })
    pieces.push(vowel(small ?? own, written.replace(/[ァ-ヶ]/g, each => String.fromCharCode(each.charCodeAt(0) - 0x60))))
  }
  return pieces
}

// Chinese

/** A syllable's end, as the vowels the mouth goes through; `-`: a hum with the mouth as it was. */
const FINALS: Record<string, string> = {
  a: 'a', o: 'o', e: 'e', ai: 'ai', ei: 'ei', ao: 'ao', ou: 'ou', an: 'a-', en: 'e-', ang: 'a-', eng: 'e-', ong: 'o-', er: 'e',
  i: 'i', ia: 'ia', ie: 'ie', iao: 'iao', iou: 'iou', iu: 'iou', ian: 'ie-', in: 'i-', iang: 'ia-', ing: 'i-', iong: 'io-', io: 'io',
  u: 'u', ua: 'ua', uo: 'uo', uai: 'uai', uei: 'uei', ui: 'uei', uan: 'ua-', uen: 'ue-', un: 'ue-', uang: 'ua-', ueng: 'ue-',
  ü: 'u', üe: 'ue', üan: 'ue-', ün: 'u-', v: 'u', ve: 'ue', van: 'ue-', vn: 'u-', ê: 'e', m: '-', n: '-', ng: '-',
}
const INITIALS: Record<string, string> = { zh: 'c', ch: 'c', sh: 's', z: 'c', c: 'c', s: 's', j: 'c', q: 'c', x: 's', r: 'z', b: 'p', p: 'p', m: 'm', f: 'f', d: 't', t: 't', n: 'n', l: 'l', g: 'k', k: 'k', h: 'h', y: '', w: '' }
const HISSED = ['zh', 'ch', 'sh', 'r', 'z', 'c', 's']

function syllable(pinyin: string, text: string): Piece[] {
  const plain = pinyin.toLowerCase()
  const initial = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(plain)?.[0] ?? ''
  let final = plain.slice(initial.length)
  if (initial === 'y') final = final.startsWith('u') ? `ü${final.slice(1)}` : final.startsWith('i') ? final : `i${final}`
  if (initial === 'w') final = final.startsWith('u') ? final : `u${final}`
  if ('jqx'.includes(initial) && initial !== '' && final.startsWith('u')) final = `ü${final.slice(1)}`
  const way = FINALS[final]
  if (way === undefined) return []
  const pieces = (CONSONANTS[INITIALS[initial] ?? ''] ?? []).map(piece => ({ ...piece }))
  // zhi, si: the teeth stay together through the vowel.
  if (final === 'i' && HISSED.includes(initial)) return [...pieces, { ...vowel('i', text), shape: 'narrow' }]
  let told = false
  for (const [index, one] of [...way].entries()) {
    if (one === '-') pieces.push({ ...sound('M', null, 0.09), least: 3 })
    else pieces.push(vowel(one as 'a', told ? undefined : text, way.length > 1 && index === 0 && 'iu'.includes(one) ? 0.4 : way.replace('-', '').length > 1 ? 0.6 : 1)), told = true
  }
  return pieces
}

const HAN = /[\u3400-\u9FFF々〇]/
/** What of a Chinese text is read by itself: each letter, a word in Latin letters whole; spaces are not. */
export const unitsOf = (text: string) => apart(text).flatMap(part => (part.latin ? [part.text] : [...part.text].filter(one => one.trim() !== '')))

/** `read`: the pinyin of each of `unitsOf`, without tones, or only of those that are said; a word in Latin letters as it is. */
function chinese(text: string, read: (text: string) => string[], word: Word): Piece[] {
  const [units, said] = [unitsOf(text), read(text)]
  const spoken = units.filter(unit => !/^[\p{P}\p{S}]$/u.test(unit))
  // Read by the user in their own way: what belongs to which letter is not known then.
  const of = said.length === units.length ? units : said.length === spoken.length ? spoken : null
  return said.flatMap((one, index) => {
    if (/^[\p{P}\p{S}]+$/u.test(one)) return [{ ...PAUSE }]
    const unit = of?.[index]
    return unit !== undefined && !HAN.test(unit) ? english(one, word) : syllable(one, unit ?? one)
  })
}

// Korean

/** What the mouth does for each vowel: a glide first, where there is one, and the vowels it goes through. */
const KOREAN: Record<string, readonly ['' | 'y' | 'w', string]> = {
  ㅏ: ['', 'a'], ㅐ: ['', 'e'], ㅑ: ['y', 'a'], ㅒ: ['y', 'e'], ㅓ: ['', 'ㅓ'], ㅔ: ['', 'e'], ㅕ: ['y', 'ㅓ'], ㅖ: ['y', 'e'], ㅗ: ['', 'o'], ㅘ: ['w', 'a'], ㅙ: ['w', 'e'], ㅚ: ['w', 'e'],
  ㅛ: ['y', 'o'], ㅜ: ['', 'u'], ㅝ: ['w', 'ㅓ'], ㅞ: ['w', 'e'], ㅟ: ['w', 'i'], ㅠ: ['y', 'u'], ㅡ: ['', 'ㅡ'], ㅢ: ['', 'ㅡi'], ㅣ: ['', 'i'],
}
/** These sound as o and u do, and the lips are not round. */
const FLAT: Record<string, ['o' | 'u', Mouth]> = { ㅓ: ['o', 'e'], ㅡ: ['u', 'narrow'] }
const ONSET: Record<string, string> = { ㄱ: 'k', ㄲ: 'k', ㅋ: 'k', ㄴ: 'n', ㄷ: 't', ㄸ: 't', ㅌ: 't', ㄹ: 'r', ㅁ: 'm', ㅂ: 'p', ㅃ: 'p', ㅍ: 'p', ㅅ: 's', ㅆ: 's', ㅇ: '', ㅈ: 'c', ㅉ: 'c', ㅊ: 'c', ㅎ: 'h' }
/** Between two that are voiced these are too. */
const VOICED: Record<string, string> = { ㄱ: 'g', ㄷ: 'd', ㅂ: 'b', ㅈ: 'j' }
/** What ends a syllable: a hum, or the breath held; for ㅁ and ㅂ with the lips shut. */
const END: Record<string, Piece[]> = {
  '': [], ㄴ: [{ ...sound('M', null, 0.09), least: 3 }], ㅇ: [{ ...sound('M', null, 0.09), least: 3 }], ㅁ: [{ ...sound('M', 'closed', 0.09), least: 3 }], ㄹ: [sound('R', null)],
  ㅂ: [sound('T', 'closed', 0.08)], ㄱ: [{ sound: '_', usual: 0.08, least: 2, skip: 0, shape: null }], ㄷ: [{ sound: '_', usual: 0.08, least: 2, skip: 0, shape: null }],
}

function korean(text: string): Piece[] {
  const pieces: Piece[] = []
  let voiced = false
  for (const one of koreanSaid(text)) {
    const syllable = syllableOf(one)
    if (!syllable) {
      const last = pieces.findLast(({ sound }) => sound !== '_')
      if (/[ー～~]/.test(one)) {
        // The vowel before goes on.
        if (last && 'aiueo'.includes(last.sound)) last.usual += 1
      } else if (/[\p{P}\p{S}\n]/u.test(one)) pieces.push({ ...PAUSE })
      // Words are apart by spaces, and said without a pause.
      if (one.trim() !== '') voiced = false
      continue
    }
    const { onset, vowel: own, end } = syllable
    const [glide, way] = KOREAN[own]
    const kind = voiced && VOICED[onset] || ONSET[onset]
    pieces.push(...CONSONANTS[kind].map(piece => ({ ...piece })))
    if (glide !== '' && !(glide === 'y' && 'cj'.includes(kind) && kind !== '')) pieces.push(...CONSONANTS[glide].map(piece => ({ ...piece })))
    for (const [index, each] of [...way].entries()) {
      const [heard, shape] = FLAT[each] ?? [each as 'a', each as Mouth]
      pieces.push({ ...vowel(heard, index === 0 ? one : undefined, way.length > 1 ? 0.6 : 1), shape })
    }
    pieces.push(...END[end].map(piece => ({ ...piece })))
    voiced = !'ㄱㄷㅂ'.includes(end) || end === ''
  }
  return pieces
}

// English

const ARPABET: Record<string, string> = {
  AA: 'a', AE: 'a', AH: 'a', AO: 'o', AW: 'au', AY: 'ai', EH: 'e', ER: 'e', EY: 'ei', IH: 'i', IY: 'i', OW: 'ou', OY: 'oi', UH: 'u', UW: 'u',
}
const HARD: Record<string, string> = { B: 'b', CH: 'c', D: 'd', DH: 'z', F: 'f', G: 'g', HH: 'h', JH: 'j', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'n', P: 'p', R: 'r', S: 's', SH: 's', T: 't', TH: 's', V: 'v', W: 'w', Y: 'y', Z: 'z', ZH: 'z' }

/** A word no dictionary has, by its letters. */
function spelt(word: string): string[] {
  const said: string[] = []
  const rules: [RegExp, string][] = [[/^(ee|ea|ie)/, 'IY'], [/^(oo|ew|ue)/, 'UW'], [/^(ai|ay|ei|ey)/, 'EY'], [/^(ow|oa)/, 'OW'], [/^(ou)/, 'AW'], [/^(oi|oy)/, 'OY'], [/^(au|aw)/, 'AO'], [/^(sh|ti(?=on))/, 'SH'], [/^ch/, 'CH'], [/^th/, 'TH'], [/^ph/, 'F'], [/^(ck|q|c(?![eiy]))/, 'K'], [/^c/, 'S'], [/^ng/, 'NG'], [/^x/, 'K'], [/^e$/, ''], [/^a/, 'AE'], [/^e/, 'EH'], [/^[iy](?=[a-z])/, 'IH'], [/^y$/, 'IY'], [/^i$/, 'AY'], [/^o/, 'AO'], [/^u/, 'AH'], [/^h/, 'HH'], [/^j/, 'JH']]
  for (let rest = word; rest !== '';) {
    const rule = rules.find(([pattern]) => pattern.test(rest))
    const taken = rule ? rule[0].exec(rest)![0].length : 1
    const one = rule ? rule[1] : rest[0].toUpperCase()
    if (one !== '') said.push(one)
    rest = rest.slice(Math.max(1, taken))
  }
  return said
}

type Word = (word: string) => string | undefined

function english(text: string, read: Word): Piece[] {
  return (text.toLowerCase().replace(/’/g, '\'').match(/[a-z]+(?:'[a-z]+)*|[,.;:!?—–]/g) ?? []).flatMap(word => {
    if (!/[a-z]/.test(word)) return [{ ...PAUSE }]
    const phones = read(word)?.split(' ') ?? spelt(word.replace(/'/g, ''))
    let told = false
    return phones.flatMap(phone => {
      const own = ARPABET[phone.replace(/\d/, '')]
      if (own) {
        const weak = phone.endsWith('0') ? 0.6 : 1
        const made = [...own].map((one, index) => vowel(one as 'a', told || index > 0 ? undefined : word, own.length > 1 ? (index === 0 ? 0.8 : 0.5) : weak))
        told = true
        return made
      }
      return (CONSONANTS[HARD[phone] ?? ''] ?? []).map(piece => ({ ...piece }))
    })
  })
}

export interface Readers {
  /** For Chinese: the pinyin of each of `unitsOf`. */
  pinyin?: (text: string) => string[]
  /** For what is in Latin letters: a word's sounds in ARPAbet; undefined when it has it not. */
  word?: (word: string) => string | undefined
}

/** The sounds of `lines`, a pause that may be between any two of them. */
export function saidIn(lines: readonly Line[], language: Words['language'], readers: Readers = {}): Said[] {
  const said: Said[] = [{ ...PAUSE, line: 0 }]
  for (const [line, { text }] of lines.entries()) {
    const word = readers.word ?? (() => undefined)
    const pieces = language === 'ja' || language === 'ko' ? apart(language === 'ja' ? text.normalize('NFKC') : text).flatMap(part => (part.latin ? english(part.text, word) : language === 'ja' ? japanese(part.text) : korean(part.text))) : language === 'zh' ? chinese(text, readers.pinyin ?? unitsOf, word) : english(text, word)
    for (const piece of [...pieces, { ...PAUSE }]) {
      // One pause is enough.
      if (piece.sound === '_' && said.at(-1)!.sound === '_') {
        said[said.length - 1] = { ...said.at(-1)!, ...(piece.least > said.at(-1)!.least ? piece : {}), line }
        continue
      }
      said.push({ ...piece, line })
    }
  }
  return said
}
