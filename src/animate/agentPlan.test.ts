// A plan as an AI makes it: in the tools' own words, beside a user who goes on with the film meanwhile.

import type { StudioHost } from '../host.ts'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { addRemark, ofFilm } from '../remarks.ts'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'
import { partsNow, planned, takenIn, withPart } from './plan.ts'

// Told of a picture that cannot be drawn here.
console.error = () => {}
async function studio() {
  const films = new Map<string, { id: string }>()
  const host = { films: async () => [], readFilm: async (id: string) => structuredClone(films.get(id)), writeFilm: async (film: { id: string }) => { films.set(film.id, structuredClone(film)) }, figures: async () => [] } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const agent = new Agent(host, bench, () => ({ state: 'none' }), () => {})
  after(() => agent.dispose())
  const ask = (tool: string, args: Record<string, unknown> = {}) => agent.answer({ client: 'claude-code', from: 1, tool, args })
  const did = async (tool: string, args: Record<string, unknown> = {}) => { const answer = await ask(tool, args); assert.ok(answer.ok, JSON.stringify(answer)); return answer.data as Record<string, any> }
  const failed = async (tool: string, args: Record<string, unknown> = {}) => { const answer = await ask(tool, args); assert.ok(!answer.ok, JSON.stringify(answer)); return answer }
  await did('open_project', { new: 'song' })
  bench.perform([{ do: 'film', set: { seconds: 24 } }, { do: 'add', segment: { id: 'a', row: 'camera', kind: 'bust', start: 0, duration: 12 } }, { do: 'add', segment: { id: 'b', row: 'camera', kind: 'bust', start: 12, duration: 12 } }], 'film')
  const rev = async () => (await did('get_project')).rev as string
  return { bench, did, failed, rev, film: () => bench.film! }
}
const parts = [{ from: 0, to: 12, name: 'verse', picture: 'night', why: 'she waits' }, { from: 12, to: 24, picture: 'dawn', at: 20 }]

test('a plan is made, built and read, and the film stays as it was', async () => {
  const { did, failed, rev, film } = await studio()
  const was = film().segments
  assert.match((await failed('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'remove', id: 'a' }] })).how, /no plan/)
  assert.match((await failed('plan_film', { base_rev: await rev() })).how, /title and parts/)
  assert.match((await failed('plan_film', { base_rev: await rev(), title: 't', parts: [{ from: 0, to: 30, picture: 'x' }] })).how, /within the film/)
  const made = await did('plan_film', { base_rev: await rev(), title: 'night to dawn', idea: 'she waits for the light', parts })
  assert.deepEqual([made.moments, made.plan.parts.map(({ id }: { id: string }) => id)], [[6, 20], ['p1', 'p2']])
  assert.match(made.how, /build it/)
  const built = await did('edit_timeline', { base_rev: made.rev, label: 'closer', plan: true, steps: [{ do: 'change', id: 'b', set: { kind: 'close' } }, { do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 14, duration: 1 } }] })
  assert.deepEqual(built.changed.map(({ row }: { row: string }) => row), ['camera', 'her'])
  assert.equal(film().segments, was)
  const [plain, inIt] = [await did('get_project'), await did('get_project', { plan: true })]
  assert.deepEqual([plain.segments.length, inIt.segments.length, plain.these_are_of_the_plan], [2, 3, undefined])
  assert.deepEqual([inIt.these_are_of_the_plan.new.length, inIt.these_are_of_the_plan.changed, plain.plan.idea], [1, ['b'], 'she waits for the light'])
  assert.match((await did('plan_film', { base_rev: plain.rev })).how, /and stop/)
  // Of the film itself and of what is heard there is nothing in a plan, as is said when it is only tried, too.
  for (const [step, words] of [[{ do: 'film', set: { seconds: 9 } }, /segments and scenes only/], [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 1, duration: 0.2 } }, /as they are heard/]] as const) assert.match((await failed('edit_timeline', { base_rev: await rev(), label: 'x', dry_run: true, plan: true, steps: [step] })).how, words)
  assert.match((await failed('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'film', set: { seconds: 9 } }] })).how, /segments and scenes only/)
  assert.match((await failed('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 1, duration: 0.2 } }] })).how, /as they are heard/)
  // What the AI did in it, it takes back like all else.
  await did('undo')
  await did('undo')
  assert.equal(planned(film()).segments.length, 2)
})

test('what the user does meanwhile stays: a part left out, one they changed, the plan put away', async () => {
  const { bench, did, failed, rev, film } = await studio()
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  await did('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'change', id: 'a', set: { kind: 'waist' } }, { do: 'change', id: 'b', set: { kind: 'close' } }] })
  const before = await rev()
  bench.perform(withPart(film(), 'p1', false), 'plan')
  // That they left one out is no hindrance to the AI's next step, and stays.
  await did('edit_timeline', { base_rev: before, label: 'x', plan: true, steps: [{ do: 'change', id: 'b', set: { kind: 'whole' } }] })
  assert.deepEqual(partsNow(film()).map(({ on }) => on), [false, true])
  await did('plan_film', { base_rev: await rev(), parts: [{ id: 'p1', ...parts[0] }, { id: 'p2', ...parts[1], picture: 'morning' }] })
  assert.deepEqual((await did('get_project')).plan.parts.map(({ left_out: out, picture }: Record<string, string>) => [out, picture]), [['by the user', 'night'], [undefined, 'morning']])
  assert.match((await failed('plan_film', { base_rev: await rev(), parts: [{ id: 'p7', ...parts[0] }] })).how, /no part p7/)
  // The same shot changed by them since is not to be changed unread.
  const old = await rev()
  bench.perform([{ do: 'change', id: 'b', set: { kind: 'waist' } }], 'kind')
  assert.equal((await failed('edit_timeline', { base_rev: old, label: 'x', plan: true, steps: [{ do: 'change', id: 'b', set: { kind: 'close' } }] })).code, 'changed_meanwhile')
  assert.match((await did('get_project')).plan.parts[1].changed_since, /by you without plan: it stays as it is/)
  addRemark(ofFilm(film().id), { words: 'less dark', area: { x: 0, y: 0, w: 1, h: 1 }, at: 6, plan: 'p1' })
  assert.deepEqual((await did('get_project')).remarks.map(({ words, of_the_plan: of }: Record<string, string>) => [words, of]), [['less dark', 'p1']])
  // Put away, it does not come back by a call that knew nothing of that.
  const last = await rev()
  bench.perform([{ do: 'plan', plan: null }], 'plan')
  assert.equal((await did('get_project')).remarks, undefined)
  assert.equal((await failed('plan_film', { base_rev: last, title: 't', parts })).code, 'changed_meanwhile')
  assert.equal((await did('plan_film', { base_rev: await rev(), title: 't', parts })).plan.parts.length, 2)
  bench.perform(takenIn(film()), 'plan')
  assert.equal(film().plan, undefined)
})

test('the user looks at the plan as soon as it is there, and at the film again once they change that by hand', async () => {
  const { bench, did, rev, film } = await studio()
  assert.equal(bench.seen, film())
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  await did('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'remove', id: 'b' }] })
  assert.deepEqual([bench.state.plain, bench.seen!.segments.length, film().segments.length], [false, 1, 2])
  // What is only said of the plan leaves it in view, and so does what an AI does to the film.
  bench.perform(withPart(film(), 'p2', false), 'plan-part')
  await did('edit_timeline', { base_rev: await rev(), label: 'x', steps: [{ do: 'change', id: 'a', set: { kind: 'waist' } }] })
  assert.equal(bench.seen, planned(film()))
  bench.perform([{ do: 'change', id: 'a', set: { kind: 'close' } }], 'kind')
  assert.equal(bench.seen, film())
  // The next one is seen at once again.
  bench.perform([{ do: 'plan', plan: null }], 'plan-away')
  assert.equal(bench.state.plain, false)
  bench.state.store!.undo()
  assert.equal(bench.seen, planned(film()))
})

test('a scene of the film’s own stays as it is while the plan is looked at', async () => {
  const { bench, did, failed, rev } = await studio()
  bench.perform([{ do: 'scene', id: 'x1', scene: { name: 'n', code: 'export function draw() {}' } }, { do: 'add', segment: { row: 'backdrop', kind: 'code', scene: 'x1', start: 0, duration: 24 } }], 'scene')
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  assert.match((await failed('write_scene', { base_rev: await rev(), plan: true, scene: 'x1', edits: [{ old: '{}', new: '{ }' }] })).how, /the film’s own/)
})

test('two who work on it do not undo each other unread, and the user’s ticks are in nobody’s way', async () => {
  const { bench, did, failed, rev, film } = await studio()
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  const old = await rev()
  await did('edit_timeline', { base_rev: old, label: 'x', plan: true, steps: [{ do: 'change', id: 'a', set: { kind: 'close' } }] })
  bench.state.store!.undo()
  const back = await failed('edit_timeline', { base_rev: old, label: 'x', plan: true, steps: [{ do: 'change', id: 'a', set: { kind: 'waist' } }] })
  assert.equal(back.code, 'changed_meanwhile')
  await did('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'change', id: 'a', set: { kind: 'waist' } }] })
  bench.perform(withPart(film(), 'p2', false), 'plan-part')
  await did('undo')
  assert.deepEqual([planned(film()).segments[0].kind, partsNow(film()).map(({ on }) => on)], ['bust', [true, false]])
})

test('beside a plan the film is changed as ever, and what is put in is named otherwise', async () => {
  const { did, rev, film } = await studio()
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  await did('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 3, duration: 1 } }] })
  await did('edit_timeline', { base_rev: await rev(), label: 'x', steps: [{ do: 'add', make_room: true, segment: { row: 'camera', kind: 'close', start: 4, duration: 2 } }] })
  assert.equal(new Set([...film().segments, ...film().plan!.put].map(({ id }) => id)).size, film().segments.length + film().plan!.put.length)
})

test('begun anew it is still told what the user wanted otherwise, and which pieces a part has left behind', async () => {
  const { did, rev, film } = await studio()
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  const { changed: [{ id }] } = await did('edit_timeline', { base_rev: await rev(), label: 'x', plan: true, steps: [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 12, duration: 1 } }] })
  const moved = await did('plan_film', { base_rev: await rev(), parts: [{ id: 'p1', ...parts[0], to: 14 }, { id: 'p2', ...parts[1], from: 14 }] })
  assert.deepEqual(moved.still_where_they_were, [id])
  addRemark(ofFilm(film().id), { words: 'less dark', area: { x: 0, y: 0, w: 1, h: 1 }, at: 6, plan: 'p1' })
  const anew = await did('plan_film', { base_rev: await rev(), title: 'u', parts, anew: true })
  assert.equal(anew.still_where_they_were, undefined)
  assert.deepEqual((await did('get_project')).remarks.map(({ words, of_the_plan: of }: Record<string, unknown>) => [words, of]), [['less dark', 'all of it']])
})

test('a plan another made meanwhile is not written over unread', async () => {
  const { bench, did, failed, rev, film } = await studio()
  await did('plan_film', { base_rev: await rev(), title: 't', parts })
  const old = await rev()
  const other = new Agent({} as StudioHost, bench, () => ({ state: 'none' }), () => {})
  after(() => other.dispose())
  const as = (tool: string, args: Record<string, unknown>) => other.answer({ client: 'claude-code', from: 2, tool, args })
  assert.ok((await as('edit_timeline', { base_rev: old, label: 'x', plan: true, steps: [{ do: 'change', id: 'a', set: { kind: 'close' } }] })).ok)
  // What it changed itself is in nobody's way.
  assert.ok((await as('plan_film', { base_rev: old, title: 'u' })).ok)
  assert.equal((await failed('plan_film', { base_rev: old, title: 'v' })).code, 'changed_meanwhile')
  assert.equal((await failed('plan_film', { base_rev: old, title: 'v', parts, anew: true })).code, 'changed_meanwhile')
  bench.perform(withPart(film(), 'p1', false), 'plan-part')
  await did('plan_film', { base_rev: await rev(), title: 'v', parts, anew: true })
})
