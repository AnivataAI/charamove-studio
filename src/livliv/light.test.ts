import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveFigureLight } from '@charamove/player'
import { easeFigureLight, figureLightIsOff } from '@charamove/player/internals'
import { done, Refused } from '../animate/commands.ts'
import { seenStep, stepOf } from '../animate/cuts.ts'
import { fallsWith, isUnlit, lightsLivLiv, newFilm, readFilm } from '../animate/document.ts'
import { FigureRun } from '../animate/figureRun.ts'
import { lights, litOf } from '../scenes/lights.ts'
import { outlineLight, shineAt } from './light.ts'

// Fake FigurePlayer matching figureRun's lighting clock so we can verify shineAt directly against FigureRun across random films.
class LightPlayer {
  asked = resolveFigureLight(null)
  now = resolveFigureLight(null)
  setLight(light: Parameters<typeof resolveFigureLight>[0], { immediate = false } = {}) {
    this.asked = resolveFigureLight(light)
    if (immediate) this.now = structuredClone(this.asked)
  }
  light() { return this.now }
  tick(seconds: number) {
    for (let left = seconds; left > 1e-9; left -= 0.1) easeFigureLight(this.now, this.asked, Math.min(0.1, left))
  }
  getPose() { return { driver: {} } }
  renderPose() { return true }
  set() {}
  blinkNow() {}
}

const makeFigureRun = () => {
  const prevDoc = (globalThis as { document?: unknown }).document
  if (!prevDoc) Object.assign(globalThis, { document: { createElement: () => ({}) } })
  const player = new LightPlayer()
  const run = Reflect.construct(FigureRun, [{ anime25dPlayback: { pixelCanvas: { width: 100, height: 100 } } }, '', player]) as FigureRun
  return { player, run }
}

const NUM_KEYS = ['keyStrength', 'keyShadow', 'rimStrength', 'glowStrength', 'gradeAmount', 'bokeh', 'dust', 'castHair', 'castStrength'] as const
const COLOR_PAIRS = [['keyColor', 'keyStrength'], ['keyShadowColor', 'keyShadow'], ['rimColor', 'rimStrength'], ['glowColor', 'glowStrength'], ['gradeColor', 'gradeAmount'], ['atmosphereColor', 'bokeh']] as const

function maxLightDiff(a: ReturnType<typeof resolveFigureLight>, b: ReturnType<typeof resolveFigureLight>): number {
  let diff = 0
  for (const key of NUM_KEYS) diff = Math.max(diff, Math.abs(a[key] - b[key]))
  for (const [color, strength] of COLOR_PAIRS) {
    const w = Math.min(a[strength], b[strength])
    for (let i = 0; i < 3; i += 1) diff = Math.max(diff, Math.abs(a[color][i] - b[color][i]) * w)
  }
  const strong = Math.min(Math.max(a.keyStrength, a.rimStrength), Math.max(b.keyStrength, b.rimStrength))
  diff = Math.max(diff, Math.hypot(a.towardX - b.towardX, a.towardY - b.towardY) * 0.5 * strong)
  if (Math.min(a.bokeh, b.bokeh) > 0.05 && a.seed !== b.seed) diff = Math.max(diff, 1)
  return diff
}

test('shineAt matches FigureRun played frame by frame across 40 randomized films at 24/25/30/60 fps', () => {
  let seed = 42
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]
  const round = (x: number) => Math.round(x * 100) / 100
  const sceneLight = () => {
    const c = [rand(), rand(), rand(), rand(), rand()]
    const x = pick([1, -1, 0.6])
    return litOf(new Float32Array(Array.from({ length: 16 * 60 + 1 }, () => [c[0], c[1] * 0.6, c[2] * 0.6, 0.2, 0.2, x, 0, c[3], c[4], 0, 0, 0, 0]).flat()))
  }

  let checked = 0
  let over = 0
  let worst = 0
  for (let index = 0; index < 40; index += 1) {
    const fps = pick([24, 25, 30, 60] as const)
    const segments: Record<string, unknown>[] = []
    let t = 0
    if (rand() < 0.7) {
      while (t < 16) {
        const d = round(1 + rand() * 6)
        segments.push({ id: `s${segments.length}`, row: 'backdrop', kind: 'code', scene: 'a', start: round(t), duration: Math.min(d, round(16 - t)) || 0.1, amount: 1, source: 'hand' })
        t += d
      }
    }
    const count = Math.floor(rand() * 5)
    for (let i = 0; i < count; i += 1) {
      segments.push({ id: `l${i}`, row: 'her', part: 'light', kind: pick(['sunset', 'stage', 'lit', 'warm', 'dramatic', 'backlight']), start: round(rand() * 12), duration: round(0.2 + rand() * 5), amount: 1, source: 'hand', ...(rand() < 0.2 ? { then: 'hold' } : {}) })
    }
    const cuts = Math.floor(rand() * 3)
    for (let i = 0; i < cuts; i += 1) {
      segments.push({ id: `c${i}`, row: 'her', part: 'head', kind: 'turn-left', start: round(rand() * 12), duration: round(0.5 + rand() * 3), amount: 1, cut: pick(['in', 'out', 'both']), source: 'hand' })
    }
    const stand = { x: 0.5, y: 1, size: 1, ...(rand() < 0.2 ? { flip: true } : {}), ...(rand() < 0.2 ? { angle: 30 } : {}) }
    if (rand() < 0.4) {
      let at = 0
      let i = 0
      while (at < 15) {
        const d = round(1 + rand() * 6)
        const gap = rand() < 0.4 ? round(rand() * 1.5) : 0
        segments.push({ id: `v${i++}`, row: 'show', kind: 'on', start: round(at), duration: Math.min(d, round(16 - at)), amount: 1, source: 'hand', ...(rand() < 0.5 ? { stand: { x: 0.5, y: 1, size: 1, ...(rand() < 0.6 ? { flip: true } : {}) } } : {}) })
        at += d + gap
      }
    }
    const film = { ...newFilm('f', 'f'), seconds: 16, stand, frame: { width: 1920, height: 1080, fps, background: '#26272b' }, scenes: { a: { name: 'a', code: 'light' } }, segments } as never
    for (const seg of segments) if (seg.kind === 'code') lights.put(seg as never, (film as { scenes: { a: never } }).scenes.a, sceneLight())

    const { player, run } = makeFigureRun()
    run.setFilm(film)
    for (let frame = 0; frame < 15 * fps; frame += 1) {
      const time = frame / fps
      run.go(time, Infinity)
      const a = player.light()
      const b = shineAt(film, seenStep(film, time), time)
      const diff = maxLightDiff(a, b)
      checked += 1
      worst = Math.max(worst, diff)
      if (diff > 0.02) over += 1
    }
  }
  assert.ok(checked > 15000)
  assert.equal(over, 0, `expected 0 diffs > 0.02 against frame-by-frame playback, got ${over} (worst=${worst.toFixed(4)})`)
})

test('shineAt honors last-started precedence, cuts, instant flip turn, 14s floor bound, and falls gating', () => {
  const light = (kind: string, start: number, duration: number, more = {}) => ({ do: 'add' as const, segment: { row: 'her' as const, part: 'light' as const, kind, start, duration, ...more } })
  // Last-started shorter light overrides longer underlying light.
  const overlap = done({ ...newFilm('o', 'o'), seconds: 10 }, [light('warm', 0, 8), light('stage', 2, 2)], 'hand')
  const warmAt5 = shineAt(overlap, stepOf(1.5))
  const stageAt3 = shineAt(overlap, stepOf(3.8))
  assert.ok(!figureLightIsOff(warmAt5) && !figureLightIsOff(stageAt3))
  assert.ok(maxLightDiff(warmAt5, stageAt3) > 0.1)

  // Cut prevents residual fade-out bleed across the cut boundary.
  const withCut = done({ ...newFilm('c', 'c'), seconds: 10 }, [
    light('sunset', 0, 2),
    { do: 'add', segment: { row: 'her', part: 'head', kind: 'turn-left', start: 2.5, duration: 2, cut: 'in' } },
  ], 'hand')
  assert.ok(!figureLightIsOff(shineAt(withCut, stepOf(2.2))), 'still fading before cut')
  assert.ok(figureLightIsOff(shineAt(withCut, stepOf(2.6))), 'cut clears lingering light immediately')

  // Mirror flip turns the light direction immediately rather than sweeping across.
  const flipped = done({ ...newFilm('m', 'm'), seconds: 10 }, [
    light('dramatic', 0, 8),
    { do: 'add', segment: { row: 'show', kind: 'on', start: 0, duration: 3 } },
    { do: 'add', segment: { row: 'show', kind: 'on', start: 3, duration: 7, stand: { x: 0.5, y: 1, size: 1, flip: true } } },
  ], 'hand')
  const beforeFlip = shineAt(flipped, stepOf(2.9))
  const afterFlip = shineAt(flipped, stepOf(3.05))
  assert.ok(beforeFlip.towardX * afterFlip.towardX < 0, 'horizontal light direction reverses immediately on flip')

  // Hundreds of chained lights still compute quickly thanks to the 14s floor.
  const many = done({ ...newFilm('p', 'p'), seconds: 300 }, Array.from({ length: 250 }, (_, i) => light(i % 2 ? 'warm' : 'cool', i, 1)), 'hand')
  const t0 = performance.now()
  for (let i = 0; i < 20; i += 1) shineAt(many, stepOf(200 + i * 0.5))
  assert.ok(performance.now() - t0 < 500, 'bounded recursion stays fast over 250 chained lights')

  // falls: newFilm enables ['light'] without bumping version; old films without falls stay off; commands validate falls.
  const fresh = newFilm('n', 'n')
  assert.deepEqual(fresh.falls, ['light'])
  assert.equal(fresh.version, 1)
  assert.equal(lightsLivLiv(fresh), true)
  const legacyRaw = JSON.parse(JSON.stringify(fresh))
  delete legacyRaw.falls
  const legacy = readFilm(legacyRaw)!.film
  assert.equal(legacy.falls, undefined)
  assert.equal(lightsLivLiv(legacy), false)
  const enabled = done(legacy, [{ do: 'film', set: { falls: ['light'] } }], 'hand')
  assert.deepEqual(enabled.falls, ['light'])
  assert.equal(enabled.version, legacy.version)
  assert.throws(() => done(legacy, [{ do: 'film', set: { falls: ['bogus' as never] } }], 'hand'), Refused)
  assert.throws(() => done(legacy, [{ do: 'film', set: { falls: ['light', 'light'] } }], 'hand'), Refused)
})

test('outlineLight clears key.round and key.cel and attenuates contour rim/glow while keeping key, grade, and atmosphere intact', () => {
  const film = done({ ...newFilm('ol', 'ol'), seconds: 10 }, [
    { do: 'add', segment: { row: 'her', part: 'light', kind: 'sunset', start: 0, duration: 8 } },
  ], 'hand')
  const raw = shineAt(film, stepOf(4))
  assert.ok(raw.keyRound > 0.5, 'shineAt preserves preset keyRound for FigureRun parity')
  const adapted = outlineLight(raw)
  assert.equal(adapted.key?.round, 0)
  assert.equal(adapted.key?.cel, 0)
  assert.equal(adapted.key?.strength, raw.keyStrength)
  assert.equal(adapted.key?.shadow, raw.keyShadow)
  assert.equal(adapted.key?.spread, raw.keySpread)
  assert.ok(Math.abs((adapted.rim?.strength ?? 0) - raw.rimStrength * 0.62) < 1e-6)
  assert.ok(Math.abs((adapted.rim?.wrap ?? 0) - raw.rimWrap * 0.45) < 1e-6)
  assert.ok(Math.abs((adapted.glow?.strength ?? 0) - raw.glowStrength * 0.35) < 1e-6)
  assert.equal(adapted.grade?.amount, raw.gradeAmount)
})

test('light is let fall on LivLiv’s characters in a film from before it did, and is taken off them again', () => {
  const figure = { key: `livliv:${'a'.repeat(64)}`, package: 'a'.repeat(64), name: 'Nana', kind: 'livliv' as const }
  let film = done({ ...newFilm('a', ''), falls: ['wind'] }, [{ do: 'film', set: { figure } }], 'hand')
  for (const on of [true, false, true, false]) {
    film = done(film, [{ do: 'film', set: { falls: fallsWith(film, on) } }], 'hand')
    assert.deepEqual([isUnlit(film, figure), film.falls], [!on, on ? ['light', 'wind'] : ['wind']])
  }
  assert.equal(done({ ...film, falls: ['light'] }, [{ do: 'film', set: { falls: fallsWith({}, false) } }], 'hand').falls, undefined)
})
