import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Copying, StudioHost } from '../host.ts'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'

test('of a film file that takes a while it is told how far it is, and it can be stopped', async () => {
  const going: { how: Copying, done: (path: string) => void, fail: (error: unknown) => void }[] = []
  const work = (_: string, how: Copying | string, last?: Copying) => new Promise<string>((done, fail) => { going.push({ how: (last ?? how) as Copying, done, fail }) })
  const host = { writeFilm: async () => {}, films: async () => [{ id: 'a' }], figures: async () => [], readFilm: async () => ({ id: 'a', name: 'a' }), saveProject: work, takeFilm: work } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const saving = bench.saveFile('a', '/d')
  await new Promise(resolve => setTimeout(resolve))
  // Nothing is shown of one that is soon done; nor is another begun.
  assert.equal(bench.state.filing, null)
  await assert.rejects(bench.takeFile('/x.charafilm'), /filing/)
  going[0].how.onShare(0.4)
  const { filing } = bench.state as { filing: { what: string, share: number } | null }
  assert.deepEqual([filing?.what, filing?.share], ['save', 0.4])
  going[0].done('/d/a.charaproj')
  assert.equal(await saving, '/d/a.charaproj')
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

test('an AI is told how far a film file is that it has opened, and can stop it', { timeout: 60_000 }, async () => {
  let going: Copying | undefined
  const host = { films: async () => [], takeFilm: (_: string, how: Copying) => new Promise((_, fail) => { going = how; how.signal.addEventListener('abort', () => fail('stopped')) }) } as unknown as StudioHost
  const agent = new Agent(host, new Bench(host, () => {}), () => ({ state: 'none' }) as never, () => {})
  const ask = async (tool: string, args: Record<string, unknown>) => (await agent.answer({ client: 'x', from: 1, tool, args })) as { ok: boolean, code?: string, data?: { job: string, done?: number } }
  const asked = ask('open_project', { file: '/x.charafilm' })
  while (!going) await new Promise(resolve => setTimeout(resolve, 5))
  going.onShare(0.25)
  const { data } = await asked
  assert.equal(data!.done, 0.25)
  const cut = await ask('job', { job: data!.job, action: 'cancel' })
  assert.deepEqual([cut.ok, going.signal.aborted], [false, true])
  assert.notEqual(cut.code, 'cannot_do')
})
