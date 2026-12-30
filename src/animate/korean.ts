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

/** Words that are not said as the rules have it, `as written:as the rules then say it right`: an n put between two words, or the first said by itself. */
const pairs = (all: string) => new Map(all.trim().split(/\s+/).map(pair => pair.split(':') as [string, string]))
/** These wherever they are in a word, */
const ODD = pairs(`담요:담뇨 솜이불:솜니불 홑이불:홑니불 색연필:색년필 식용유:식용뉴 휘발유:휘발뉴 알약:알냑 물약:물냑 두통약:두통냑 소독약:소독냑 집안일:집안닐 앞이마:앞니마 옛이야기:옛니야기 한여름:한녀름 늦여름:늦녀름 신여성:신녀성
  급행열차:급행녈차 직행열차:직행녈차 야간열차:야간녈차 맛없:맏업 멋없:먿업 겉옷:걷옷 윗옷:윋옷 헛웃:헏웃 첫인상:처딘상 웃어른:욷어른 값어치:갑어치 넓적:넙적 넓죽:넙죽 몇월:멷월
  의견란:의견난 생산량:생산냥 생산력:생산녁 결단력:결단녁 판단력:판단녁 추진력:추진녁 공권력:공권녁 상견례:상견녜 입원료:입원뇨 횡단로:횡단노 음운론:음운논 이원론:이원논 동원령:동원녕`)
/** and these where one begins. */
const ODD_FIRST = pairs('맨입:맨닙 한입:한닙 막일:막닐 밭일:밭닐 별일:별닐 볼일:볼닐 할일:할닐')
const ANY_ODD = new RegExp(`${[...ODD.keys()].join('|')}|(?<![가-힣])(?:${[...ODD_FIRST.keys()].join('|')})(?!곱)`, 'g')
/** Words that end in 역 themselves; any other it ends is a station, with an n before it: 서울역 as 서울력. */
const NO_STATION = new Set('영역 번역 통역 면역 반역 방역 병역 현역 단역 악역 광역 음역 권역 전역 성역 용역 검역 직역 완역 의역 공역 군역 중역 징역 령역 경역'.split(' '))
/** But for these. */
const STATIONS = /(?:대전|서현|화성|통영|남영)$/
const STATION = /([가-힣]{2,12})역(?=(?:에|은|이|을|의|과|도|만|까지|부터|으로|입|앞|근처|출구|광장)|(?![가-힣]))/g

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
const OWN_COUNT = /^\s?(?:시(?!작|점|기)|살|명|개(?!월|국|년)|마리|잔|달(?!러)|권|번째|가지|곳|병(?!원|사|동|실)|사람|장|컵|끼|박스|그루|송이|켤레|자루|다발|그릇|접시|모금|조각|방울|걸음|군데|바퀴|줄(?!었|어|였|여|인)|벌(?!점)|쌍|척|골(?!드|절)|배(?!속|율|럴))/
/** Of these, up to how many: 15시 as 십오시, 15시간 as 열다섯시간, 24시간 as 이십사시간. */
const OWN_MOST: readonly [RegExp, number][] = [[/^\s?시간/, 20], [/^\s?시/, 12], [/^\s?배/, 10]]
/** Units by their signs. */
const UNITS: Record<string, string> = { 'km/h': '킬로미터', kg: '킬로그램', km: '킬로미터', cm: '센티미터', mm: '밀리미터', ml: '밀리리터', mL: '밀리리터', 'm/s': '미터', mg: '밀리그램', m: '미터', g: '그램', L: '리터', '°C': '도', '°': '도', '%': '퍼센트' }

/** `text`, which is Korean, by its sounds in the same letters: 좋아 as 조아, 같이 as 가치, 3시 as 세시. */
export function koreanSaid(text: string): string {
  return text.replace(/[ㅋㅎ]/g, one => (one === 'ㅋ' ? '크' : '흐')).normalize('NFKC')
    .replace(/(?<=[\d\p{sc=Latin}\p{sc=Han}])의(?![가-힣])/gu, '에')
    // A day, and an hour.
    .replace(/(?<![\d./-])(\d{4})([-./])\s?(0?[1-9]|1[0-2])\2\s?(0?[1-9]|[12]\d|3[01])(?!\d)/g, (_, year: string, _apart, month: string, day: string) => `${year}년 ${Number(month)}월 ${Number(day)}일`)
    .replace(/(?<![\d:]|스코어\s?|비율\s?)([01]?\d|2[0-4]):([0-5]\d)분?(?![\d:]|\s?(?:비율|화면))/g, (_, hour: string, minute: string) => `${Number(hour)}시${minute === '00' ? '' : ` ${Number(minute)}분`}`)
    .replace(/(?<=\d)\s?(%|(?:km\/h|m\/s|kg|mg|km|cm|mm|m[lL]|m|g|L|°C|°)(?![A-Za-z]))/g, (_, unit: string) => UNITS[unit])
    // A telephone's, each by itself.
    .replace(/(?<!\d)(?:0\d+(?:-\d+)+|(?:15(?:44|66|77|88|99)|16(?:44|61|66|70|88)|18(?:11|33|55|77|99))-\d{4}(?!\s?(?:년|원(?!하))))(?!\d)/g, number => number.replace(/\d/g, digit => (digit === '0' ? '공' : DIGITS[Number(digit)])))
    .replace(/(\d)[,](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d+)(?:\.(\d+))?/g, (_, whole: string, part: string | undefined, at: number, all: string) => {
      if (part !== undefined) return `${counted(whole)}점${[...part].map(digit => DIGITS[Number(digit)]).join('')}`
      const [many, after] = [Number(whole), all.slice(at + whole.length)]
      if (/^\s?월(?!요일)/.test(after) && (many === 6 || many === 10)) return many === 6 ? '유' : '시'
      if (many === 1 && /^\s?번째/.test(after)) return '첫'
      // 제3장 is the third one, 3장 are three.
      const most = /(?<![가-힣])제\s?$/.test(all.slice(0, at)) ? 0 : OWN_MOST.find(([what]) => what.test(after))?.[1] ?? 99
      return OWN_COUNT.test(after) && many > 0 && many <= most && !whole.startsWith('0') ? (many === 20 ? '스무' : TENS[Math.floor(many / 10)] + ONES[many % 10]) : counted(whole)
    })
    // 16, and 여섯 and 여덟 after tens.
    .replace(/(?<=[십백천만억])육/g, '뉵').replace(/(?<=열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)여(?=섯|덟)/g, '녀')
    .replace(ANY_ODD, word => (ODD.get(word) ?? ODD_FIRST.get(word))!)
    .replace(STATION, (word, name: string) => ((syllableOf(name.at(-1)!)?.end ?? '') === '' || (NO_STATION.has(`${name.at(-1)}역`) && !STATIONS.test(name)) ? word : `${name}녁`))
    .replace(/못 ([하-힣])/g, (_, next: string) => `모 ${letterOf({ ...syllableOf(next)!, onset: 'ㅌ' })}`)
    .replace(/[가-힣]+/g, saidAs)
}
