import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OnStage } from './onStage.ts'

const pack = (name: string) => ({ manifest: { name }, atlasUrl: `blob:${name}` })
const [base, trial] = [pack('base'), pack('trial')]

test('while the next package is made ready, the one drawn keeps its own preview', () => {
  const stage = new OnStage<string | null, number>()
  assert.equal(stage.change(base.manifest, { preview: 'draft' }), false, 'nothing drawn yet')
  const first = stage.ask({ ...base, preview: 'draft', reaching: 0 })
  assert.equal(stage.on, null)
  stage.took(first)
  assert.equal(stage.change(base.manifest, { preview: 'draft 2', reaching: 1 }), true)
  const next = stage.ask({ ...trial, preview: null, reaching: 0 })
  assert.equal(stage.change(trial.manifest, { preview: null }), false, 'not drawn: the stage is left as it is')
  assert.deepEqual([stage.on!.manifest, stage.on!.preview, stage.on!.reaching], [base.manifest, 'draft 2', 1])
  stage.took(next)
  assert.equal(stage.on!.preview, null)
})

test('a preview changed while its package is made ready is the one it is drawn with', () => {
  const stage = new OnStage<string | null, number>()
  stage.took(stage.ask({ ...trial, preview: null, reaching: 0 }))
  const next = stage.ask({ ...base, preview: 'draft', reaching: 0 })
  assert.equal(stage.change(base.manifest, { preview: 'draft, a slider dragged on' }), false)
  stage.took(next)
  assert.equal(stage.on!.preview, 'draft, a slider dragged on')
})

test('a package taken though another was asked for since is drawn with its own preview', () => {
  const stage = new OnStage<string | null, number>()
  stage.took(stage.ask({ ...base, preview: 'draft', reaching: 0 }))
  const late = stage.ask({ ...trial, preview: null, reaching: 0 })
  const back = stage.ask({ ...base, preview: 'draft', reaching: 0 })
  assert.equal(stage.change(base.manifest, { preview: 'draft 2' }), true, 'still drawn, so it changes at once')
  assert.equal(stage.on!.preview, 'draft 2')
  stage.took(late)
  assert.equal(stage.on!.preview, null)
  assert.equal(stage.change(base.manifest, { preview: 'draft 3' }), false)
  stage.took(back)
  assert.equal(stage.on!.preview, 'draft 3')
})

test('a package asked for twice is drawn as it was asked for last, whichever is ready first', () => {
  const stage = new OnStage<string | null, number>()
  stage.took(stage.ask({ ...trial, preview: null, reaching: 0 }))
  const first = stage.ask({ ...base, preview: 'draft', reaching: 0 })
  stage.ask({ ...trial, preview: null, reaching: 0 })
  stage.ask({ ...base, preview: 'draft', reaching: 0 })
  stage.change(base.manifest, { preview: 'draft 2', reaching: 1 })
  stage.took(first)
  assert.deepEqual([stage.on!.preview, stage.on!.reaching], ['draft 2', 1])
})
