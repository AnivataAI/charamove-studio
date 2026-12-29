import type { AccountHost } from './account.ts'
import type { AccountKnown } from './host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account } from './account.ts'

const MIRA: AccountKnown = { name: 'Mira', points: 12, ended: false }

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
    ...over,
  }
  const account = new Account(host, seconds => new Promise(go => rests.push({ seconds, go })))
  return { account, done, rests }
}
const settled = () => new Promise(resolve => setTimeout(resolve, 0))

test('signing in waits as long as it is told to between two questions, and ends once it was allowed', async () => {
  const answers = [{ state: 'waiting', wait: 10 }, { state: 'in', known: MIRA }] as const
  let asked = 0
  const { account, rests } = made({ accountAsk: async () => answers[asked++] })
  const signing = account.signIn()
  await settled()
  assert.deepEqual([account.snapshot().code, account.snapshot().busy, asked, rests[0].seconds], ['ABCD-2345', false, 0, 5])
  rests[0].go()
  await settled()
  assert.deepEqual([asked, rests[1].seconds, account.snapshot().known], [1, 10, null])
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
  assert.deepEqual([done, account.snapshot().code], [['begin', 'stop', 'begin'], 'ABCD-2345'])
  rests[1].go()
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
