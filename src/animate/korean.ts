// How Korean is said, by how it is written: what ends one syllable and what begins the next change each other.

const ONSETS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const ENDS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
const FIRST = 0xAC00

/** What a syllable is made of: what it begins with (`ㅇ`: nothing), its vowel, and what it ends with, or ''. */
export interface Syllable { onset: string, vowel: string, end: string }

/** The syllable `letter` is; null for any other letter. */
export function syllableOf(letter: string): Syllable | null {
  const at = letter.charCodeAt(0) - FIRST
  return at >= 0 && at < 11172 && letter.length === 1 ? { onset: ONSETS[Math.floor(at / 588)], vowel: VOWELS[Math.floor(at % 588 / 28)], end: ENDS[at % 28] } : null
}
const letterOf = ({ onset, vowel, end }: Syllable) => String.fromCharCode(FIRST + ONSETS.indexOf(onset) * 588 + VOWELS.indexOf(vowel) * 28 + ENDS.indexOf(end))

/** Two that end a syllable: what stays when the next begins with a vowel, and what goes over to it. */
const SPLIT: Record<string, readonly [string, string]> = { ㄳ: ['ㄱ', 'ㅆ'], ㄵ: ['ㄴ', 'ㅈ'], ㄺ: ['ㄹ', 'ㄱ'], ㄻ: ['ㄹ', 'ㅁ'], ㄼ: ['ㄹ', 'ㅂ'], ㄽ: ['ㄹ', 'ㅆ'], ㄾ: ['ㄹ', 'ㅌ'], ㄿ: ['ㄹ', 'ㅍ'], ㅄ: ['ㅂ', 'ㅆ'] }
/** What is heard of an end that stays: one of seven. */
const HEARD: Record<string, string> = Object.fromEntries(Object.entries({ ㄱ: 'ㄱㄲㅋㄳㄺ', ㄴ: 'ㄴㄵㄶ', ㄷ: 'ㄷㅌㅅㅆㅈㅊㅎ', ㄹ: 'ㄹㄼㄽㄾㅀ', ㅁ: 'ㅁㄻ', ㅂ: 'ㅂㅍㅄㄿ', ㅇ: 'ㅇ' }).flatMap(([one, all]) => [...all].map(each => [each, one])))
const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }
const BREATHED: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅈ: 'ㅊ' }
/** With ㅎ after them. */
const BEFORE_H: Record<string, readonly [string, string]> = { ㄱ: ['', 'ㅋ'], ㄲ: ['', 'ㅋ'], ㅋ: ['', 'ㅋ'], ㄺ: ['ㄹ', 'ㅋ'], ㄷ: ['', 'ㅌ'], ㅅ: ['', 'ㅌ'], ㅆ: ['', 'ㅌ'], ㅊ: ['', 'ㅌ'], ㅌ: ['', 'ㅌ'], ㅈ: ['', 'ㅊ'], ㄵ: ['ㄴ', 'ㅊ'], ㅂ: ['', 'ㅍ'], ㅍ: ['', 'ㅍ'], ㅄ: ['', 'ㅍ'], ㄼ: ['ㄹ', 'ㅍ'] }
const NASAL: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' }

/** Words that end in 의 themselves; at the end of any other it is “of”, said 에. */
const OWN_UI = new Set('회의 주의 동의 강의 편의 정의 의의 합의 협의 결의 항의 논의 건의 유의 호의 성의 창의 문의 고의 심의 모의 상의 하의 예의 이의 임의 거의 토의 제의 본의 열의 선의 명의 악의 경의 사의 정의 결의 발의 부주의 무의 국제회의'.split(' '))
/** So do those of what one holds to: 민주주의. */
const OWN_ISM = /(?:민주|자본|공산|사회|개인|이기|완벽|낭만|자유|현실|이상|평화|채식|제국|민족|낙관|비관|허무|실용|합리|인종|차별|전체|보수)주의$/

/** One word, all of it Korean, as it is said. */
function saidAs(word: string): string {
  const all = [...word].map(letter => syllableOf(letter)!)
  const last = all.at(-1)!
  // Before the one before it goes over to it: 사람의 as 사라메.
  if (all.length > 1 && last.onset === 'ㅇ' && last.vowel === 'ㅢ' && last.end === '' && !OWN_UI.has(word) && !OWN_ISM.test(word)) last.vowel = 'ㅔ'
  for (const [index, one] of all.entries()) {
    const next = all[index + 1]
    if (one.vowel === 'ㅢ' && (index > 0 || one.onset !== 'ㅇ')) one.vowel = 'ㅣ'
    if (!next) {
      one.end = HEARD[one.end] ?? ''
      continue
    }
    // 꽃잎, 풀잎: a leaf has an n put before it.
    if (one.end !== '' && next.onset === 'ㅇ' && next.vowel === 'ㅣ' && next.end === 'ㅍ') next.onset = 'ㄴ'
    if ('ㅎㄶㅀ'.includes(one.end) && one.end !== '') {
      one.end = { ㅎ: '', ㄶ: 'ㄴ', ㅀ: 'ㄹ' }[one.end]!
      if (BREATHED[next.onset]) next.onset = BREATHED[next.onset]
      else if (next.onset === 'ㅅ') next.onset = 'ㅆ'
      else if (one.end === '' && next.onset === 'ㄴ') one.end = 'ㄴ'
    } else if (next.onset === 'ㅎ' && BEFORE_H[one.end]) {
      const toothed = one.end === 'ㄷ' && (next.vowel === 'ㅣ' || (next.vowel === 'ㅕ' && ['', 'ㅆ'].includes(next.end)))
      ;[one.end, next.onset] = BEFORE_H[one.end]
      if (toothed) next.onset = 'ㅊ'
    }
    if (next.onset === 'ㅇ') {
      if (one.end === 'ㅇ' || one.end === '') continue
      const [stays, goes] = SPLIT[one.end] ?? ['', one.end]
      one.end = stays
      // 같이, 굳이, 붙여.
      next.onset = 'ㅣㅕ'.includes(next.vowel) && 'ㄷㅌ'.includes(goes) ? (goes === 'ㄷ' ? 'ㅈ' : 'ㅊ') : goes
      continue
    }
    const written = one.end
    one.end = (written === 'ㄺ' && next.onset === 'ㄱ') ? 'ㄹ' : word[index] === '밟' ? 'ㅂ' : HEARD[written] ?? ''
    if (TENSE[next.onset] && ('ㄱㄷㅂ'.includes(one.end) && one.end !== '' || 'ㄵㄻㄼㄾㄺ'.includes(written) && written !== '')) next.onset = TENSE[next.onset]
    if (next.onset === 'ㄹ' && one.end !== '' && !'ㄴㄹ'.includes(one.end)) next.onset = 'ㄴ'
    if ('ㄴㅁ'.includes(next.onset)) one.end = NASAL[one.end] ?? one.end
    if (one.end === 'ㄴ' && next.onset === 'ㄹ') one.end = 'ㄹ'
    if (one.end === 'ㄹ' && next.onset === 'ㄴ') next.onset = 'ㄹ'
  }
  return all.map(letterOf).join('')
}

const DIGITS = [...'영일이삼사오육칠팔구']
/** Up to four digits, or more of them in their fours. */
function counted(digits: string): string {
  if (digits.length > 16 || (digits.length > 1 && digits.startsWith('0'))) return [...digits].map(digit => (digit === '0' ? '공' : DIGITS[Number(digit)])).join('')
  if (Number(digits) === 0) return '영'
  const fours: string[] = []
  for (let end = digits.length; end > 0; end -= 4) fours.unshift(digits.slice(Math.max(0, end - 4), end))
  return fours.map((four, index) => {
    const large = ['', '만', '억', '조'][fours.length - 1 - index]
    const said = [...four].map((digit, at) => {
      const place = ['', '십', '백', '천'][four.length - 1 - at]
      return digit === '0' ? '' : `${digit === '1' && place !== '' ? '' : DIGITS[Number(digit)]}${place}`
    }).join('')
    return said === '' ? '' : said === '일' && large === '만' && index === 0 ? large : said + large
  }).join('')
}
const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔']
const ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']
/** What is counted in Korean's own numbers: hours, people, things, but not months or dollars. */
const OWN_COUNT = /^\s?(?:시(?!작|점|기)|살|명|개(?!월|국|년)|마리|잔|달(?!러)|권|번째|가지|곳|병(?!원|사|동|실))/

/** `text`, which is Korean, by its sounds in the same letters: 좋아 as 조아, 같이 as 가치, 3시 as 세시. */
export function koreanSaid(text: string): string {
  return text.replace(/[ㅋㅎ]/g, one => (one === 'ㅋ' ? '크' : '흐')).normalize('NFKC')
    .replace(/(?<=[\d\p{sc=Latin}\p{sc=Han}])의(?![가-힣])/gu, '에')
    .replace(/(?<=\d)\s?%/g, '퍼센트')
    // A telephone's, each by itself.
    .replace(/(?<!\d)0\d+(?:-\d+)+/g, number => number.replace(/\d/g, digit => (digit === '0' ? '공' : DIGITS[Number(digit)])))
    .replace(/(\d)[,](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d+)(?:\.(\d+))?/g, (_, whole: string, part: string | undefined, at: number, all: string) => {
      if (part !== undefined) return `${counted(whole)}점${[...part].map(digit => DIGITS[Number(digit)]).join('')}`
      const [many, after] = [Number(whole), all.slice(at + whole.length)]
      if (/^\s?월(?!요일)/.test(after) && (many === 6 || many === 10)) return many === 6 ? '유' : '시'
      if (many === 1 && /^\s?번째/.test(after)) return '첫'
      return OWN_COUNT.test(after) && many > 0 && many < (/^\s?시/.test(after) ? 13 : 100) && !whole.startsWith('0') ? (many === 20 ? '스무' : TENS[Math.floor(many / 10)] + ONES[many % 10]) : counted(whole)
    })
    .replace(/[가-힣]+/g, saidAs)
}
