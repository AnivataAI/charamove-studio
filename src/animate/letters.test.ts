import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inLetters } from './letters.ts'

const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'))

test('a text file is read in the letters it is written in, whatever the page is in', () => {
  const files = { おはよう: '82a882cd82e682a4', 早上好: 'd4e7c9cfbac3', '早上好！我们走吧。': 'd4e7c9cfbac3a3a1ced2c3c7d7dfb0c9a1a3', 'アリス、行こう！': '8341838a83588141 8d7382b182a48149'.replace(' ', ''), 'Hi é': '486920c3a9' }
  for (const [text, hex] of Object.entries(files)) for (const ja of [true, false]) assert.equal(inLetters(bytes(hex), ja), text)
  assert.equal(inLetters(bytes('fffe42304430'), false).replace('\uFEFF', ''), 'あい')
})
