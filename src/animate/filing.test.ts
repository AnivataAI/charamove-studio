import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Copying, StudioHost } from '../host.ts'
import { Bench } from './bench.ts'

test('of a film file that takes a while it is told how far it is, and it can be stopped', async () => {
  const going: { how: Copying, done: (path: string) => void, fail: (error: unknown) => void }[] = []
  const work = (_: string, how: Copying | string, last?: Copying) => new Promise<string>((done, fail) => { going.push({ how: (last ?? how) as Copying, done, fail }) })
  const host = { writeFilm: async () => {}, films: async () => [{ id: 'a' }], saveFilm: work, takeFilm: work } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const saving = bench.saveFile('a', '/d')
  await new Promise(resolve => setTimeout(resolve))
  // Nothing is shown of one that is soon done; nor is another begun.
  assert.equal(bench.state.filing, null)
  await assert.rejects(bench.takeFile('/x.charafilm'), /filing/)
  going[0].how.onShare(0.4)
  const { filing } = bench.state as { filing: { what: string, share: number } | null }
  assert.deepEqual([filing?.what, filing?.share], ['save', 0.4])
  going[0].done('/d/a.charafilm')
  assert.equal(await saving, '/d/a.charafilm')
  going[0].how.onShare(0.9)
  assert.equal(bench.state.filing, null)
  // By the user, or by the AI that asked for it.
  for (const by of ['user', 'agent'] as const) {
    const cut = new AbortController()
    const opening = assert.rejects(bench.takeFile('/x.charafilm', cut.signal), /stopped/)
    const { how, fail } = going.at(-1)!
    how.onShare(0.1)
    if (by === 'user') bench.state.filing!.stop(); else cut.abort()
    assert.equal(how.signal.aborted, true)
    fail('stopped')
    await opening
    assert.equal(bench.state.filing, null)
  }
})
