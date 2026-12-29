import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readLines, unreadIn } from './hearing.ts'

test('a line whose kanji no reading was found for is told; one that is given its own is not', async () => {
  const lines = ['空を見る', 'そら', '𠮟る']
  // A dictionary that knows one of them.
  const host = { readings: async (asked: string[]) => asked.map(line => line.replace('空を見る', 'ソラヲミル')) }
  assert.deepEqual(unreadIn(lines, await readLines(host, lines, { language: 'ja' }), { language: 'ja' }), ['𠮟る'])
  assert.deepEqual(unreadIn(lines, await readLines(host, lines, { language: 'ja', readings: { 𠮟: 'しか' } }), { language: 'ja' }), [])
  assert.deepEqual(unreadIn(['你好'], ['你好'], { language: 'zh' }), [])
})
