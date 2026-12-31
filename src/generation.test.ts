import assert from 'node:assert/strict'
import test from 'node:test'
import { Generation, cancellable, problemOf, when, type Call } from './generation/generation.ts'

const file = () => new File([new Uint8Array(53280)], 'ref.png', { type: 'image/png' })
const job = {
  id: 'a'.repeat(32),
  source: 'app',
  status: 'running',
  created_at: '2026-12-30T15:00:00Z',
  model: '1.0',
  cancel_requested: false,
  package_available: false,
  refunded: false,
  refunded_half: false,
}
const models = {
  kind: 'models' as const,
  default: '1.0',
  models: [
    { version: '2.0', available: false, makes: ['figure'] },
    { version: '1.0', available: true, makes: ['bust', 'pieces'] },
  ],
}
const tick = () => new Promise<void>(done => setTimeout(done, 0))

test('Only explicitly confirmed images and available models can create jobs. Retrying the same operation keeps its key.', async () => {
  const keys: string[] = []
  const offsets: number[] = []
  const call: Call = async request => {
    switch (request.action) {
      case 'models': return models
      case 'upload':
        offsets.push(request.offset)
        return request.last ? { kind: 'picture', picture: 'b'.repeat(64) } : { kind: 'received' }
      case 'check': return { kind: 'check', checked: true, suitable: true, problems: [] }
      case 'create':
        keys.push(request.key)
        assert.equal(request.max_points, 0)
        assert.equal(request.rights_statement, '2026-12-28')
        assert.equal(request.make, 'bust')
        return keys.length === 1 ? { kind: 'problem', code: 'offline' } : { kind: 'job', job }
      case 'list': return { kind: 'list', jobs: [], next: null }
      default: throw Error('unexpected operation')
    }
  }
  const gen = new Generation('generate', call)
  gen.start()
  await tick()
  assert.deepEqual(gen.snapshot().choices, [{ version: '1.0', make: 'bust' }])
  gen.choose(file())
  await gen.submit(0, 0)
  assert.equal(offsets.length, 0)
  gen.confirm(true)
  await gen.submit(0, -1)
  assert.equal(offsets.length, 0)
  await Promise.all([gen.submit(0, 0), gen.submit(0, 0)])
  assert.equal(gen.snapshot().problem, 'uncertain')
  await gen.submit(0, 0)
  gen.stop()
  assert.deepEqual(offsets, [0, 36864, 0, 36864])
  assert.equal(keys.length, 2)
  assert.equal(keys[0], keys[1])
  assert.equal(gen.snapshot().jobs[0].id, job.id)
  assert.equal(gen.snapshot().confirmed, false)
})

test('Invalid files and failed checks never create a job. Replacing a file resets consent.', async () => {
  const actions: string[] = []
  const gen = new Generation('both', async req => {
    actions.push(req.action)
    if (req.action === 'models') return models
    if (req.action === 'upload') return req.last ? { kind: 'picture', picture: 'b'.repeat(64) } : { kind: 'received' }
    return { kind: 'check', checked: true, suitable: false, problems: ['unsuitable'] }
  })
  gen.start()
  await tick()
  gen.choose(new File(['x'], 'ref.svg', { type: 'image/svg+xml' }))
  assert.equal(gen.snapshot().problem, 'image')
  gen.choose(file())
  gen.confirm(true)
  gen.choose(file())
  assert.equal(gen.snapshot().confirmed, false)
  gen.confirm(true)
  await gen.submit(0, 100)
  gen.stop()
  assert.equal(gen.snapshot().problem, 'unsuitable')
  assert.deepEqual(actions, ['models', 'upload', 'upload', 'check'])
})

test('History only skips empty pages and permits downloading without writing to a web job', async () => {
  const web = { ...job, source: 'web', status: 'succeeded', package_available: true }
  const actions: string[] = []
  const gen = new Generation('history', async req => {
    actions.push(req.action)
    if (req.action === 'list') return req.after ? { kind: 'list', next: null, jobs: [web] } : { kind: 'list', next: 'a', jobs: [] }
    return { kind: 'imported' }
  })
  gen.start('tasks')
  await tick()
  assert.equal(cancellable({ ...job, source: 'web' }), false)
  gen.prompt(web.id)
  await gen.cancel(web.id)
  await gen.receive(web.id)
  gen.stop()
  assert.deepEqual(actions, ['list', 'list', 'import'])
})

test('Closing a draft while the upload is in flight cannot submit against another account', async () => {
  const actions: string[] = []
  let release!: () => void
  const wait = new Promise<void>(done => { release = done })
  const gen = new Generation('generate', async req => {
    actions.push(req.action)
    if (req.action === 'models') return models
    await wait
    return { kind: 'received' }
  })
  gen.start()
  await tick()
  gen.choose(file())
  gen.confirm(true)
  const submitted = gen.submit(0, 100)
  await tick()
  gen.stop()
  release()
  await submitted
  assert.deepEqual(actions, ['models', 'upload', 'discard'])
})

test('automatic library is scoped, on-demand, and drops prepared work when switching', async () => {
  const calls: string[] = []
  const g = new Generation('sync', async (request, space) => {
    calls.push(`${request.action}/${space ?? ''}`)
    if (request.action === 'workspaces') {
      return {
        kind: 'workspaces',
        workspaces: [
          { id: 'org_t', name: 'Team', personal: false },
          { id: 'org_p', name: 'Home', personal: true },
        ],
      }
    }
    if (request.action === 'library') {
      return {
        kind: 'library',
        next: null,
        characters: [{ id: (space === 'org_t' ? 'a' : 'b').repeat(32), make: 'bust', model: '1', created_at: '2026-12-30T15:00:00Z' }],
      }
    }
    if (request.action === 'models') return models
    if (request.action === 'import') return { kind: 'imported' }
    throw new Error('unexpected')
  })
  g.start()
  await tick()
  assert.deepEqual(calls, ['workspaces/', 'library/org_p'])
  const personal = 'b'.repeat(32)
  await g.receive(personal)
  assert.equal(calls.at(-1), 'import/org_p')
  g.open('create')
  await tick()
  g.choose(file())
  g.confirm(true)
  g.select('org_t')
  await tick()
  assert.equal(g.snapshot().confirmed, false)
  assert.equal(g.snapshot().preview, undefined)
  assert.equal(g.snapshot().imported, undefined)
  assert.equal(g.snapshot().jobs.length, 0)
  assert.equal(calls.at(-1), 'models/org_t')
  g.open('library')
  await tick()
  assert.equal(g.snapshot().library.length, 1)
  assert.equal(g.snapshot().library[0]?.id, 'a'.repeat(32))
  await g.receive(personal)
  assert.equal(calls.at(-1), 'library/org_t')
  await g.receive('a'.repeat(32))
  assert.equal(calls.at(-1), 'import/org_t')
  g.stop()
})

test('empty workspace grant never falls back to another payer', async () => {
  const calls: string[] = []
  const g = new Generation('sync', async request => {
    calls.push(request.action)
    return { kind: 'workspaces', workspaces: [] }
  })
  g.start()
  await tick()
  assert.equal(g.snapshot().problem, 'forbidden')
  assert.deepEqual(calls, ['workspaces'])
  g.stop()
})

test('problemOf maps host errors accurately', () => {
  assert.equal(problemOf('import', 'account-ended'), 'expired')
  assert.equal(problemOf('list', new Error('account-ended')), 'expired')
  assert.equal(problemOf('import', 'account-refused 403'), 'forbidden')
  assert.equal(problemOf('import', 'account-transfer-gone'), 'not_found')
  assert.equal(problemOf('import', 'account-busy'), 'busy')
  assert.equal(problemOf('import', 'account-transfer-large'), 'limit')
  assert.equal(problemOf('import', 'account-transfer-interrupted'), 'offline')
  assert.equal(problemOf('import', 'account-unreachable'), 'offline')
  assert.equal(problemOf('import', 'package-newer'), 'package')
  assert.equal(problemOf('import', 'chara-broken'), 'package')
  assert.equal(problemOf('list', 'something-else'), 'offline')
})

test('expired or forbidden sync errors clear selected workspace state', async () => {
  for (const code of ['expired', 'forbidden'] as const) {
    let failNext = false
    const g = new Generation('sync', async request => {
      if (request.action === 'workspaces') return { kind: 'workspaces', workspaces: [{ id: 'org_p', name: 'Home', personal: true }] }
      if (request.action === 'library') {
        if (failNext) return { kind: 'problem', code }
        return { kind: 'library', next: null, characters: [{ id: 'a'.repeat(32), make: 'bust', model: '1.0', created_at: '2026-12-30T15:00:00Z' }] }
      }
      if (request.action === 'models') return models
      throw new Error('unexpected')
    })
    g.start()
    await tick()
    assert.equal(g.snapshot().space?.id, 'org_p')
    assert.equal(g.snapshot().library.length, 1)
    failNext = true
    await g.sync()
    assert.equal(g.snapshot().problem, code)
    assert.equal(g.snapshot().space, undefined)
    assert.deepEqual(g.snapshot().spaces, [])
    assert.deepEqual(g.snapshot().library, [])
    assert.deepEqual(g.snapshot().jobs, [])
    assert.deepEqual(g.snapshot().choices, [])
    assert.equal(g.snapshot().preview, undefined)
    assert.equal(g.snapshot().confirmed, false)
    g.stop()
  }
})

test('busyId tracks the active item during receive and cancel, and when accepts a locale', async () => {
  let release!: () => void
  const gate = () => new Promise<void>(resolve => { release = resolve })
  const ready = { ...job, id: 'b'.repeat(32), status: 'succeeded', package_available: true }
  const g = new Generation('both', async req => {
    if (req.action === 'list') return { kind: 'list', jobs: [job, ready], next: null }
    await gate()
    if (req.action === 'import') return { kind: 'imported' }
    if (req.action === 'cancel') return { kind: 'job', job: { ...job, cancel_requested: true } }
    throw new Error('unexpected')
  })
  g.start('tasks')
  await tick()
  const importing = g.receive(ready.id)
  assert.equal(g.snapshot().busy, 'importing')
  assert.equal(g.snapshot().busyId, ready.id)
  release()
  await importing
  assert.equal(g.snapshot().busy, undefined)
  assert.equal(g.snapshot().busyId, undefined)
  assert.equal(g.snapshot().imported, ready.id)

  g.prompt(job.id)
  const cancelling = g.cancel(job.id)
  assert.equal(g.snapshot().busy, 'cancelling')
  assert.equal(g.snapshot().busyId, job.id)
  release()
  await cancelling
  assert.equal(g.snapshot().busy, undefined)
  assert.equal(g.snapshot().busyId, undefined)
  assert.equal(g.snapshot().jobs[0].cancel_requested, true)
  g.stop()

  assert.match(when(job, 'en'), /Dec/)
})
