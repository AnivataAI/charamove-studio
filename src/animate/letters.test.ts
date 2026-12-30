import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inLetters } from './letters.ts'

const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'))

test('a text file is read in the letters it is written in, whatever the page is in', () => {
  const files = { おはよう: '82a882cd82e682a4', 早上好: 'd4e7c9cfbac3', '早上好！我们走吧。': 'd4e7c9cfbac3a3a1ced2c3c7d7dfb0c9a1a3', 'アリス、行こう！': '8341838a83588141 8d7382b182a48149'.replace(' ', ''), 'Hi é': '486920c3a9' }
  for (const [text, hex] of Object.entries(files)) for (const page of ['ja', 'zh', 'ko']) assert.equal(inLetters(bytes(hex), page), text)
  assert.equal(inLetters(bytes('fffe42304430'), 'zh').replace('\uFEFF', ''), 'あい')
  // Korean's own letters are read on a Korean page; Chinese there is still Chinese.
  assert.equal(inLetters(bytes('bec8b3e7c7cfbcbcbfe40abfc0b4c3b5b520b0b0c0cc20b0a1bfe4'), 'ko'), '안녕하세요\n오늘도 같이 가요')
  assert.equal(inLetters(bytes('ced2d4dad5e2c0efb5c8c4e3a3acbdf1ccecb5c4b7e7badcc7e1'), 'ko'), '我在这里等你，今天的风很轻')
})
