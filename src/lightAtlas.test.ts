import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shades } from './lightAtlas.ts'
import { AT_REST, LIGHTS, lightOf } from './looking.ts'

test('only the lights across her need the light atlas', () => {
  const by = Object.groupBy(LIGHTS, light => shades(lightOf({ ...AT_REST, light })) ? 'atlas' : 'none')
  assert.deepEqual(by.atlas, ['lit', 'dramatic', 'sunset', 'stage'])
  assert.ok(by.none?.includes('off') && by.none.includes('site'))
})
