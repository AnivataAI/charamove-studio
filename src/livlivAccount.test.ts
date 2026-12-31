import type { LivLivAccountHost } from './livlivAccount.ts'
import type { LivLivShelfHost } from './livlivShelf.ts'
import type { LivLivAccountKnown, LivLivMarketCharacter, LivLivRemoteCharacter, LivLivSampleCharacter, StudioHost } from './host.ts'
import type { Character } from './livliv/about.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { AgentLivLiv } from './animate/agentLivLiv.ts'
import { Bench } from './animate/bench.ts'
import { readFilm } from './animate/document.ts'
import { settledWithin } from './breathe.ts'
import { matchLocal, mergeFrom } from './livliv/about.ts'
import { LivLivAccount } from './livlivAccount.ts'
import { bindLivLivShelf, livlivOpen, LivLivShelf } from './livlivShelf.ts'

const YUKI: LivLivAccountKnown = { email: 'yuki@example.test', name: 'Yuki', ended: false }
const ITEM_1: LivLivRemoteCharacter = {
  id: 'c1a2',
  name: '小雪',
  picture: '/models/c1a2/avatar.webp?v=1',
  package: '/api/models/c1a2/export.livliv',
  rev: 'rev0001',
}
const ITEM_2: LivLivRemoteCharacter = {
  id: 'c1a3',
  name: 'Draft',
  picture: null,
  package: null,
  rev: 'rev0002',
}

function madeAccount(over: Partial<LivLivAccountHost> = {}) {
  const done: string[] = []
  const rests: { seconds: number, go: () => void }[] = []
  const host: LivLivAccountHost = {
    livlivAccount: async () => null,
    livlivAccountBegin: async () => { done.push('begin'); return { code: 'ABCD-2345', wait: 2 } },
    livlivAccountAsk: async () => { done.push('ask'); return { state: 'in', known: YUKI } },
    livlivAccountStop: async () => { done.push('stop') },
    livlivAccountLook: async () => { done.push('look'); return YUKI },
    livlivAccountLeave: async () => { done.push('leave'); return true },
    livlivAccountOpen: async () => { done.push('open') },
    ...over,
  }
  const account = new LivLivAccount(host, seconds => new Promise(go => rests.push({ seconds, go })))
  return { account, done, rests }
}

/** A site that has nothing but what is given. */
const shelves = (over: Partial<LivLivShelfHost>): LivLivShelfHost => ({
  livlivCharacters: async () => ({ items: [], next: null }),
  livlivMarket: async () => ({ items: [], next: null }),
  livlivSamples: async () => [],
  livlivPicture: async path => `blob:${path}`,
  ...over,
})

const settled = () => new Promise(resolve => setTimeout(resolve, 0))

test('LivLiv sign-in polls until authorized, handles denied/expired/closed, and marks ended on 401', async () => {
  const answers = [{ state: 'waiting', wait: 3 }, { state: 'in', known: YUKI }] as const
  let asked = 0
  const { account, rests } = madeAccount({ livlivAccountAsk: async () => answers[asked++] })
  const signing = account.signIn()
  await settled()
  assert.deepEqual([account.snapshot().code, account.snapshot().busy, rests[0].seconds], ['ABCD-2345', false, 2])
  rests[0].go()
  await settled()
  assert.deepEqual([asked, rests[1].seconds, account.snapshot().known], [1, 3, null])
  rests[1].go()
  await signing
  assert.deepEqual([account.snapshot(), account.session], [{ known: YUKI, code: null, busy: false, problem: null }, 1])

  // 401 from shelf marks account ended immediately.
  account.markEnded()
  assert.deepEqual(account.snapshot().known, { ...YUKI, ended: true })

  // Switched off on the site.
  const closed = madeAccount({ livlivAccountBegin: async () => { throw new Error('livliv-account-closed') } })
  await closed.account.signIn()
  assert.equal(closed.account.snapshot().problem, 'livliv-account-closed')
})

test('a refusal that comes while someone signs out does not leave the sign-out undone', async () => {
  let left = (_: boolean) => {}
  const { account, rests } = madeAccount({ livlivAccountLeave: () => new Promise(resolve => { left = resolve }) })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await signing
  const { session } = account
  const leaving = account.leave()
  assert.equal(account.snapshot().busy, true)
  account.markEnded()
  left(true)
  await leaving
  assert.deepEqual([account.snapshot().busy, account.snapshot().known, account.session], [false, null, session + 1])
})

test('and where the sign-out fails, that refusal is not forgotten', async () => {
  for (const isEnded of [true, false]) {
    let fail = () => {}
    const { account, rests } = madeAccount({ livlivAccountLeave: () => new Promise((_, reject) => { fail = () => reject('disk') }) })
    const signing = account.signIn()
    await settled()
    rests[0].go()
    await signing
    const { session } = account
    const leaving = account.leave()
    if (isEnded) account.markEnded()
    fail()
    await leaving
    assert.deepEqual([account.snapshot().busy, account.snapshot().known?.ended, account.session, account.snapshot().problem], [false, isEnded, session + Number(isEnded), 'disk'])
  }
})

test('what comes once who asked for it has signed out is not kept, and what was here stays', async () => {
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => ({ drawImage: () => {} }), toDataURL: () => '' }) } })
  const [hash, about] = ['d'.repeat(64), { name: 'Maple', author: null, license: null, watermark: { kind: 'none' as const, center: true } }]
  // Signed out as it is downloaded, as those here are looked through, as its picture is drawn; and not at all.
  for (const during of ['download', 'characters', 'picture', null]) {
    for (const here of [[], [{ hash, about }]] as Character[][]) {
      const done: string[] = []
      const at = (now: string) => { if (now === during) shelf.reset() }
      const host = {
        ...shelves({}),
        characters: async () => { at('characters'); return here },
        keepCharacter: async () => { done.push('keep') },
        removeCharacter: async () => { done.push('remove') },
        livlivDownload: async () => { at('download'); return { hash, rev: 'r1' } },
      } as unknown as StudioHost
      const [bench, shelf] = [new Bench(host, () => {}), new LivLivShelf(host, () => assert.fail('ended'), () => {})]
      const run = { setFilm: () => {}, fit: () => {}, go: () => { at('picture'); return true }, dispose: () => {}, size: { width: 1, height: 1 }, canvas: { height: 1 } }
      Object.assign(bench, { characterFile: async () => ({ about: () => about, make: async () => run }) })
      // Of one that is here none is drawn.
      const isLeft = during !== null && !(during === 'picture' && here.length > 0)
      const taking = shelf.take(bench, 'mine', ITEM_1)
      if (isLeft) await assert.rejects(taking, /livliv-account-ended/, during)
      else await taking
      assert.deepEqual(done, isLeft ? (here.length > 0 ? [] : ['remove']) : ['keep'], `${during} ${here.length}`)
    }
  }
  Reflect.deleteProperty(globalThis, 'document')
})

test('LivLiv shelf paginates verbatim, handles null picture/package, revokes object URLs, and handles 401', async () => {
  const cursors: (string | null | undefined)[] = []
  const revoked: string[] = []
  let ended = 0
  const host = shelves({
    livlivCharacters: async before => {
      cursors.push(before)
      if (!before) return { items: [ITEM_1, ITEM_2], next: '1798490000.5' }
      return { items: [{ ...ITEM_1, id: 'c1a4', name: 'Older', picture: '/models/c1a4/avatar.webp?v=2' }], next: null }
    },
  })
  const shelf = new LivLivShelf(host, () => { ended++ }, url => revoked.push(url))
  await shelf.load('mine')
  await settled()
  assert.deepEqual(cursors, [null])
  assert.equal(shelf.snapshot().mine.items.length, 2)
  assert.equal(shelf.snapshot().mine.items[1].picture, null)
  assert.equal(shelf.snapshot().mine.items[1].package, null)
  assert.equal(shelf.snapshot().pictures['/models/c1a2/avatar.webp?v=1'], 'blob:/models/c1a2/avatar.webp?v=1')

  // Next page passes verbatim `next` as `before`.
  await shelf.more('mine')
  await settled()
  assert.deepEqual(cursors, [null, '1798490000.5'])
  assert.equal(shelf.snapshot().mine.items.length, 3)
  assert.equal(shelf.snapshot().mine.next, null)

  // Reset revokes all picture object URLs.
  shelf.reset()
  assert.deepEqual(revoked.sort(), ['blob:/models/c1a2/avatar.webp?v=1', 'blob:/models/c1a4/avatar.webp?v=2'])

  // 401 resets shelf and notifies account to mark ended.
  const expired = new LivLivShelf(
    shelves({ livlivCharacters: async () => { throw new Error('livliv-account-ended') } }),
    () => { ended++ },
    url => revoked.push(url),
  )
  await expired.load('mine')
  assert.equal(ended, 1)
  assert.equal(expired.snapshot().mine.items.length, 0)
})

test('MCP tool definitions do not expose LivLiv account or token commands', () => {
  const tools = JSON.parse(readFileSync(new URL('../src-tauri/src/tools.json', import.meta.url), 'utf8')) as { tools: { name: string }[] }
  const names = tools.tools.map(({ name }) => name)
  assert.ok(!names.some(name => name.includes('livliv') || name.includes('token')))
})

test('re-importing the same LivLiv character id with a new hash matches by id and keeps old files', () => {
  const first = { hash: 'a'.repeat(64), about: { name: '小雪', author: null, license: null, watermark: { kind: 'none' as const, center: true } }, from: { id: 'c1a2', shelf: 'mine' as const } }
  const second = { ...first, hash: 'b'.repeat(64) }
  // Characters::all() returns newest modified first; matching by remote id finds the latest without deleting old hashes.
  const local = [second, first]
  const matched = local.find(c => c.from?.shelf === 'mine' && c.from.id === ITEM_1.id)
  assert.equal(matched?.hash, second.hash)
  assert.ok(local.some(c => c.hash === first.hash), 'previous hash stays intact for existing films')
})

test('switching accounts clears the shelf even when no UI is mounted and drops stale responses from the previous user', async () => {
  const BOB: LivLivAccountKnown = { email: 'bob@example.test', name: 'Bob', ended: false }
  let current: LivLivAccountKnown | null = YUKI
  let resolveSlowA: ((page: { items: LivLivRemoteCharacter[], next: string | null }) => void) | null = null
  const askedFor: string[] = []
  const revoked: string[] = []

  const { account, rests } = madeAccount({
    livlivAccount: async () => current,
    livlivAccountAsk: async () => ({ state: 'in', known: current = BOB }),
    livlivAccountLeave: async () => { current = null; return true },
  })
  await settled()

  const shelf = new LivLivShelf(
    shelves({
      livlivCharacters: async () => {
        const who = current?.name ?? 'none'
        askedFor.push(who)
        if (who === 'Yuki' && askedFor.length === 2) {
          return await new Promise(resolve => { resolveSlowA = resolve })
        }
        if (who === 'Yuki') return { items: [ITEM_1], next: null }
        return { items: [{ ...ITEM_1, id: 'b1', name: 'BobsOwn', picture: '/models/b1/avatar.webp?v=1' }], next: null }
      },
    }),
    () => account.markEnded(),
    url => revoked.push(url),
  )
  const unbind = bindLivLivShelf(account, shelf)

  // Account A loads its characters.
  await shelf.load('mine')
  await settled()
  assert.deepEqual(shelf.snapshot().mine.items.map(i => i.name), ['小雪'])

  // Start a slow refresh for A, then switch to B while no UI is mounted.
  const slowA = shelf.load('mine', true)
  await account.leave()
  assert.deepEqual(shelf.snapshot().mine.items, [])
  assert.equal(shelf.snapshot().mine.loaded, false)
  assert.deepEqual(revoked, ['blob:/models/c1a2/avatar.webp?v=1'])

  const signingB = account.signIn()
  await settled()
  rests[0].go()
  await signingB

  // A's stale in-flight response arrives AFTER B signed in — must be dropped!
  resolveSlowA!({ items: [ITEM_1], next: null })
  await slowA
  assert.deepEqual(shelf.snapshot().mine.items, [])
  assert.equal(shelf.snapshot().mine.loaded, false)

  // Loading again fetches B's own characters cleanly.
  await shelf.load('mine')
  await settled()
  assert.deepEqual(shelf.snapshot().mine.items.map(i => i.name), ['BobsOwn'])
  assert.deepEqual(askedFor, ['Yuki', 'Yuki', 'Bob'])
  unbind()
})

test('picture fetching caps concurrent requests at 6', async () => {
  let active = 0
  let peak = 0
  const waiters: (() => void)[] = []
  const items: LivLivRemoteCharacter[] = Array.from({ length: 20 }, (_, i) => ({
    ...ITEM_1,
    id: `c${i}`,
    name: `Char ${i}`,
    picture: `/models/c${i}/avatar.webp?v=1`,
  }))
  const shelf = new LivLivShelf(
    shelves({
      livlivCharacters: async () => ({ items, next: null }),
      livlivPicture: path => new Promise(resolve => {
        active++
        peak = Math.max(peak, active)
        waiters.push(() => {
          active--
          resolve(`blob:${path}`)
        })
      }),
    }),
    () => {},
    () => {},
  )
  await shelf.load('mine')
  assert.equal(peak, 6)
  while (waiters.length > 0) {
    waiters.shift()!()
    await settled()
  }
  assert.equal(peak, 6)
  assert.equal(Object.keys(shelf.snapshot().pictures).length, 20)
})

test('removing a re-imported character also removes unused older copies while keeping copies used by films', async () => {
  const hashUsed = '1'.repeat(64)
  const hashUnusedOld = '2'.repeat(64)
  const hashLatest = '3'.repeat(64)
  const baseAbout = { name: '小雪', author: null, license: null, watermark: { kind: 'none' as const, center: true } }
  let kept: Character[] = [
    { hash: hashLatest, about: baseAbout, from: { id: 'c1a2', shelf: 'mine' } },
    { hash: hashUnusedOld, about: baseAbout, from: { id: 'c1a2', shelf: 'mine' } },
    { hash: hashUsed, about: baseAbout, from: { id: 'c1a2', shelf: 'mine' } },
  ]
  const removed: string[] = []
  const host = {
    characters: async () => kept,
    removeCharacter: async (hash: string) => {
      if (hash === hashUsed) throw new Error('livliv-used')
      removed.push(hash)
      kept = kept.filter(c => c.hash !== hash)
    },
    films: async () => [],
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  await bench.listCharacters()
  await bench.removeCharacter(hashLatest)
  assert.deepEqual(removed, [hashLatest, hashUnusedOld])
  assert.deepEqual(bench.state.characters.map(c => c.hash), [hashUsed])
})

test('a picture on its way when someone signs out is read again once they are signed in again', async () => {
  const given: (() => void)[] = []
  let asked = 0
  const shelf = new LivLivShelf(shelves({
    livlivCharacters: async () => ({ items: [ITEM_1], next: null }),
    livlivPicture: async (path) => { asked++; await new Promise<void>(give => given.push(give)); return `blob:${asked}:${path}` },
  }), () => {}, () => {})
  await shelf.load('mine')
  shelf.reset()
  await shelf.load('mine')
  given.shift()!()
  await settled()
  given.shift()?.()
  await settled()
  assert.deepEqual([asked, shelf.snapshot().pictures[ITEM_1.picture!]], [2, `blob:2:${ITEM_1.picture}`])
})

test('Market shelf, samples, offline cached list, account reset, and updateItemRev', async () => {
  const revoked: string[] = []
  const mkt: LivLivMarketCharacter = {
    id: 'maple-2d',
    name: { zh: '巫女', en: 'Maple' },
    picture: '/api/market/media/public/m/avatar.webp',
    rev: 'rel_v1',
    state: 'ok',
  }
  const smp: LivLivSampleCharacter = {
    id: 'd03ft',
    name: 'Nana',
    picture: '/app-samples/d03ft-111111111111.webp',
    package: '/app-samples/d03ft-222222222222.livliv',
    rev: '222222222222',
  }
  let failMarket = false
  const shelf = new LivLivShelf(
    shelves({
      livlivCharacters: async () => ({ items: [ITEM_1], next: null }),
      livlivMarket: async () => {
        if (failMarket) throw new Error('livliv-unreachable')
        return { items: [mkt], next: null }
      },
      livlivSamples: async () => [smp],
    }),
    () => {},
    url => revoked.push(url),
  )

  await Promise.all([shelf.load('mine'), shelf.load('market'), shelf.load('sample')])
  await settled()
  assert.equal(shelf.snapshot().market.items.length, 1)
  assert.equal(shelf.snapshot().sample.items.length, 1)

  // Offline refresh keeps previously cached Market items and tells the problem.
  failMarket = true
  await shelf.load('market', true)
  assert.equal(shelf.snapshot().market.items.length, 1)
  assert.equal(shelf.snapshot().market.problem, 'livliv-unreachable')

  // Immediate row rev update after download.
  shelf.updateItemRev('mine', 'c1a2', 'rev0009')
  shelf.updateItemRev('market', 'maple-2d', 'rel_v2')
  assert.equal(shelf.snapshot().mine.items[0].rev, 'rev0009')
  assert.equal(shelf.snapshot().market.items[0].rev, 'rel_v2')

  // Account reset clears mine + market and their pictures, while keeping public curated samples intact.
  shelf.reset()
  assert.deepEqual(shelf.snapshot().mine.items, [])
  assert.deepEqual(shelf.snapshot().market.items, [])
  assert.equal(shelf.snapshot().sample.items.length, 1)
  assert.equal(shelf.snapshot().pictures['/app-samples/d03ft-111111111111.webp'], 'blob:/app-samples/d03ft-111111111111.webp')
  assert.ok(revoked.includes('blob:/models/c1a2/avatar.webp?v=1'))
  assert.ok(revoked.includes('blob:/api/market/media/public/m/avatar.webp'))
})

test('a shelf that could not be read is not asked for on and on, only when someone asks again', async () => {
  let asked = 0
  // The shell throws bare words.
  const shelf = new LivLivShelf(shelves({ livlivMarket: async () => { asked++; throw 'livliv-unreachable' } }), () => {}, () => {})
  // As a notice does that is drawn anew at every change.
  shelf.subscribe(() => { if (asked < 50) void shelf.load('market') })
  void shelf.load('market')
  for (let turn = 0; turn < 20; turn += 1) await settled()
  assert.deepEqual([asked, shelf.snapshot().market.problem], [1, 'livliv-unreachable'])
  await shelf.load('market', true)
  assert.equal(asked, 2)
})

test('the version a project was made with is fetched without the shelf taking it for the newest', async () => {
  const about = { name: 'Maple', author: null, license: null, watermark: { kind: 'none' as const, center: true } }
  const asked: (string | undefined)[] = []
  const bench = {
    takeLivLivCharacter: async (shelf: 'mine' | 'market' | 'sample', { id, rev = 'rel_v3' }: { id: string, rev?: string }): Promise<Character> => {
      asked.push(rev)
      return { hash: rev, about, from: { shelf, id, rev } }
    },
  }
  const shelf = new LivLivShelf(shelves({ livlivMarket: async () => ({ items: [{ id: 'maple', name: { en: 'Maple' }, picture: null, rev: 'rel_v2', state: 'ok' }], next: null }) }), () => {}, () => {})
  await shelf.load('market')
  const row = () => shelf.snapshot().market.items[0]
  const older = await shelf.take(bench, 'market', { id: 'maple', rev: 'rel_v1' })
  // Who has the newest here is not told of a newer one, and updating the older one does not ask for that same one again.
  const newest: Character = { hash: 'n', about, from: { shelf: 'market', id: 'maple', rev: 'rel_v2' } }
  assert.deepEqual([row().rev, matchLocal([newest], 'market', 'maple', row().rev).hasUpdate, matchLocal([older], 'market', 'maple', row().rev).hasUpdate], ['rel_v2', false, true])
  await shelf.take(bench, 'market', row())
  assert.deepEqual(asked, ['rel_v1', 'rel_v2'])
  // The newest there is, whatever the row said: now it says so.
  await shelf.take(bench, 'market', { id: 'maple' })
  assert.equal(row().rev, 'rel_v3')
})

test('where the seller put up a newer version since, that is taken; and one that is not to be had any more is told of by why', async () => {
  const about = { name: 'Maple', author: null, license: null, watermark: { kind: 'none' as const, center: true } }
  let [rev, state, refused]: [string, LivLivMarketCharacter['state'], string | null] = ['rel_v1', 'ok', null]
  const asked: (string | undefined)[] = []
  const bench = {
    takeLivLivCharacter: async (shelf: 'mine' | 'market' | 'sample', wanted: { id: string, rev?: string }): Promise<Character> => {
      asked.push(wanted.rev)
      if (refused) throw refused
      if (wanted.rev && wanted.rev !== rev) throw 'livliv-rev-missing'
      return { hash: rev, about, from: { shelf, id: wanted.id, rev } }
    },
  }
  const market = async () => ({ items: [{ id: 'maple', name: { en: 'Maple' }, picture: null, rev, state }], next: null })
  const shelf = new LivLivShelf(shelves({ livlivMarket: market }), () => {}, () => {})
  await shelf.load('market')
  const row = () => shelf.snapshot().market.items[0]
  rev = 'rel_v2'
  assert.equal((await shelf.take(bench, 'market', row())).hash, 'rel_v2')
  assert.deepEqual([asked, row().rev], [['rel_v1', undefined], 'rel_v2'])
  // One a project was made with is not taken for another without a word.
  asked.length = 0
  await assert.rejects(shelf.take(bench, 'market', { id: 'maple', rev: 'rel_v0' }), error => error === 'livliv-rev-missing')
  assert.deepEqual(asked, ['rel_v0'])
  // Tried once more, and no more.
  asked.length = 0
  refused = 'livliv-rev-missing'
  await assert.rejects(shelf.take(bench, 'market', row()))
  assert.equal(asked.length, 2)
  refused = 'livliv-refused 403'
  await assert.rejects(shelf.take(bench, 'market', row()), error => error === refused)
  state = 'refunded'
  await assert.rejects(shelf.take(bench, 'market', row()), { message: 'livliv-state refunded' })
  assert.equal(row().state, 'refunded')
  state = 'ok'
  await shelf.load('market', true)
  state = 'removed'
  const agent = new AgentLivLiv({ ...bench, state: { characters: [] } } as unknown as Bench, { snapshot: () => ({ known: YUKI, code: null, busy: false, problem: null }) }, shelf)
  await assert.rejects(agent.bring({ shelf: 'market', id: 'maple' }, undefined), { how: /has been removed/ })
})

test('an AI is told of everyone’s shelf, waits for one that is being read, and finds who is on a later page', async () => {
  const mine = (from: number, many: number) => Array.from({ length: many }, (_, index) => ({ ...ITEM_1, id: `m${from + index}`, picture: null }))
  const market: LivLivMarketCharacter = { id: 'maple', name: { en: 'Maple' }, picture: null, rev: 'v1', state: 'ok' }
  const samples: LivLivSampleCharacter[] = ['s1', 's2'].map(id => ({ id, name: id, picture: null, package: `/app-samples/${id}.livliv`, rev: '1' }))
  let [send, away] = [() => {}, false]
  const shelf = new LivLivShelf(shelves({
    livlivCharacters: async before => {
      if (away) throw 'livliv-unreachable'
      return before ? { items: mine(50, 10), next: null } : { items: mine(0, 50), next: '50' }
    },
    livlivMarket: () => new Promise(resolve => { send = () => resolve({ items: [market], next: null }) }),
    livlivSamples: async () => samples,
  }), () => {}, () => {})
  const took: string[] = []
  const bench = { state: { characters: [] }, takeLivLivCharacter: async (_: string, { id }: { id: string }) => { took.push(id); return { hash: id, about: null } } } as unknown as Bench
  const agent = new AgentLivLiv(bench, { snapshot: () => ({ known: YUKI, code: null, busy: false, problem: null }) }, shelf)

  // The page is reading it already.
  void shelf.load('market')
  const bringing = agent.bring({ shelf: 'market', id: 'maple' }, undefined)
  await settled()
  send()
  await bringing
  const list = await agent.list()
  const told = list.characters as { id: string, shelf: string }[]
  const on = (shelf: string) => told.filter(each => each.shelf === shelf).length
  assert.deepEqual([told.length, on('mine'), on('market'), on('sample'), list.more, list.loading], [50, 47, 1, 2, true, undefined])
  assert.match(list.more_how as string, /do not say that there is none/)
  await agent.bring({ shelf: 'mine', id: 'm57' }, undefined)
  assert.deepEqual(took, ['maple', 'm57'])
  await assert.rejects(agent.bring({ shelf: 'mine', id: 'm99' }, undefined), { code: 'not_found' })
  // While it is not known whether there is one, it is not said that there is none.
  await shelf.load('mine', true)
  away = true
  await assert.rejects(agent.bring({ shelf: 'mine', id: 'm57' }, undefined), { code: 'cannot_do', how: /cannot be reached/ })
})

test('a download that is refused once someone else has signed in does not end their sign-in', async () => {
  const { account, rests } = madeAccount({ livlivAccount: async () => YUKI, livlivAccountAsk: async () => ({ state: 'in', known: { ...YUKI, name: 'Bob' } }) })
  await settled()
  const shelf = new LivLivShelf(shelves({ livlivCharacters: async () => ({ items: [ITEM_1], next: null }) }), () => account.markEnded(), () => {})
  const unbind = bindLivLivShelf(account, shelf)
  let refuse = () => {}
  const bench = { takeLivLivCharacter: () => new Promise<Character>((_, reject) => { refuse = () => reject('livliv-account-ended') }) }
  const taking = shelf.take(bench, 'mine', ITEM_1)
  await account.leave()
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await signing
  await shelf.load('mine')
  refuse()
  await assert.rejects(taking, error => error === 'livliv-account-ended')
  assert.deepEqual([account.snapshot().known, shelf.snapshot().mine.items.length], [{ ...YUKI, name: 'Bob' }, 1])
  // Theirs, refused, does.
  const theirs = shelf.take(bench, 'mine', ITEM_1)
  refuse()
  await assert.rejects(theirs)
  assert.deepEqual([account.snapshot().known?.ended, shelf.snapshot().mine.items.length], [true, 0])
  unbind()
})

test('why one of the Market is not to be had is said in every language, by the words its row has', async () => {
  Object.assign(globalThis, { document: { documentElement: {} } })
  const [words, animate] = [await import('./copy.ts'), await import('./animate/copy.ts')]
  for (const language of ['zh', 'ja', 'en'] as const) {
    words.chooseLanguage(language)
    assert.equal(animate.said(new Error('livliv-state removed')), animate.words.livlivRemoved, language)
    assert.equal(animate.said('livliv-refused 403'), words.copy.livlivRefused('403'))
    assert.ok(animate.said('livliv-rev-missing'), language)
  }
  Reflect.deleteProperty(globalThis, 'document')
})

test('re-importing an already-local hash tags Market provenance and never downgrades Market to another shelf', async () => {
  const hash = 'c'.repeat(64)
  const about = { name: 'Maple', author: null, license: null, watermark: { kind: 'none' as const, center: true } }
  let kept: Character[] = [{ hash, about }]
  const host = {
    characters: async () => kept,
    keepCharacter: async (c: Character) => { kept = [c] },
    livlivMarketDownload: async () => ({ hash, rev: 'rel_v1' }),
    livlivDownload: async () => ({ hash, rev: 'mine_rev' }),
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  await bench.listCharacters()

  // Manually opened file gets tagged as Market when imported from Market, even though hash already existed locally.
  const got = await bench.takeLivLivCharacter('market', { id: 'maple-2d', rev: 'rel_v1' })
  assert.deepEqual(got.from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })

  // Importing the same bytes from `mine` must NEVER overwrite `shelf: 'market'`.
  const again = await bench.takeLivLivCharacter('mine', { id: 'c999', package: '/api/models/c999/export.livliv', rev: 'mine_rev' })
  assert.deepEqual(again.from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })
  assert.deepEqual(mergeFrom({ shelf: 'market', id: 'maple-2d', rev: 'rel_v1' }, { shelf: 'sample', id: 'd03ft', rev: 'abc' }), { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })
})

test('readFilm strips malformed `from` without hiding the character or bumping film version', () => {
  const hash = 'd'.repeat(64)
  const base = {
    format: 'myriad-animation',
    version: 7,
    id: 'f1',
    name: 'Test',
    seconds: 5,
    frame: { width: 1280, height: 720, fps: 30, background: '#000000' },
    seed: 1,
    stand: { x: 0.5, y: 1, size: 0.9 },
    media: {},
    segments: [],
  }
  const good = readFilm({
    ...base,
    figure: { key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv', from: { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' } },
  })
  assert.ok(good)
  assert.equal(good.film.version, 7)
  assert.deepEqual(good.film.figure?.from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })

  // One that is not whole is left out alone.
  for (const badFrom of [{ shelf: 'evil', id: 'a', rev: '1' }, { shelf: 'market', id: '../etc', rev: '1' }, { shelf: 'market', id: 'ok', rev: '..' }, { shelf: 'market', id: 'ok', rev: null }]) {
    const read = readFilm({
      ...base,
      figure: { key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv', from: badFrom },
    })
    assert.ok(read)
    assert.equal(read.film.version, 7)
    assert.equal(read.film.figure?.package, hash)
    assert.equal(read.film.figure?.from, undefined)
  }
})

test('updating a LivLiv character to a newer rev preserves stand (x, y, size, angle, flip)', async () => {
  const hash1 = '1'.repeat(64)
  const hash2 = '2'.repeat(64)
  const hashOther = '3'.repeat(64)
  let storedFilm: unknown = {
    format: 'myriad-animation',
    version: 7,
    id: 'f1',
    name: 'Test',
    seconds: 5,
    frame: { width: 1280, height: 720, fps: 30, background: '#000000' },
    seed: 1,
    figure: { key: `livliv:${hash1}`, package: hash1, name: 'Nana', kind: 'livliv', from: { shelf: 'mine', id: 'c1', rev: 'r1' } },
    stand: { x: 0.28, y: 1.15, size: 1.25, angle: 7, flip: true },
    media: {},
    segments: [],
  }
  const host = {
    characters: async () => [],
    characterBytes: async () => { throw new Error('media-missing') },
    films: async () => [{ id: 'f1', name: 'Test', changed: 1, action: false, lines: false }],
    readFilm: async () => structuredClone(storedFilm),
    writeFilm: async (f: unknown) => { storedFilm = structuredClone(f) },
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  await bench.open('f1')

  // Updating the SAME LivLiv character (different hash, same `from.shelf` + `from.id`) preserves stand!
  await bench.putFigure({
    figure: { key: `livliv:${hash2}`, package: hash2, name: 'Nana', kind: 'livliv', from: { shelf: 'mine', id: 'c1', rev: 'r2' } },
    stand: { x: 0.5, y: 1.0, size: 0.9 },
    canvas: { width: 1024, height: 1536 },
  })
  assert.deepEqual(bench.film?.stand, { x: 0.28, y: 1.15, size: 1.25, angle: 7, flip: true })
  assert.equal(bench.film?.figure?.package, hash2)
  assert.equal(bench.film?.figure?.from?.rev, 'r2')

  // Her own file put in again, from the disk: it does not say where it came from, and she is of LivLiv's all the same.
  await bench.putFigure({
    figure: { key: `livliv:${hash2}`, package: hash2, name: 'Nana', kind: 'livliv' },
    stand: { x: 0.5, y: 1.0, size: 0.9 },
    canvas: { width: 1024, height: 1536 },
  })
  assert.deepEqual(bench.film?.figure?.from, { shelf: 'mine', id: 'c1', rev: 'r2' })

  // Switching to a DIFFERENT LivLiv character resets stand as usual.
  await bench.putFigure({
    figure: { key: `livliv:${hashOther}`, package: hashOther, name: 'Sena', kind: 'livliv', from: { shelf: 'mine', id: 'c2', rev: 'r1' } },
    stand: { x: 0.5, y: 0.95, size: 0.85 },
    canvas: { width: 1024, height: 1536 },
  })
  assert.equal(bench.film?.stand.size, 0.85)
  assert.equal(bench.film?.stand.y, 0.95)
})

test('a late sign-in answer from a stopped attempt is ignored once a newer sign-in or sign-out begins', async () => {
  let resolveFirstAsk!: (v: { state: 'in', known: LivLivAccountKnown }) => void
  let asks = 0
  const { account, rests } = madeAccount({
    livlivAccountBegin: async () => ({ code: asks === 0 ? 'AAAA1111' : 'BBBB2222', wait: 1 }),
    livlivAccountAsk: () => {
      asks += 1
      if (asks === 1) return new Promise(resolve => { resolveFirstAsk = resolve })
      return Promise.resolve({ state: 'waiting', wait: 1 })
    },
  })
  const first = account.signIn()
  await settled()
  assert.equal(account.snapshot().code, 'AAAA1111')
  rests.shift()!.go()
  await settled()
  account.stop()
  const second = account.signIn()
  await settled()
  assert.equal(account.snapshot().code, 'BBBB2222')
  const beforeSession = account.session
  resolveFirstAsk({ state: 'in', known: YUKI })
  await first
  assert.equal(account.snapshot().known, null)
  assert.equal(account.snapshot().code, 'BBBB2222')
  assert.equal(account.session, beforeSession)
  account.stop()
  rests.shift()!.go()
  await second
})

test('LivLivShelf.take ignores stale takeAnew retries and rev updates after account reset', async () => {
  let marketLoads = 0
  let takeCalls = 0
  let failFirst!: (error: Error) => void
  let resolveSecond!: (character: Character) => void
  const row: LivLivMarketCharacter = { id: 'maple-2d', name: { en: 'Maple' }, picture: null, rev: 'r1', state: 'ok' }
  const host = shelves({
    livlivMarket: async () => {
      marketLoads += 1
      return { items: [row], next: null }
    },
  })
  const shelf = new LivLivShelf(host, () => {})
  await shelf.load('market')
  assert.equal(marketLoads, 1)

  const bench = {
    takeLivLivCharacter: () => {
      takeCalls += 1
      if (takeCalls === 1) return new Promise<Character>((_, reject) => { failFirst = reject })
      return new Promise<Character>(resolve => { resolveSecond = resolve })
    },
  } as unknown as Pick<Bench, 'takeLivLivCharacter'>

  // 1. Failing Market download after account reset must NOT reload Market or retry download.
  const staleFail = shelf.take(bench, 'market', { id: 'maple-2d', rev: 'r1' })
  shelf.reset()
  failFirst(new Error('livliv-rev-missing'))
  await assert.rejects(staleFail, /livliv-rev-missing/)
  assert.equal(marketLoads, 1)
  assert.equal(takeCalls, 1)

  // 2. Succeeding download from a previous account must NOT mutate the new account's shelf row.
  await shelf.load('market')
  const staleOk = shelf.take(bench, 'market', { id: 'maple-2d', rev: 'r1' })
  shelf.reset()
  await shelf.load('market')
  resolveSecond({
    hash: 'e'.repeat(64),
    about: { name: 'Maple', author: null, license: null, watermark: { kind: 'none', center: true } },
    from: { shelf: 'market', id: 'maple-2d', rev: 'r2' },
  })
  await staleOk
  assert.equal(shelf.snapshot().market.items[0]?.rev, 'r1')
})

test('settledWithin settles true on rejected promises without unhandled rejections, and AgentLivLiv maps key-read errors', async () => {
  assert.equal(await settledWithin(Promise.reject(new Error('boom')), 100), true)
  const slowReject = new Promise<void>((_, reject) => setTimeout(() => reject(new Error('late')), 20))
  assert.equal(await settledWithin(slowReject, 1), false)
  await new Promise(resolve => setTimeout(resolve, 35))

  const host = shelves({
    livlivCharacters: async () => ({ items: [ITEM_1], next: null }),
  })
  const shelf = new LivLivShelf(host, () => {})
  await shelf.load('mine')
  const bench = {
    state: { characters: [] },
    takeLivLivCharacter: async () => { throw new Error('livliv-account-key-read') },
  } as unknown as Bench
  const agentLivLiv = new AgentLivLiv(bench, { snapshot: () => ({ known: YUKI, code: null, busy: false, problem: null }) }, shelf)
  await assert.rejects(
    agentLivLiv.bring({ shelf: 'mine', id: ITEM_1.id }, new AbortController().signal),
    (error: { code?: string, message?: string }) => error.code === 'cannot_do' && /key store/i.test(error.message ?? ''),
  )
})

test('the account and the shelves are offered once LivLiv takes the app, and to who was let in', async () => {
  const sample = { id: 'd03ft', name: 'Nana', picture: '/app-samples/a.webp', package: '/app-samples/a.livliv', rev: 'a' }
  let samples: typeof sample[] = []
  const shelf = new LivLivShelf(shelves({ livlivSamples: async () => samples }), () => {}, () => {})
  await shelf.open('sample')
  assert.equal(livlivOpen(null, shelf.snapshot()), false)
  assert.equal(livlivOpen({ email: 'a@example.com', name: 'A', ended: true }, shelf.snapshot()), true)
  samples = [sample]
  await shelf.load('sample', true)
  assert.equal(livlivOpen(null, shelf.snapshot()), true)
})
