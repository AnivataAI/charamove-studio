import type { Puppet as Drawn } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Puppet } from '@livliv-dev/player/runtime'
import { chancesFrom, NEEDED, putBack, seeded, taken } from './state.ts'

/** Graphics that draw nothing. */
const gl = new Proxy({}, { get: (_, name: string) => (name === 'getExtension' ? () => null : name === 'getParameter' ? () => 4096 : /^[A-Z_0-9]+$/.test(name) ? 1 : () => (/Parameter|Status/.test(name) ? true : {})) })
const canvas = { getContext: () => gl, addEventListener() {}, width: 1, height: 1 } as unknown as HTMLCanvasElement

/** All that a puppet of 0.7.4 has. Each was looked at: what changes from one step to the next is in state.ts, the rest is set once or worked out anew. */
const KNOWN = 'gl canvas model anchorModel layers byId bangs params prog uView uAlpha uTex uCut uMode uMaskOff uMaskSel uSoft uLight uEyes uZone maskFb maskTex maskSize chains hairField jelly hairBuf shadowVerts lastHead drive sway swayBottom bodyCover hairHang body bust time background zoom panY view move actS cutBottom fit crouch dip fbIdle fb fbm fbParts fbHemMode fbSkirtTop hasSplitSkirt pv maxDpr size physicsScale fx hidden tuning bangsDepth rig expr smileShown smileEyes smileEyesOn smileEyesDrawn smileEyesW reactSmile toggleStore _browStyle lashSpring lidCurveActive mouthFrame mouthW mouthHeld mouthAmp mouthShape vis frameKind frameJaw procJaw chinFollow chinNeck chinNeckX neckFollow neckFollowY neckFollowX talkLeft focusHead keys kfPair kfOff soft partsSeed touchReaction reactFaces pressN runFace ownFace reactRandom reactIds smileChosen away softRoll kfFile kfBytes keyWeights only masks lidCurve irisLid irisDrop softIris prewarm cold irisNasal irisNasalNarrow blinkHandover openShut nasal chainRuns bodyHidden headHidden lastView hxC pickFb'

test('the player has in it what is taken and put back, and nothing more than was looked at', () => {
  const puppet = new Puppet(canvas)
  assert.deepEqual(Object.keys(puppet).sort(), KNOWN.split(' ').sort(), 'another version: see what of it changes as it moves, and draw the same film twice, once by jumps')
  for (const name of NEEDED.puppet) assert.ok(name in puppet, name)
})

test('what is taken is as it was once it is put back, arrays that others hold too', () => {
  const [p, turn] = [new Float32Array([1, 2]), { of: 'ear' }]
  const run = { p, started: true, other: 1 }
  const soft = { runs: [{ theta: 0.5, more: 1 }], turns: [{}, turn], twitches: { next: 3, random: Math.random, pending: [{ t: 1, deg: 2, R: turn }] } }
  const puppet = { time: 1, chains: { a: [1] }, lashSpring: { v: 1 }, chainRuns: [run], soft, pv: { roll: 0.2 } } as Record<string, any>
  const drawn = puppet as unknown as Drawn
  seeded(drawn, 7)
  soft.twitches.random()
  const stood = taken(drawn)
  const next = soft.twitches.random()
  p.set([5, 6])
  Object.assign(run, { started: false, other: 2 })
  Object.assign(puppet, { time: 9 })
  puppet.chains.a.push(2)
  puppet.lashSpring.v = 4
  soft.runs[0].theta = 0
  Object.assign(soft.twitches, { next: 8, pending: [] })
  for (let twice = 0; twice < 2; twice += 1) {
    putBack(drawn, stood)
    assert.deepEqual([puppet.time, puppet.chains, puppet.lashSpring, [...p], run.started, run.other, soft.runs[0].theta, soft.twitches.next], [1, { a: [1] }, { v: 1 }, [1, 2], true, 2, 0.5, 3])
    assert.equal(run.p, p)
    assert.equal(soft.twitches.pending[0].R, turn)
    assert.equal(soft.twitches.random(), next)
    puppet.chains.a.push(3)
  }
})

test('chances are even, and go on from where they are put', () => {
  const [a, b] = [chancesFrom(1), chancesFrom(1)]
  const many = Array.from({ length: 2000 }, a)
  assert.ok(many.every(each => each >= 0 && each < 1) && Math.abs(many.reduce((sum, each) => sum + each, 0) / 2000 - 0.5) < 0.03)
  assert.equal(b(), many[0])
  b.state = a.state
  assert.equal(b(), a())
})
