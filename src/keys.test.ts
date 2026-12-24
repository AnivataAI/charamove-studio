import type { KeyPress } from './keys.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commandsOf, isPlain, keyCaps, KEYS, nudgeOf } from './keys.ts'

const press = (key: string, held: Partial<KeyPress> = {}): KeyPress => ({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...held })

test('⌘ on a Mac and Ctrl elsewhere', () => {
  assert.deepEqual(commandsOf(press('s', { metaKey: true }), true), ['save'])
  assert.deepEqual(commandsOf(press('s', { ctrlKey: true }), true), [])
  assert.deepEqual(commandsOf(press('s', { ctrlKey: true }), false), ['save'])
  assert.deepEqual(commandsOf(press('s', { metaKey: true }), false), [])
})

test('undo and redo differ by Shift, whatever case the letter comes in', () => {
  assert.deepEqual(commandsOf(press('z', { metaKey: true }), true), ['undo'])
  assert.deepEqual(commandsOf(press('Z', { metaKey: true, shiftKey: true }), true), ['redo'])
  assert.deepEqual(commandsOf(press('y', { ctrlKey: true }), false), ['redo'])
})

test('a bracket sizes the brush alone and folds a panel with ⌘', () => {
  assert.deepEqual(commandsOf(press('['), true), ['smaller'])
  assert.deepEqual(commandsOf(press('[', { metaKey: true }), true), ['left'])
})

test('up and down choose a piece or move one, for the page to say which', () => {
  assert.deepEqual(commandsOf(press('ArrowUp'), true), ['previous', 'nudge'])
  assert.deepEqual(commandsOf(press('ArrowLeft'), true), ['nudge'])
  assert.deepEqual(nudgeOf(press('ArrowLeft', { shiftKey: true })), [-10, 0])
  assert.deepEqual(nudgeOf(press('ArrowDown')), [0, 1])
  assert.equal(nudgeOf(press('ArrowDown', { metaKey: true })), null)
})

test('nearer is + wherever the keyboard has it, and its key without Shift', () => {
  assert.deepEqual(commandsOf(press('=', { metaKey: true }), true), ['closer'])
  assert.deepEqual(commandsOf(press('+', { metaKey: true, shiftKey: true }), true), ['closer'])
  assert.deepEqual(commandsOf(press('+', { ctrlKey: true }), false), ['closer'])
  assert.deepEqual(commandsOf(press('-', { metaKey: true }), true), ['farther'])
  assert.deepEqual(commandsOf(press('+', { shiftKey: true }), true), [])
})

test('either delete key takes a piece off', () => {
  assert.deepEqual(commandsOf(press('Backspace'), true), ['remove'])
  assert.deepEqual(commandsOf(press('Delete'), true), ['remove'])
})

test('no two commands have the same keys', () => {
  const all = Object.values(KEYS).map(({ key, mod, shift }) => `${mod ? 'mod+' : ''}${shift ? 'shift+' : ''}${key}`)
  assert.equal(new Set(all).size, all.length)
})

test('keys are written the way each system writes them', () => {
  assert.deepEqual(keyCaps('redo', true), ['⇧', '⌘', 'Z'])
  assert.deepEqual(keyCaps('redo', false), ['Ctrl', 'Shift', 'Z'])
  assert.deepEqual(keyCaps('remove', true), ['⌫'])
  assert.equal(isPlain('save'), false)
  assert.equal(isPlain('remove'), true)
})
