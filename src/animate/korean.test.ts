import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done } from './commands.ts'
import { KOREAN_SINCE, newFilm, readFilm } from './document.ts'
import { readLines, unreadIn } from './hearing.ts'
import { koreanSaid } from './korean.ts'
import { languageOf, linesOf, saidIn } from './speech.ts'

test('Korean is read as its letters sound together, and what is read so stays', () => {
  const said = {
    좋아: '조아', 같이: '가치', 굳이: '구지', 국물: '궁물', 입니다: '임니다', 신라: '실라', 독립: '동닙', 심리: '심니', 없어: '업써', 앉아: '안자', 닭이: '달기', 못해: '모태', 괜찮아: '괜차나', 싫어: '시러',
    읽다: '익따', 밟다: '밥따', 넓다: '널따', 맑게: '말께', 꽃잎: '꼰닙', 풀잎: '풀립', 뚫는: '뚤른', 많고: '만코', 축하: '추카', 닮고: '담꼬', 좋습니다: '조씀니다', 못: '몯', 강아지: '강아지',
    너의: '너에', 사람의: '사라메', 한국의: '한구게', 합의: '하비', 열의: '여리', 우주의: '우주에', 민주주의: '민주주이', 'Anna의 집': 'Anna에 집', 닫혀: '다쳐', 닫혔다: '다쳗따', 맏형: '마텽', '신의 목소리': '시네 목쏘리', '4의 배수': '사에 배수', 회의: '회이', 의사: '의사', 희망: '히망', ㅋㅋ: '크크', '안녕, love!': '안녕, love!',
  }
  for (const [written, own] of Object.entries(said)) assert.deepEqual([koreanSaid(written), koreanSaid(own)], [own, own])
  // As a file's name on a Mac has them.
  assert.equal(koreanSaid('같이'.normalize('NFD')), '가치')
})

test('numbers are read: in Korean’s own where things are counted so', () => {
  for (const [written, own] of Object.entries({ '3시': '세시', '20살': '스무살', '3개월': '삼개월', '100개': '백깨', '010': '공일공', '10000': '만', '3.5': '삼저모', '1,200': '처니백', '0': '영', '6월 10일': '유월 시빌', '10월': '시월', '6개월': '육깨월', '1번째': '첟뻔째', '3가지': '세가지', '99%': '구십꾸퍼센트', '010-1234': '공일공-이리삼사' })) assert.equal(koreanSaid(written), own, written)
})

test('words that go their own way, and stations, are said so', () => {
  const said = {
    서울역: '서울력', 신촌역: '신촌녁', 대전역에: '대전녀게', 무기징역: '무기징역', 번역: '버녁', 자동번역은: '자동버녀근', 지역: '지역', 담요: '담뇨', 한여름: '한녀름', 식용유: '시굥뉴', 맛없어: '마더버', 겉옷도: '거돋또', 첫인상: '처딘상', 넓적한: '넙쩌칸', 의견란: '의견난', '못 해': '모 태',
    '별일 없어': '별릴 업써', '마지막일까': '마지마길까', 스물여덟: '스물려덜', 교육: '교육',
  }
  for (const [written, own] of Object.entries(said)) assert.deepEqual([koreanSaid(written), koreanSaid(own)], [own, own])
})

test('days, hours, units and more that is counted are read', () => {
  const said = {
    16: '심뉵', 116: '백씸뉵', '26살': '스물려섣쌀', '2026-06-10': '이처니심늉년 유월 시빌', '2026-13-40': '이처니심뉵-십쌈-사십', '7:30': '일곱씨 삼십뿐', '12:00': '열두시', '12:30:45': '시비:삼십:사시보',
    '15시': '시보시', '15시간': '열다섣씨간', '24시간': '이십싸시간', '3장': '세장', 제3장: '제삼장', '이제 3시': '이제 세시', '어제 2명': '어제 두명', '문제 3가지': '문제 세가지', '7:30분': '일곱씨 삼십뿐', '9:16 비율': '구:심뉵 비율', '2026. 6. 10': '이처니심늉년 유월 시빌', '5%p': '오퍼센트p', '1592-1598': '처노백꾸시비-처노백꾸십팔', '2배속': '이배속', '3배': '세배', '3골': '세골', '50골드': '오십꼴드', '5kg': '오킬로그램', '180cm': '백팔십쎈티미터', '25°C': '이시보도', '5G': '오G',
    '1588-1234': '이로팔팔-이리삼사', '010-1234-5678 원하면': '공일공-이리삼사-오육칠팔 원하면', '5 줄였어': '오 주려써', '2019-2020': '이천십꾸-이처니십',
  }
  for (const [written, own] of Object.entries(said)) assert.deepEqual([koreanSaid(written), koreanSaid(own)], [own, own])
})

test('the mouth goes by how Korean sounds', () => {
  const shapes = (text: string) => saidIn([{ text }], 'ko').filter(({ sound }) => sound !== '_').map(({ sound, shape }) => `${sound}:${shape ?? '-'}`).join(' ')
  assert.equal(shapes('밥'), 'T:closed a:a T:closed')
  assert.equal(shapes('사람'), 'S:narrow a:a R:- a:a M:closed')
  assert.equal(shapes('좋아'), shapes('조아'))
  // Not round, though they sound near o and u.
  assert.equal(shapes('어'), 'o:e')
  assert.equal(shapes('그'), 'T:- u:narrow')
  assert.equal(shapes('왜'), 'R:u e:e')
  assert.equal(shapes('여'), 'R:- o:e')
  // Each syllable is of its own letter, and what is in Latin letters is read as it is.
  assert.deepEqual(saidIn([{ text: '사랑 love' }], 'ko', { word: () => 'L AH1 V' }).flatMap(({ text }) => text ?? []), ['사', '랑', 'love'])
  assert.deepEqual(saidIn([{ text: '아~~' }], 'ko').filter(({ sound }) => sound === 'a').map(({ usual }) => usual), [3])
})

test('Korean is known by its letters, among other languages too', () => {
  assert.deepEqual(['사랑해', '사랑 love', '사랑(愛)', 'ㅋㅋ', '愛', 'love', 'あい'].map(languageOf), ['ko', 'ko', 'ko', 'ko', 'zh', 'en', 'ja'])
  const srt = (...rows: string[]) => `1\n00:00:01,000 --> 00:00:02,000\n${rows.join('\n')}\n`
  // Of one language they are one line's, with a space between; of two, lines of their own, however short.
  assert.deepEqual(linesOf(srt('오늘도', '같이 가요')).map(({ text }) => text), ['오늘도 같이 가요'])
  assert.deepEqual(linesOf(srt('가', '走')).map(({ text }) => text), ['가', '走'])
})

test('how a word is read can be put right, and hanja without a reading are told of', async () => {
  const host = { readings: async () => { throw new Error('nothing is asked for') } }
  const lines = ['3번 봐', '大韓 사람']
  assert.deepEqual(await readLines(host, lines, { language: 'ko', readings: { '3번': '세 번' } }), ['세 번 봐', '大韓 사람'])
  assert.deepEqual(unreadIn(lines, await readLines(host, lines, { language: 'ko' }), { language: 'ko' }), ['大韓 사람'])
  assert.deepEqual(unreadIn(lines, await readLines(host, lines, { language: 'ko', readings: { 大韓: '대한' } }), { language: 'ko' }), [])
})

test('a film whose words are Korean is of the version that knows them, and keeps them', () => {
  const words = (language: 'ko' | 'ja') => done(newFilm('f', ''), [{ do: 'film', set: { words: { text: '사랑해', language } } }], 'hand')
  assert.equal(words('ko').version, KOREAN_SINCE)
  assert.ok(words('ja').version < KOREAN_SINCE)
  assert.equal(readFilm(JSON.parse(JSON.stringify(words('ko'))))!.film.words?.language, 'ko')
})
