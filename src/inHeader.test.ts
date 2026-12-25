import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inHeader } from './inHeader.ts'

test('a name in any script goes in a header, and comes out of it as it was', () => {
  for (const value of ['cues/朝1.json', 'quest 第1句/0000.png', '🎐.png', 'a "b" \\ c.png', ['/Users/花/写真', 'é\n']]) {
    const said = inHeader(value)
    assert.doesNotThrow(() => new Headers({ 'x-frame-path': said }))
    assert.match(said, /^[ -~]*$/)
    assert.deepEqual(JSON.parse(said), value)
  }
})
