import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readingTime } from './saying.ts'

test('what was done goes by itself, a longer one later', () => {
  const short = readingTime({ text: '已生成初稿。', good: true })!
  const long = readingTime({ text: '已生成 63 个口型、4 句字幕。没有台词，仅按声音生成，可能缺少闭口音。' })!
  assert.ok(short >= 4_000 && short < long && long <= 12_000)
  assert.equal(readingTime({ text: 'a'.repeat(2_000) }), 12_000)
})

test('what went wrong, and where a file was put, are there until they are closed', () => {
  assert.equal(readingTime({ text: '无法保存', bad: true }), null)
  assert.equal(readingTime({ text: '已导出到 /tmp/a', good: true, stays: true }), null)
})
