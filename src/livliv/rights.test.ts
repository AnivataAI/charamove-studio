import type { About } from './about.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aboutOf } from './about.ts'
import { madeOf, mayGoOn, sourceOf } from './made.ts'
import { isMarket, rightsOf, whyNotLivLiv } from './rights.ts'
import { madeOfHash, mayTake } from './take.ts'
import { takenWithBones } from '../takeOut.ts'

const about = (more: Partial<About> = {}): About => ({ name: 'Liv', author: null, license: { id: 'LicenseRef-LivLiv-Terms' }, watermark: { kind: 'none', center: true }, ...more })
const marked = (kind: About['watermark']['kind']) => about({ watermark: { kind, center: true } })

test('one of the user\'s own may be changed in every way, and written', () => {
  assert.deepEqual(rightsOf(about(), { id: 'c1', shelf: 'mine' }), { keep: null, pixels: null, export: null })
  assert.deepEqual(rightsOf(about({ license: null })), { keep: null, pixels: null, export: null })
})

test('one from the Market is only played, by where it came from or by its own licence', () => {
  const market = { keep: 'livliv-market-locked', pixels: 'livliv-market-locked', export: 'livliv-market-locked' }
  assert.deepEqual(rightsOf(about(), { id: 'maple', shelf: 'market' }), market)
  assert.deepEqual(rightsOf(about({ license: { id: 'LicenseRef-LivLiv-Market-Commercial' } })), market)
  assert.ok(!isMarket(about({ license: { id: 'LicenseRef-LivLiv-Marketplace' } })))
})

test('a mark that is drawn into the pictures keeps them; terms without derivatives keep what was changed with the user', () => {
  assert.deepEqual(rightsOf(marked('livliv')), { keep: null, pixels: 'livliv-pixels-locked', export: null })
  assert.deepEqual(rightsOf(marked('other')), { keep: null, pixels: 'livliv-pixels-locked', export: 'livliv-mark-unknown' })
  assert.deepEqual(rightsOf(about({ license: { id: 'CC-BY-NC-ND-4.0' } })), { keep: null, pixels: null, export: 'livliv-nd-no-export' })
})

test('a figure is written as a LivLiv character by what the one it was made of allows', () => {
  const of = (license: string, watermark: unknown = { kind: 'none' }) => whyNotLivLiv({ madeFrom: { format: 'livliv', name: 'M', license: { id: license }, watermark } })
  assert.equal(whyNotLivLiv({ layers: [] }), null, 'one of ours')
  assert.deepEqual([of('CC-BY-NC-SA-4.0', { kind: 'livliv', center: false }), of('LicenseRef-LivLiv-Market-Free'), of('CC BY-ND 4.0'), of('CC-BY-4.0', { kind: 'seal' })], [null, 'livliv-market-locked', 'livliv-nd-no-export', 'livliv-mark-unknown'])
})

test('one had on the Market is not written back, whatever its licence says', () => {
  const made = (lost: object) => ({ madeFrom: { format: 'livliv', name: 'M', license: { id: 'LicenseRef-LivLiv-Samples-1.1' }, watermark: { kind: 'none' }, lost } })
  assert.equal(whyNotLivLiv(made({ market: true })), 'livliv-market-locked')
  assert.equal(madeOf(made({ market: true }))!.lost.market, true)
  assert.deepEqual([whyNotLivLiv(made({})), whyNotLivLiv(made({ market: 'yes' }))], [null, null])
})

test('nor does a piece of one that was made before its character was had there, by any way there is', async () => {
  const [market, mine, other] = ['a', 'b', 'c'].map(each => each.repeat(64))
  const host = { hadOnMarket: async () => [market] }
  const made = (hash: string | null, dressed = '') => ({ sourceMasterAssetId: hash === null ? 'portrait' : `livliv:${hash}${dressed}`, anime25dPlayback: hash === null ? {} : { madeFrom: { format: 'livliv', name: 'M', watermark: { kind: 'none' } } } })
  assert.deepEqual([made(market, ':hat=0'), made(null)].map(madeOfHash), [market, null])
  const may = (from: ReturnType<typeof made>, onto: ReturnType<typeof made>) => mayTake(host, from, onto)
  assert.deepEqual(await Promise.all([may(made(market), made(mine)), may(made(market, ':hat=0'), made(null)), may(made(mine), made(market))]), [false, false, false])
  assert.deepEqual(await Promise.all([may(made(market), made(market, ':hat=0')), may(made(mine), made(other)), may(made(null), made(market))]), [true, true, true])
  // Whoever takes one, the user or an AI, takes it so.
  const shell = { ...host, takePiece: async () => assert.fail('taken') } as never
  await assert.rejects(takenWithBones(shell, 'v1', made(market), 'headwear-hat', made(mine)), /livliv-stays-on/)
})

test('a piece of one had on the Market goes on none that is not', () => {
  const made = (lost: object) => ({ madeFrom: { format: 'livliv', name: 'M', watermark: { kind: 'none' }, lost } })
  assert.deepEqual([mayGoOn(made({ market: true }), made({})), mayGoOn(made({ market: true }), made({ market: true })), mayGoOn(made({}), made({}))], [false, true, true])
})

test('a licence is kept as long as the format lets it be', () => {
  const id = `LicenseRef-${'x'.repeat(69)}`
  assert.equal(aboutOf({ name: 'M', meta: { license: { id } } } as never).license?.id, id)
})

test('a mark that is not said as one is a mark all the same', () => {
  for (const watermark of [42, 'seal', [], true, { kind: 42 }, { kind: null }]) {
    const model = { name: 'Bad', meta: { watermark } } as never
    const source = sourceOf(model, aboutOf(model))
    for (const madeFrom of [source, { format: 'livliv', name: 'Bad', watermark }]) {
      assert.equal(madeOf({ madeFrom })!.about.watermark.kind, 'other', JSON.stringify(watermark))
      assert.equal(whyNotLivLiv({ madeFrom }), 'livliv-mark-unknown')
    }
  }
})
