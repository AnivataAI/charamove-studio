import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isKana, linesOf, saidIn, timedOf } from './speech.ts'

const shapes = (text: string, language: 'ja' | 'zh' | 'en' = 'ja', readers = {}) => saidIn([{ text }], language, readers).filter(({ sound }) => sound !== '_').map(({ sound, shape }) => `${sound}:${shape ?? '-'}`).join(' ')

test('kana are read by what the mouth does', () => {
  assert.equal(shapes('まど'), 'M:closed a:a D:- o:o')
  assert.equal(shapes('しゃしん'), 'S:narrow a:a S:narrow i:i M:narrow')
  // Glides, small vowels and a foreign one: none is lost.
  assert.equal(shapes('りゅう'), 'R:- R:- u:u u:u')
  assert.equal(shapes('ファ'), 'S:narrow a:a')
  assert.equal(shapes('ヴォ'), 'D:narrow o:o')
  assert.equal(shapes('ウェ'), 'R:u e:e')
  assert.equal(shapes('さんぽ'), 'S:narrow a:a M:closed T:closed o:o')
})

test('a vowel held on is one, longer', () => {
  const said = saidIn([{ text: 'あーー' }], 'ja').filter(({ sound }) => sound !== '_')
  assert.deepEqual(said.map(({ sound, usual, text }) => [sound, usual, text]), [['a', 3, 'あ']])
})

test('Chinese goes through each vowel of a syllable', () => {
  const pinyin = (text: string) => [...text].map(one => ({ 妈: 'ma', 小: 'xiao', 玉: 'yu', 为: 'wei', 是: 'shi', 全: 'quan', 一: 'yi', 问: 'wen' })[one] ?? one)
  const of = (text: string) => shapes(text, 'zh', { pinyin })
  assert.equal(of('妈'), 'M:closed a:a')
  assert.equal(of('小'), 'S:narrow i:i a:a o:o')
  assert.equal(of('玉'), 'u:u')
  assert.equal(of('为'), 'u:u e:e i:i')
  assert.equal(of('是'), 'S:narrow i:narrow')
  assert.equal(of('全'), 'S:narrow u:u e:e M:-')
  assert.equal(of('一'), 'i:i')
  assert.equal(of('问'), 'u:u e:e M:-')
})

test('English by a dictionary, and by its letters when a word is not in it', () => {
  const word = (one: string) => ({ baby: 'B EY1 B IY0' })[one]
  assert.equal(shapes('Baby', 'en', { word }), 'D:closed e:e i:i D:closed i:i')
  assert.equal(shapes('moomoo', 'en', { word }), 'M:closed u:u M:closed u:u')
})

test('lines, with an LRC’s times', () => {
  assert.deepEqual(linesOf('[ti:x]\n[00:12.50]一句\n[00:03.1][01:00.0]两次\n\n'), [{ text: '两次', at: 3.1 }, { text: '一句', at: 12.5 }, { text: '两次', at: 60 }])
  assert.deepEqual(linesOf('a\n b '), [{ text: 'a' }, { text: 'b' }])
  assert.equal(isKana('きょうはァ！'), true)
  assert.equal(isKana('今日'), false)
})

test('caption references are read once, after taking out the tags', () => {
  const lines = linesOf('WEBVTT\n\n00:01.000 --> 00:03.500 align:start\n<i>Rock &amp; Roll</i> &lt;live&gt;')
  assert.deepEqual(lines, [{ text: 'Rock & Roll <live>', at: 1, until: 3.5 }])
  assert.deepEqual(saidIn(lines, 'en'), saidIn([{ text: 'Rock & Roll <live>' }], 'en'))
  assert.equal(linesOf('1\n00:00:01,000 --> 00:00:02,000\nA&nbsp;B &amp;lt; &unknown;')[0].text, 'A\u00a0B &lt; &unknown;')
  assert.deepEqual(linesOf('[00:01]A &amp; B'), [{ text: 'A &amp; B', at: 1 }])
})

test('a line without a time stays after the one it was written under', () => {
  const lines = linesOf('作词\n[00:10]一\n二\n[00:05]三\n[00:90]四')
  assert.deepEqual(lines.map(({ text }) => text), ['作词', '三', '一', '二', '四'])
  assert.deepEqual(timedOf(lines, 60), [{ at: 5, until: 10, first: 1, past: 2 }, { at: 10, until: 60, first: 2, past: 4 }])
})

test('Chinese with spaces and English in it, and English in Japanese', () => {
  const word = (one: string) => ({ love: 'L AH1 V' })[one]
  const pinyin = () => 'wo ai love ni ， hao'.split(' ')
  assert.equal(shapes('我爱 love 你，好', 'zh', { pinyin, word }), shapes('我爱你好', 'zh', { pinyin: () => ['wo', 'ai', 'ni', 'hao'] }).replace('a:a i:i ', 'a:a i:i R:- a:a D:narrow '))
  // Read by the user in their own way, without the comma.
  assert.equal(shapes('你，好', 'zh', { pinyin: () => ['ni', 'hao'] }), shapes('你好', 'zh', { pinyin: () => ['ni', 'hao'] }))
  assert.equal(shapes('きみ love', 'ja', { word }), `${shapes('きみ')} ${shapes('love', 'en', { word })}`)
})

test('of a line and its translation at the same time only the first is said', () => {
  assert.deepEqual(timedOf(linesOf('[00:01]空\n[00:01]sky\n[00:04]海\n[00:04]sea'), 9), [{ at: 1, until: 4, first: 0, past: 1 }, { at: 4, until: 9, first: 2, past: 3 }])
})
