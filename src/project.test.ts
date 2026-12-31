import type { Figure, ProjectOpened, StudioHost } from './host.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { GENERATION, kindOf } from './generation.ts'
import { figuresOf, isProject, newerBy, takeProject, withElsewhere, withFigures } from './project.ts'

const mira: Figure = { key: 'm1', name: 'Mira', versions: ['m1', 'm2', 'm3', 'm4'], shown: 2 }
const film = {
  figure: { key: 'm1', package: 'm2', name: 'Mira' },
  others: [
    { figure: { key: 'm1', package: 'm1', name: 'Mira then' } },
    { figure: { key: 'gone', package: 's7', name: 'Removed' } },
    { figure: { key: 'livliv:l1', package: 'l1', name: 'Liv', kind: 'livliv' } },
  ],
  plan: { film: { figure: { key: 'm1', package: 'm4', name: 'Mira' } } },
}

test('a film has with it the versions it names of each figure, and the one shown', () => {
  assert.deepEqual(figuresOf(film, [{ key: 'o1', name: 'Other', versions: ['o1'] }, mira]), [
    { key: 'm1', name: 'Mira', versions: ['m1', 'm2', 'm3', 'm4'], shown: 'm3' },
    { key: 's7', name: 'Removed', versions: ['s7'] },
  ])
  assert.deepEqual(figuresOf({ figure: film.figure }, [mira])[0].versions, ['m2', 'm3'])
  // She was removed since: what the film keeps of her goes with it.
  assert.deepEqual(figuresOf({ figure: film.figure }, []), [{ key: 'm2', name: 'Mira', versions: ['m2'] }])
})

test('its figures are named as they are here', () => {
  const came = [{ key: 'm1', figure: { ...mira, key: 'm3' }, unsaved: null }, { key: 's7', figure: { key: 's7', name: '', versions: ['s7'] }, unsaved: null }]
  const here = withFigures(film, came)
  assert.deepEqual([here.figure.key, ...here.others.map(({ figure }) => figure.key), here.plan.film.figure.key], ['m3', 'm3', 's7', 'livliv:l1', 'm3'])
  assert.equal(film.figure.key, 'm1')
})

test('what is unsaved comes along, but not over what is unsaved here', async () => {
  const kept: Record<string, string> = { 'studio-draft:b:b1': '{"changes":{"x":1}}' }
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { kept[key] = value }, removeItem: (key: string) => { delete kept[key] } } })
  const draft = { changes: { y: 2 } }
  const figures: ProjectOpened['figures'] = ['a', 'b', 'c'].map(key => ({ key, figure: { key, name: key, versions: [`${key}1`] }, unsaved: key === 'c' ? null : { base: `${key}1`, draft } }))
  const host = { openProject: async () => ({ figures, film: null, characters: [] }) } as unknown as StudioHost
  const taken = await takeProject(host, '/x.charaproj', { onShare: () => {}, signal: new AbortController().signal })
  assert.deepEqual(taken.draftsLeft.map(({ figure, why }) => [figure.key, why]), [['b', 'mine']])
  assert.deepEqual(kept, { 'studio-draft:b:b1': '{"changes":{"x":1}}', 'studio-draft:a:a1': JSON.stringify(draft) })
  // The same once more is no other.
  assert.deepEqual((await takeProject(host, '/x.charaproj', { onShare: () => {}, signal: new AbortController().signal })).draftsLeft.map(({ figure, why }) => [figure.key, why]), [['b', 'mine']])
})

test('a project by its ending, and one of a newer studio by what is said of it', () => {
  assert.deepEqual(['/a/B.CHARAPROJ', '/a.charaproj/b', '/a.chara'].map(isProject), [true, false, false])
  assert.deepEqual(['project-newer:0.3.0', 'project-newer', 'package-newer', 'project-newer:<b>', 'project-broken'].map(newerBy), ['0.3.0', '', '', null, null])
})

test('the shell opens the figures this studio makes', () => {
  assert.equal(/^const GENERATION: &str = "(\w+)";$/m.exec(readFileSync(new URL('../src-tauri/src/library.rs', import.meta.url), 'utf8'))?.[1], GENERATION)
  assert.deepEqual(kindOf({ anime25dPlayback: { version: 9 } }), { generation: GENERATION, format: 9 })
  assert.deepEqual(kindOf({ figureGeneration: 'b2' }), { generation: 'b2', format: null })
})

test('elsewhere provenance from a project is stamped onto figure, others, and plan before persisting', () => {
  const hash = 'e'.repeat(64)
  const raw = {
    figure: { key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv' },
    others: [{ id: 'c2', figure: { key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv' } }],
    plan: { put: [], gone: [], parts: [], extra: { figure: { key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv' } } },
  }
  const stamped = withElsewhere(raw, [{ hash, name: 'Maple', from: { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' } }])
  assert.deepEqual((stamped.figure as { from?: unknown }).from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })
  assert.deepEqual((stamped.others[0].figure as { from?: unknown }).from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })
  assert.deepEqual((stamped.plan.extra.figure as { from?: unknown }).from, { shelf: 'market', id: 'maple-2d', rev: 'rel_v1' })
})
