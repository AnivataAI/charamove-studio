import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pieceRows } from './edits.ts'
import { middleColour, ownerOf, sideOf, sleevedRows } from './sleeveOwner.ts'

test('garments of their own that end past the shoulder could have sleeves, on a package split into pieces', () => {
  const ids = ['topwear:cardigan-front@l', 'topwear:sailor-collar', 'topwear:peplum-ruffle-skirt', 'topwear:neck-bow', 'neckwear:choker']
  const playback = {
    version: 9,
    layers: [{ name: 'topwear', role: 'topwear' }, ...ids.map(id => ({ name: id, role: id.split(':')[0], piece: id }))],
    pieces: { pieces: ids.map(id => ({ id, kind: id === 'topwear:neck-bow' ? 'accessory' : 'garment' })) },
  }
  const found = (of: typeof playback) => sleevedRows(of, pieceRows(of)).map(row => row.target)
  assert.deepEqual(found(playback), ['topwear:cardigan-front@l'])
  assert.deepEqual(found({ ...playback, version: 8 }), [])
})

test('a sleeve is of the garment on its side that has its colour, in light or shade', () => {
  // The colours of a cardigan's sleeves and fronts, and of the white shirt and dark jacket of others.
  const [left, right] = [[164, 170, 226], [225, 200, 238]] as const
  const garments = [
    { target: 'topwear:shirt', colour: [236, 226, 240] as [number, number, number] },
    { target: 'topwear:cardigan-front@l', side: 'L' as const, colour: [178, 176, 230] as [number, number, number] },
    { target: 'topwear:cardigan-front@r', side: 'R' as const, colour: [236, 215, 243] as [number, number, number] },
  ]
  assert.equal(ownerOf('L', [...left], garments), 'topwear:cardigan-front@l')
  assert.equal(ownerOf('R', [...right], garments), 'topwear:cardigan-front@r')
  assert.equal(ownerOf('L', [40, 60, 90], garments), undefined)
  assert.equal(ownerOf('L', [...left], [{ target: 'topwear:gone' }]), undefined)
  assert.deepEqual(['a:b@l', 'a:b@r', 'a:b'].map(sideOf), ['L', 'R', undefined])
})

test('the middle colour is of what is drawn, and in the mask', () => {
  const data = new Uint8ClampedArray([10, 20, 30, 255, 200, 0, 0, 0, 90, 90, 90, 255, 12, 22, 32, 255])
  assert.deepEqual(middleColour(data, new Uint8Array([1, 1, 0, 1])), [10, 20, 30])
  assert.equal(middleColour(data, new Uint8Array(4)), undefined)
})
