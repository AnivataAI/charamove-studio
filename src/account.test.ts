import type { AccountHost } from './account.ts'
import type { AccountKnown } from './host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account } from './account.ts'

const MIRA: AccountKnown = { name: 'Mira', points: 12, ended: false }

/** Of what is received nothing is told here, and nothing stops it. */
const HOW = { onShare: () => {}, signal: new AbortController().signal }

/** A host that writes down what is asked, and an account that rests until it is told to go on. */
function made(over: Partial<AccountHost> = {}) {
  const done: string[] = []
  const rests: { seconds: number, go: () => void }[] = []
  const host: AccountHost = {
    account: async () => null,
    accountBegin: async () => { done.push('begin'); return { code: 'ABCD-2345', wait: 5 } },
    accountAsk: async () => { done.push('ask'); return { state: 'in', known: MIRA } },
    accountStop: async () => { done.push('stop') },
    accountLook: async () => { done.push('look'); return MIRA },
    accountLeave: async () => { done.push('leave'); return true },
    accountPage: async page => { done.push(page) },
    accountHandoff: async () => { done.push('handoff'); return { pending: null, session_hint: 'a1b2c3' } },
    accountReceive: async () => { done.push('receive'); return { key: 'local', name: 'Figure', versions: ['local'] } },
    ...over,
  }
  const account = new Account(host, seconds => new Promise(go => rests.push({ seconds, go })))
  return { account, done, rests }
}
const settled = () => new Promise(resolve => setTimeout(resolve, 0))

test('a saved sign-in wakes once on startup and renews only when due, without checking handoffs', async () => {
  const saved = { ...MIRA, mode: 'saved' as const, renew_at: 0 }
  let looks = 0
  const { account, done } = made({
    account: async () => saved,
    accountLook: async () => {
      looks++
      return { ...saved, renew_at: Math.floor(Date.now() / 1000) + 3300 }
    },
  })
  await Promise.all([account.renew(), account.renew(), account.look()])
  assert.equal(looks, 1)
  await account.renew()
  assert.equal(looks, 1)
  assert.deepEqual(done, [])
  await account.leave()
  await account.renew()
  assert.equal(looks, 1)
  assert.equal(account.snapshot().known, null)
  assert.deepEqual(done, ['leave'])
})

test('automatic checks ignore short, ended and uncertain sessions and retry a temporary outage', async () => {
  for (const known of [null, MIRA, { ...MIRA, ended: true, renew_at: 0 }, { ...MIRA, mode: 'uncertain' as const, renew_at: null }]) {
    const { account, done } = made({ account: async () => known })
    await account.renew()
    assert.deepEqual(done, [])
  }
  const due = { ...MIRA, mode: 'memory' as const, renew_at: 1 }
  let offline = true
  const { account, done } = made({
    account: async () => due,
    accountLook: async () => {
      if (offline) throw new Error('account-unreachable')
      return { ...due, renew_at: 4_000_000_000 }
    },
  })
  await account.renew()
  assert.equal(account.snapshot().known, due)
  assert.equal(account.snapshot().problem, 'account-unreachable')
  offline = false
  await account.renew()
  assert.equal(account.snapshot().known?.renew_at, 4_000_000_000)
  assert.equal(account.snapshot().problem, null)
  assert.deepEqual(done, [])
})

test('a key store that refuses is asked again only when the user says so', async () => {
  const due = { ...MIRA, mode: 'saved' as const, renew_at: 0 }
  let [looks, closed] = [0, true]
  const { account } = made({
    account: async () => due,
    accountLook: async () => {
      looks++
      if (closed) throw new Error('account-key-read')
      return { ...due, renew_at: 4_000_000_000 }
    },
  })
  await account.renew()
  assert.deepEqual([looks, account.snapshot().problem], [1, 'account-key-read'])
  account.hush()
  await account.renew()
  assert.deepEqual([looks, account.snapshot().problem], [1, null])
  // The settings say it, and do not ask either.
  await account.look()
  assert.deepEqual([looks, account.snapshot().problem], [1, 'account-key-read'])
  await account.look(true)
  assert.equal(looks, 2)
  await account.renew()
  assert.equal(looks, 2)
  closed = false
  await account.look(true)
  assert.deepEqual([looks, account.snapshot().problem], [3, null])
  await account.look()
  assert.equal(looks, 4)
})

test('handoffs are checked on request and imported only after confirmation of the current preview', async () => {
  const job = { job_id: 'a'.repeat(32), expires_at: Date.now() + 240_000 }
  const { account, done } = made({ account: async () => MIRA, accountHandoff: async () => ({ pending: { ...job } }) })
  await account.look()
  assert.deepEqual(done, ['look'])
  const first = (await account.handoff())?.pending
  assert.ok(first)
  account.dismissHandoff()
  assert.equal(await account.receive(first, HOW), undefined)
  const next = (await account.handoff())?.pending
  assert.ok(next)
  assert.equal(await account.receive(first, HOW), undefined)
  assert.deepEqual(done, ['look'])
  const [figure, duplicate] = await Promise.all([account.receive(next, HOW), account.receive(next, HOW)])
  assert.equal(figure?.key, 'local')
  assert.equal(duplicate, undefined)
  assert.deepEqual(done, ['look', 'receive'])
})

test('one that was stopped while it came is said to be, with no wrong of the account', async () => {
  const selection = { job_id: 'a'.repeat(32), expires_at: Date.now() + 60_000 }
  const { account } = made({
    account: async () => MIRA,
    accountHandoff: async () => ({ pending: selection }),
    accountReceive: async () => { throw new Error('stopped') },
  })
  await account.look()
  await account.handoff()
  assert.equal(await account.receive(selection, HOW), undefined)
  assert.deepEqual([account.snapshot().problem, account.snapshot().busy, account.snapshot().known], ['account-transfer-stopped', false, MIRA])
})

test('who was let in by a code given up is shown once the next one is given up too', async () => {
  let shell: AccountKnown | null = null
  const { account } = made({ account: async () => shell, accountAsk: () => new Promise(() => {}) })
  void account.signIn()
  await settled()
  account.stop()
  await settled()
  assert.equal(account.snapshot().known, null)
  // The shell took it in as the window was closed; its answer never came to be looked at.
  shell = MIRA
  void account.signIn()
  await settled()
  account.stop()
  await settled()
  assert.equal(account.snapshot().known, MIRA)
})

test('a missing, expired or revoked sign-in cannot receive a figure', async () => {
  const none = made()
  await settled()
  assert.equal(await none.account.handoff(), undefined)
  assert.deepEqual(none.done, [])
  const empty = made({ account: async () => MIRA })
  const expired = made({ account: async () => MIRA, accountHandoff: async () => ({ pending: { job_id: 'a'.repeat(32), expires_at: 1 } }) })
  const ended = made({ account: async () => MIRA, accountHandoff: async () => { throw new Error('account-ended') } })
  await settled()
  assert.deepEqual(await empty.account.handoff(), { pending: null, session_hint: 'a1b2c3' })
  assert.deepEqual(empty.done, ['handoff'])
  const job = (await expired.account.handoff())?.pending
  assert.ok(job)
  assert.equal(await expired.account.receive(job, HOW), undefined)
  assert.equal(expired.account.snapshot().problem, 'account-transfer-gone')
  assert.deepEqual(expired.done, [])
  assert.equal(await ended.account.handoff(), undefined)
  assert.equal(ended.account.snapshot().known?.ended, true)
  assert.equal(ended.account.snapshot().busy, false)
})

test('settings opened during restore recheck the grant once and notice revocation', async () => {
  let restore!: (known: AccountKnown) => void
  let checks = 0
  const { account } = made({
    account: () => new Promise(resolve => { restore = resolve }),
    accountLook: async () => { checks++; return { ...MIRA, ended: true } },
  })
  const first = account.look()
  const second = account.look()
  restore(MIRA)
  await Promise.all([first, second])
  assert.equal(checks, 1)
  assert.equal(account.snapshot().known?.ended, true)
})

test('an old approval cannot replace the next code', async () => {
  let answer!: (value: { state: 'in', known: AccountKnown }) => void
  const { account, rests } = made({ accountAsk: () => new Promise(resolve => { answer = resolve }) })
  const first = account.signIn()
  await settled()
  rests[0].go()
  await settled()
  account.stop()
  const next = account.signIn()
  await settled()
  answer({ state: 'in', known: MIRA })
  await first
  assert.equal(account.snapshot().known, null)
  assert.equal(account.snapshot().code, 'ABCD-2345')
  account.stop()
  rests[1].go()
  await next
})

test('an approval delivered after sign-out cannot put the account back', async () => {
  let answer!: (value: { state: 'in', known: AccountKnown }) => void
  const { account, rests } = made({ accountAsk: () => new Promise(resolve => { answer = resolve }) })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await settled()
  await account.leave()
  answer({ state: 'in', known: MIRA })
  await signing
  assert.deepEqual(account.snapshot(), { known: null, code: null, busy: false, problem: null })
})

test('signing in waits as long as it is told to between two questions, and ends once it was allowed', async () => {
  const answers = [{ state: 'waiting', wait: 10 }, { state: 'in', known: MIRA }] as const
  let asked = 0
  const { account, rests, done } = made({ accountAsk: async () => answers[asked++] })
  const signing = account.signIn()
  await settled()
  assert.deepEqual([account.snapshot().code, account.snapshot().busy, asked, rests[0].seconds], ['ABCD-2345', false, 0, 5])
  assert.deepEqual(done, ['begin', 'connect'])
  rests[0].go()
  await settled()
  assert.deepEqual([asked, rests[1].seconds, account.snapshot().known], [1, 10, null])
  assert.deepEqual(done, ['begin', 'connect'])
  rests[1].go()
  await signing
  assert.deepEqual(account.snapshot(), { known: MIRA, code: null, busy: false, problem: null })
})

test('one given up asks no more, and does not touch the one begun after it', async () => {
  const { account, done, rests } = made()
  const first = account.signIn()
  await settled()
  account.stop()
  const second = account.signIn()
  await settled()
  rests[0].go()
  await first
  assert.deepEqual([done, account.snapshot().code], [['begin', 'connect', 'stop', 'begin', 'connect'], 'ABCD-2345'])
  rests[1].go()
  await second
  assert.equal(account.snapshot().known, MIRA)
})

test('one given up before its code was there leaves none behind, and the next code is asked for after it', async () => {
  const given: (() => void)[] = []
  const done: string[] = []
  const { account, rests } = made({
    accountBegin: () => new Promise(resolve => { done.push('begin'); given.push(() => resolve({ code: `ABCD-000${given.length}`, wait: 5 })) }),
    accountStop: async () => { done.push('stop') },
  })
  const first = account.signIn()
  await settled()
  account.stop()
  assert.deepEqual([account.snapshot().busy, account.snapshot().code], [false, null])
  const second = account.signIn()
  await settled()
  assert.deepEqual([done, account.snapshot().busy], [['begin', 'stop'], true])
  given[0]()
  await first
  await settled()
  assert.deepEqual([done, account.snapshot().code], [['begin', 'stop', 'stop', 'begin'], null])
  given[1]()
  await settled()
  assert.equal(account.snapshot().code, 'ABCD-0002')
  rests[0].go()
  await second
  assert.equal(account.snapshot().known, MIRA)
})

test('a refusal ends the wait and is said', async () => {
  const { account, rests } = made({ accountAsk: async () => { throw new Error('account-denied') } })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await signing
  assert.deepEqual(account.snapshot(), { known: null, code: null, busy: false, problem: 'account-denied' })
})

test('late browser errors cannot replace a successful sign-in', async () => {
  let fail!: (why: Error) => void
  const { account, rests } = made({ accountPage: () => new Promise((_, reject) => { fail = reject }) })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await signing
  fail(new Error('account-page'))
  await settled()
  assert.equal(account.snapshot().known, MIRA)
  assert.equal(account.snapshot().problem, null)
})

test('the service is looked at only while someone is signed in, and a failure leaves what was known', async () => {
  const none = made()
  await settled()
  await none.account.look()
  assert.deepEqual(none.done, [])
  const ended = made({ account: async () => ({ ...MIRA, ended: true }) })
  await settled()
  await ended.account.look()
  assert.deepEqual(ended.done, [])
  const away = made({ account: async () => MIRA, accountLook: async () => { throw new Error('account-unreachable') } })
  await settled()
  await away.account.look()
  assert.deepEqual([away.account.snapshot().known, away.account.snapshot().problem], [MIRA, 'account-unreachable'])
})

test('a look that comes back after signing out does not sign in again', async () => {
  let answer = (_: AccountKnown) => {}
  const { account } = made({ account: async () => MIRA, accountLook: () => new Promise(resolve => { answer = resolve }), accountLeave: async () => false })
  await settled()
  const looking = account.look()
  await account.leave()
  answer(MIRA)
  await looking
  assert.deepEqual([account.snapshot().known, account.snapshot().problem], [null, 'account-untold'])
})

test('one that was signed in before it could be given up is shown as signed in', async () => {
  let answer = (_: { state: 'in', known: AccountKnown }) => {}
  const { account, rests } = made({ accountAsk: () => new Promise(resolve => { answer = resolve }) })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await settled()
  account.stop()
  assert.deepEqual([account.snapshot().known, account.snapshot().code], [null, null])
  answer({ state: 'in', known: MIRA })
  await signing
  assert.equal(account.snapshot().known, MIRA)
})

test('that the browser could not be opened is not said any more once it does not matter', async () => {
  let fails = true
  const { account, rests } = made({ accountPage: async () => { if (fails) throw new Error('account-page') } })
  const signing = account.signIn()
  await settled()
  assert.equal(account.snapshot().problem, 'account-page')
  fails = false
  await account.open('connect')
  assert.equal(account.snapshot().problem, null)
  fails = true
  await account.open('connect')
  rests[0].go()
  await signing
  assert.deepEqual([account.snapshot().known, account.snapshot().problem], [MIRA, null])
  await account.open('account')
  account.hush()
  assert.equal(account.snapshot().problem, null)
})

test('a name that could not be read on signing in is asked for once more, and why it cannot be is said', async () => {
  const nameless = { name: '', points: null, ended: false }
  const { account, rests } = made({ accountAsk: async () => ({ state: 'in', known: nameless }), accountLook: async () => { throw new Error('account-down') } })
  const signing = account.signIn()
  await settled()
  rests[0].go()
  await signing
  assert.deepEqual(account.snapshot(), { known: nameless, code: null, busy: false, problem: 'account-down' })
})
