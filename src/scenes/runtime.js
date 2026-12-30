// What runs a scene: inside a worker of the room (room.html), which has no net, no files and nothing of the studio's.
// It is told of a moment and gives the picture of it. Time and chance come from there too, so that a moment is always
// the same. What a scene is given as `f` is written down in guide.md: change the two together.

import { isKeyed, keyedAt, keyedSum, stepped } from './keys.js'
import { beatAt, hashed, lineAt, musicAt, noised, numbersFrom, voiceAt } from './sense.js'
import { isPlace, placeOn } from './places.js'
import { counted } from './shaders.js'
import { languageOf, typeset } from './type.js'

const clock = performance.now.bind(performance)
const [Real, blobUrl, toWorker] = [Date, URL.createObjectURL.bind(URL), self.Worker]
/** Steps a second of a scene that goes by steps. */
const STEPS = 60
/** How often what it has come to is kept, to go back to (steps), and how many of those. */
const [KEPT_EACH, KEPT_MOST] = [300, 60]
/** So long (ms) one frame's drawing on the graphics card may take in all. */
const DRAWN_WITHIN = 1500
/** So many different shaders of `f.shade` are kept. */
const MOST_PROGRAMS = 64
const MOST_POINTS = 5e6
const RESET = 'the graphics card was reset: it was given too much to draw, or a shader took too long'
/** What a scene writes to the console, so much of it. */
const [MOST_SAID, LONGEST_SAID] = [40, 300]

/** What went wrong, and in which line of the scene. */
class Wrong extends Error {}
/** The graphics card was: nothing can be drawn here any more. */
class Reset extends Wrong {}
/** The card took too long: that may be for what else it had to do. */
class Late extends Wrong {}

/** Tells the studio's page something. */
let post = () => {}
let of = null
let said = []

const plainly = value => {
  if (typeof value === 'string') return value
  if (value instanceof Error) return `${value.name}: ${value.message}`
  try { return JSON.stringify(value) ?? String(value) } catch { return String(value) }
}
for (const kind of ['log', 'info', 'warn', 'error', 'debug']) console[kind] = (...what) => { if (said.length < MOST_SAID) said.push(what.map(plainly).join(' ').slice(0, LONGEST_SAID)) }

/** Whose turn it is: what `Math.random`, `Date` and `performance.now` go by. */
let [chance, instant] = [numbersFrom(0), 0]
const at = (time, ...keys) => { [chance, instant] = [numbersFrom(hashed(...keys)), time * 1000] }

function closeOff() {
  Math.random = () => chance()
  class Then extends Real {
    constructor(...given) { super(...(given.length > 0 ? given : [instant])) }
    static now() { return instant }
  }
  self.Date = Then
  Object.defineProperty(performance, 'now', { value: () => instant })
  // None of these leads anywhere from here; without them a scene that tries is told so at once. What draws on the
  // graphics card otherwise than below could not be kept from never ending.
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker', 'SharedWorker', 'BroadcastChannel', 'Notification', 'crypto', 'postMessage', 'close', 'ShadowRealm', 'GPU', 'Cache', 'CacheStorage']) {
    hide(self, name)
  }
  for (const name of ['gpu', 'ml', 'storage', 'locks', 'serviceWorker', 'sendBeacon', 'connection']) {
    hide(navigator, name)
  }
}

/** What the language itself does, held on to: a scene cannot put anything of its own under what is done here. */
const { apply } = Reflect
const HELD = [Object, Function, Array, String, Number, Boolean, Symbol, RegExp, Map, Set, WeakMap, WeakSet, Uint8Array, Float32Array, MessagePort, Math, JSON, Reflect]
function holdOn() {
  const kinds = [...HELD, self.WebGL2RenderingContext, self.WebGLRenderingContext].filter(kind => kind)
  for (const kind of kinds) for (const each of [kind, kind === Object ? null : kind.prototype]) if (each) Object.freeze(each)
  // What every object has may be another for one of the scene's; there comes no more to it, as what lists would be read by.
  Object.preventExtensions(Object.prototype)
  for (const all of [[], '', new Map(), new Set(), /x/g[Symbol.matchAll]('x')]) Object.freeze(Object.getPrototypeOf(all[Symbol.iterator]()))
  for (const { name } of HELD) if (name) lock(self, name, self[name])
  for (const name of ['Math', 'JSON', 'Reflect']) lock(self, name, self[name])
}
function lock(object, name, value) {
  try { Object.defineProperty(object, name, { value, configurable: false, writable: false }) } catch { /* It is so already. */ }
}
/** Takes `name` away from `object` and all it has it from. */
function hide(object, name) {
  for (let each = object; each && each !== Object.prototype; each = Object.getPrototypeOf(each)) if (each === object || Object.hasOwn(each, name)) lock(each, name, undefined)
}

/** So that nothing drawn on the graphics card goes on without end: it is waited for, the more often the longer it takes. */
function guardGraphics(kind, name) {
  if (!kind) return
  const own = kind.prototype
  const wrote = new WeakMap()
  const keeps = new WeakMap()
  /** What it does itself, whatever the scene has put on a context since. */
  const does = Object.fromEntries(['shaderSource', 'getShaderSource', 'compileShader', 'getExtension', 'getShaderParameter', 'getShaderInfoLog', 'createFramebuffer', 'createTexture', 'getParameter', 'bindTexture', 'texImage2D', 'bindFramebuffer', 'framebufferTexture2D', 'readPixels', 'isContextLost', 'bindBuffer', 'isEnabled', 'enable', 'disable', 'colorMask', 'clearColor', 'clear', 'pixelStorei'].map(what => [what, (gl, ...given) => apply(natives[what], gl, given)]))
  const natives = Object.fromEntries(Object.keys(does).map(what => [what, own[what]]))
  const IS = Object.fromEntries(['COMPILE_STATUS', 'FRAMEBUFFER', 'READ_FRAMEBUFFER', 'FRAMEBUFFER_BINDING', 'READ_FRAMEBUFFER_BINDING', 'TEXTURE_BINDING_2D', 'TEXTURE_2D', 'COLOR_ATTACHMENT0', 'RGBA', 'UNSIGNED_BYTE', 'PIXEL_PACK_BUFFER', 'PIXEL_PACK_BUFFER_BINDING', 'SCISSOR_TEST', 'RASTERIZER_DISCARD', 'COLOR_WRITEMASK', 'COLOR_CLEAR_VALUE', 'COLOR_BUFFER_BIT', 'PACK_ROW_LENGTH', 'PACK_SKIP_ROWS', 'PACK_SKIP_PIXELS'].map(what => [what, own[what]]))
  own.shaderSource = function (shader, source) {
    const text = String(source)
    does.shaderSource(this, shader, counted(text, name))
    wrote.set(shader, text)
  }
  own.getShaderSource = function (shader) { return wrote.get(shader) ?? does.getShaderSource(this, shader) }
  // Those that draw by themselves would not be waited for; that which tells what was put in is nobody's business.
  own.getExtension = function (what) { const asked = String(what); return /debug_shaders|multi_draw|instanced|base_vertex/i.test(asked) ? null : does.getExtension(this, asked) }
  own.getSupportedExtensions = (all => function () { return apply(all, this, [])?.filter(each => !/debug_shaders|multi_draw|instanced|base_vertex/i.test(each)) ?? null })(own.getSupportedExtensions)
  own.compileShader = function (shader) {
    does.compileShader(this, shader)
    if (!does.getShaderParameter(this, shader, IS.COMPILE_STATUS) && !does.isContextLost(this)) throw new Error(`shader: ${told(does.getShaderInfoLog(this, shader), wrote.get(shader))}`)
  }
  /** Has the card come to the end of what it was given. */
  const settle = gl => {
    let own = keeps.get(gl)
    if (!own) {
      const [frame, texture] = [does.createFramebuffer(gl), does.createTexture(gl)]
      const [framed, bound] = [does.getParameter(gl, IS.FRAMEBUFFER_BINDING), does.getParameter(gl, IS.TEXTURE_BINDING_2D)]
      does.bindTexture(gl, IS.TEXTURE_2D, texture)
      does.texImage2D(gl, IS.TEXTURE_2D, 0, IS.RGBA, 1, 1, 0, IS.RGBA, IS.UNSIGNED_BYTE, null)
      does.bindFramebuffer(gl, IS.FRAMEBUFFER, frame)
      does.framebufferTexture2D(gl, IS.FRAMEBUFFER, IS.COLOR_ATTACHMENT0, IS.TEXTURE_2D, texture, 0)
      does.bindFramebuffer(gl, IS.FRAMEBUFFER, framed)
      does.bindTexture(gl, IS.TEXTURE_2D, bound)
      keeps.set(gl, own = { frame, since: 0, each: 1, spent: 0, turn, pixel: new Uint8Array(4) })
    }
    if (own.turn !== turn) [own.turn, own.spent] = [turn, 0]
    const framed = does.getParameter(gl, IS.FRAMEBUFFER_BINDING)
    const from = IS.READ_FRAMEBUFFER ? does.getParameter(gl, IS.READ_FRAMEBUFFER_BINDING) : null
    const packed = IS.PIXEL_PACK_BUFFER ? does.getParameter(gl, IS.PIXEL_PACK_BUFFER_BINDING) : null
    if (packed) does.bindBuffer(gl, IS.PIXEL_PACK_BUFFER, null)
    does.bindFramebuffer(gl, IS.FRAMEBUFFER, own.frame)
    // A pixel nobody drew on is there at once, whatever waits: so one is drawn after all else, and read.
    const off = [IS.SCISSOR_TEST, IS.RASTERIZER_DISCARD].filter(each => each && does.isEnabled(gl, each))
    const [mask, clears] = [does.getParameter(gl, IS.COLOR_WRITEMASK), does.getParameter(gl, IS.COLOR_CLEAR_VALUE)]
    // Nor is one read that would lie outside of what it is read into.
    const packs = [IS.PACK_ROW_LENGTH, IS.PACK_SKIP_ROWS, IS.PACK_SKIP_PIXELS].filter(each => each).map(each => [each, does.getParameter(gl, each)])
    for (const [each] of packs) does.pixelStorei(gl, each, 0)
    for (const each of off) does.disable(gl, each)
    does.colorMask(gl, true, true, true, true)
    does.clearColor(gl, 1, 1, 1, 1)
    const began = clock()
    does.clear(gl, IS.COLOR_BUFFER_BIT)
    does.readPixels(gl, 0, 0, 1, 1, IS.RGBA, IS.UNSIGNED_BYTE, own.pixel)
    const took = clock() - began
    if (does.isContextLost(gl)) throw new Reset(RESET)
    for (const [each, had] of packs) does.pixelStorei(gl, each, had)
    for (const each of off) does.enable(gl, each)
    does.colorMask(gl, mask[0], mask[1], mask[2], mask[3])
    does.clearColor(gl, clears[0], clears[1], clears[2], clears[3])
    does.bindFramebuffer(gl, IS.FRAMEBUFFER, framed)
    if (IS.READ_FRAMEBUFFER) does.bindFramebuffer(gl, IS.READ_FRAMEBUFFER, from)
    if (packed) does.bindBuffer(gl, IS.PIXEL_PACK_BUFFER, packed)
    own.since = 0
    own.each = took < 2 ? Math.min(256, own.each * 2) : 1
    own.spent += took
    if (own.spent > DRAWN_WITHIN) throw new Late('the graphics card takes too long over one frame: fewer rounds in the shaders’ loops, or fewer things drawn')
  }
  // How long one of these takes is not known before it is done: one with far too much in it has the system reset the card,
  // and the scene is stopped for it (Reset).
  for (const [draws, points] of [['drawArrays', (_, __, count) => count], ['drawElements', (_, count) => count], ['drawRangeElements', (_, __, ___, count) => count], ['drawArraysInstanced', (_, __, count, times) => count * times], ['drawElementsInstanced', (_, count, ___, ____, times) => count * times]]) {
    const draw = own[draws]
    if (!draw) continue
    own[draws] = function (...given) {
      // Numbers from here on: what is asked for its number twice could give another.
      const numbers = given.map(Number)
      if (!(points(...numbers) <= MOST_POINTS)) throw new Wrong(`${draws}: more than ${MOST_POINTS} points at once`)
      const began = clock()
      apply(draw, this, numbers)
      const keep = keeps.get(this)
      // Where the card has too much waiting it is here that it is waited for.
      if (keep && keep.turn === turn) keep.spent += clock() - began
      if (!keep || ++keep.since >= keep.each) settle(this)
    }
  }
  return settle
}
/** Counts the frames drawn, and what is done to get ready for one: how long the card takes is of each by itself. */
let turn = 0

/** The errors of a shader, each with the line it is in. */
function told(log, source) {
  const lines = String(source ?? '').split('\n')
  return String(log ?? '').replace(/\0/g, '').trim().split('\n').slice(0, 6).map(line => {
    const at = /ERROR:\s*\d+:(\d+)/.exec(line)?.[1]
    return at ? `${line} → ${(lines[at - 1] ?? '').trim().slice(0, 120)}` : line
  }).join('\n')
}

/** Where in the scene `error` came from, by what the browser says of it; WebKit and Chromium say it differently. */
function placeOf(error, url) {
  for (const row of String(error?.stack ?? '').split('\n')) {
    const at = row.indexOf(url)
    const found = at < 0 ? null : /^:(\d+)(?::(\d+))?/.exec(row.slice(at + url.length))
    if (found) return { line: Number(found[1]), column: Number(found[2] ?? 0) }
  }
  // Of what cannot be read at all WebKit gives the line by itself.
  return error instanceof SyntaxError && Number.isInteger(error.line) ? { line: error.line, column: error.column ?? 0 } : {}
}

/** Chromium does not say where what cannot be read is; begun as a program of its own it does. It is only read so: nothing of it is come to. */
function unread(code) {
  return new Promise(resolve => {
    const never = 'throw 0;(async () => {'
    const plain = code.replace(/^([ \t]*)export([ \t]+default)?(?=[ \t]+(?:async|function|const|let|var|class)\b)/gm, whole => ' '.repeat(whole.length)).replace(/^[ \t]*export[ \t]*\{[^}]*\}/gm, whole => whole.replace(/[^\n]/g, ' '))
    const trial = new toWorker(blobUrl(new Blob([`${never}${plain}\n})`], { type: 'text/javascript' })))
    const done = found => { trial.terminate(); resolve(found) }
    setTimeout(() => done({}), 1000)
    trial.onerror = event => { event.preventDefault(); done(event.lineno && /SyntaxError/.test(event.message) ? { line: event.lineno, column: event.lineno === 1 ? Math.max(0, event.colno - never.length) : event.colno } : {}) }
  })
}

const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
/** What can be set of a scene, as it says itself: a plain value is one of its kind. */
function declared(params) {
  if (params === undefined) return []
  if (typeof params !== 'object' || params === null) throw new Wrong('params must be an object: { speed: { value: 1, min: 0, max: 4 }, … }')
  return Object.entries(params).slice(0, 40).map(([key, given]) => {
    if (!/^[\w$-]{1,40}$/.test(key)) throw new Wrong(`params.${key}: its key must be 1 to 40 letters a-z, digits or _; what the user reads is its name`)
    const about = typeof given === 'object' && given !== null ? given : { value: given }
    const { value } = about
    const kind = about.type ?? (Array.isArray(about.choices) ? 'choice' : typeof value === 'boolean' ? 'toggle' : typeof value === 'number' ? 'number' : isColour(value) ? 'colour' : 'text')
    if (about.type === undefined && typeof value === 'object' && value !== null && 'x' in value && 'y' in value) throw new Wrong(`params.${key}: a place says what it is, type: 'point' or type: 'area'`)
    if (!['number', 'colour', 'choice', 'toggle', 'text', 'image', 'point', 'area'].includes(kind)) throw new Wrong(`params.${key}: type must be number, colour, choice, toggle, text, image, point or area`)
    const name = typeof about.name === 'string' || (typeof about.name === 'object' && about.name !== null) ? about.name : key
    if (kind === 'number') {
      const [min, max] = [Number(about.min ?? Math.min(0, value)), Number(about.max ?? Math.max(1, value * 2))]
      if (!(Number.isFinite(value) && min < max)) throw new Wrong(`params.${key}: a number needs value, and min below max`)
      return { key, name, kind, value, min, max, whole: Number.isInteger(min) && Number.isInteger(about.step) && about.step > 0, step: Number(about.step) > 0 ? Number(about.step) : Number(((max - min) / 100).toPrecision(3)) }
    }
    if (kind === 'point' || kind === 'area') {
      if (!isPlace(value, kind) || value.with !== undefined || !isWithin(value)) throw new Wrong(`params.${key}: ${kind === 'point' ? 'a point needs value: { x, y }' : 'an area needs value: { x, y, width, height }, its upper left corner and size'}, in shares of the picture from 0 to 1`)
      return { key, name, kind, value: kind === 'point' ? { x: value.x, y: value.y } : { x: value.x, y: value.y, width: value.width, height: value.height } }
    }
    if (kind === 'choice' && !(Array.isArray(about.choices) && about.choices.length > 0)) throw new Wrong(`params.${key}: choices must be a list`)
    return { key, name, kind, value: kind === 'image' ? (typeof value === 'string' ? value : null) : value, ...(kind === 'choice' ? { choices: about.choices.map(String).slice(0, 40), names: about.choices.slice(0, 40).map(choice => about.names?.[choice] ?? String(choice)), value: String(value ?? about.choices[0]) } : {}) }
  })
}

/** By the language of what is set: the same letter is not drawn the same in each. */
const FACES = {
  sans: { ja: '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif', zh: '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif', ko: '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",sans-serif', en: '"Helvetica Neue","Segoe UI",Arial,sans-serif' },
  serif: { ja: '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif', zh: '"Songti SC","SimSun","Noto Serif CJK SC",serif', ko: '"AppleMyungjo","Batang","Noto Serif CJK KR","Noto Serif KR",serif', en: 'Georgia,"Times New Roman",serif' },
}
/** So many lines are kept as they were set. */
const MOST_SET = 400
const SANS = '"Hiragino Sans","PingFang SC","Yu Gothic","Microsoft YaHei","Noto Sans CJK JP","Apple SD Gothic Neo","Malgun Gothic",sans-serif'
const SERIF = '"Hiragino Mincho ProN","Songti SC","Yu Mincho","SimSun","Noto Serif CJK JP","AppleMyungjo","Batang",serif'

const VERTEX = `#version 300 es
uniform vec2 _size; out vec2 uv; out vec2 at;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=vec2(p.x*.5+.5,.5-p.y*.5); at=uv*_size; gl_Position=vec4(p,0,1); }`
/** What of the film's picture a scene can work on (uses.ts). */
const USES = ['picture', 'before', 'after', 'behind', 'people', 'each', 'parts']
/** Those that are on f, and in every shader; `each` is on what is told of the figures. */
const ON_F = USES.filter(use => use !== 'each')
/** What `f.shade` puts before a shader, on one line: its own lines keep their numbers. */
const BEFORE = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;in vec2 uv;in vec2 at;uniform vec2 size;uniform float time,progress,duration,beat,pulse,bar,loud,low,mid,high,voice;'

/** One scene, loaded. */
class Scene {
  constructor(module, url, code) {
    Object.assign(this, { module, url, code })
    this.declared = declared(module.params)
    this.images = new Map()
    this.programs = new Map()
    // Of those made for one frame none is kept.
    this.textures = new WeakMap()
    /** Pictures that nothing is seen through. */
    this.solid = new WeakSet()
    /** Those whose colours say how much of each part there is: half a hair on an edge is half as red. */
    this.shares = new WeakSet()
    this.state = undefined
    this.stepped = -1
    this.kept = new Map()
    this.types = new Map()
    /** What is set to change as it goes on, and which of that was read since but for getting ready. */
    this.keyed = new Map()
    this.where = {}
    this.read = new Set()
    /** Of those, what getting ready read. */
    this.early = new Set()
    this.ready = true
    this.set = false
    this.drew = {}
    this.uses = module.uses === undefined ? [] : [module.uses].flat()
    if (this.uses.some(use => !USES.includes(use))) throw new Wrong(`uses must be some of ${USES.join(', ')}`)
    this.before = BEFORE + this.uses.filter(use => ON_F.includes(use)).map(use => `uniform sampler2D ${use};`).join('')
  }

  /** What a scene is given; the same object all along, its moment another. */
  given() {
    const scene = this
    const { width, height } = this
    const moment = name => ({ enumerable: true, get: () => scene.now()[name] })
    return Object.defineProperties({
      width, height, scale: 1, time: 0, at: 0, dt: 1 / STEPS, duration: this.duration, progress: 0, seed: this.seed,
      params: {}, figures: [], figure: null, cut: 0, ...Object.fromEntries(ON_F.map(use => [use, null])), view: { x: 0, y: 0, width, height, zoom: 1 },
      beats: this.sheet.beats, bars: this.sheet.bars, lines: this.sheet.lines, fonts: { sans: SANS, serif: SERIF },
      random: (...keys) => hashed(scene.seed, ...keys),
      noise: noised,
      sum: (key, made) => scene.sum(key, made),
      shade: (source, uniforms) => scene.shade(source, uniforms),
      rooms: this.sheet.rooms,
      type: (what, how) => scene.type(what, how),
      write: (letters, how) => scene.write(letters, how),
    }, {
      beat: moment('beat'), music: moment('music'), voice: moment('voice'), line: moment('line'),
      ctx: { get: () => scene.flat() }, gl: { get: () => { scene.drew.taken = true; return scene.deep() } },
    })
  }

  reads(key) { (this.ready ? this.read : this.early).add(key) }

  /** What a number of params came to from 0 on until now, each moment's made `made` of: how far that got which goes at such a speed. */
  sum(key, made) {
    const { time, params } = this.f
    const keys = this.keyed.get(key)
    if (typeof (keys ? keys[0].value : params[key]) !== 'number') throw new Error(`f.sum(${plainly(key)}): params has no number called so`)
    this.reads(key)
    return keys ? keyedSum(keys, time, made) : (made ? made(params[key]) : params[key]) * time
  }

  /** What is heard and said at the moment, looked up once it is asked for. */
  now() {
    const { time } = this.f
    if (this.senses?.time === time) return this.senses.all
    const { sheet } = this
    const all = {}
    for (const [name, look] of [['beat', beatAt], ['music', musicAt], ['voice', voiceAt], ['line', lineAt]]) {
      let had
      Object.defineProperty(all, name, { get: () => (had === undefined ? had = look(sheet, time) : had) })
    }
    this.senses = { time, all }
    return all
  }

  sized(across, down) {
    if (this.across === across && this.down === down) return
    ;[this.across, this.down] = [across, down]
    this.f.scale = across / this.width
    for (const canvas of [this.page, this.space]) if (canvas) [canvas.width, canvas.height] = [across, down]
    // What it laid out by its size it lays out again.
    this.set = false
  }

  flat() {
    if (!this.page) {
      this.page = new OffscreenCanvas(this.across, this.down)
      this.ctx = this.page.getContext('2d')
    }
    if (!this.drew.flat) {
      this.drew.flat = true
      const { ctx } = this
      ctx.reset()
      ctx.scale(this.across / this.width, this.down / this.height)
      ctx.imageSmoothingQuality = 'high'
    }
    return this.ctx
  }

  deep() {
    if (!this.space) {
      this.space = new OffscreenCanvas(this.across, this.down)
      this.gl = this.space.getContext('webgl2', { antialias: true, preserveDrawingBuffer: false })
      if (!this.gl) throw new Wrong('this system has no WebGL2')
    }
    if (!this.drew.deep) {
      this.drew.deep = true
      const { gl } = this
      if (gl.isContextLost()) throw new Reset(RESET)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, this.across, this.down)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    }
    return this.gl
  }

  /** `what`, a line of `f.lines` or a text, set in type; each letter as it is said at this moment. */
  type(what, how = {}) {
    if (what === null || what === undefined) return { letters: [], rows: 0, size: 0, x: 0, y: 0, width: 0, height: 0 }
    const text = String(typeof what === 'object' ? what.text : what)
    const { width, height } = this
    const { room, font = 'sans', weight = 800, down = false, align = 'middle', gap = 0, rows = 8 } = how
    const { x = room?.x ?? width / 2, y = room?.y ?? height / 2, size = Math.min(width, height) * 0.12, leading = down ? 1.4 : 1.25 } = how
    const [across, up] = [how.width ?? (room ? room.width * 0.86 : width * 0.86), how.height ?? (room ? room.height * 0.86 : height * 0.86)]
    for (const [name, value] of Object.entries({ x, y, size, leading, gap, rows, width: across, height: up })) if (!Number.isFinite(value)) throw new Error(`f.type: ${name} must be a number`)
    this.ja ??= this.sheet.lines.some(({ text }) => languageOf(text, false) === 'ja')
    const language = languageOf(text, this.ja)
    const face = `${weight} 100px ${FACES[font]?.[language] ?? font}`
    const key = JSON.stringify([text, x, y, across, up, size, leading, gap, rows, align, down, face])
    let set = this.types.get(key)
    if (!set) {
      this.ruler ??= new OffscreenCanvas(1, 1).getContext('2d')
      this.ruler.font = face
      set = typeset(text, { x, y, width: Math.max(1, across), height: Math.max(1, up), size: Math.max(1, size), align, down, leading: Math.max(0.8, leading), gap, rows }, language, letter => this.ruler.measureText(letter).width)
      for (const letter of set.letters) letter.font = face
      if (this.types.size >= MOST_SET) this.types.clear()
      this.types.set(key, set)
    }
    const { time } = this.f
    const said = typeof what === 'object' && Array.isArray(what.letters) ? what.letters : []
    return { ...set, letters: set.letters.map((letter, index) => {
      const { start = null, end = null } = said[index] ?? {}
      return { ...letter, start, end, since: start === null ? 0 : time - start, progress: start === null ? 1 : Math.min(1, Math.max(0, (time - start) / Math.max(0.001, end - start))) }
    }) }
  }

  /** Draws letters of `f.type` where they are set, or as `how` says. */
  write(letters, { ctx = this.flat(), x = 0, y = 0, scale = 1, turn = 0, alpha = 1, fill = '#ffffff', stroke = null, line = 0.12, glow = null, spread = 0.3 } = {}) {
    for (const letter of Array.isArray(letters) ? letters : letters.letters ?? [letters]) {
      ctx.save()
      ctx.globalAlpha *= Math.min(1, Math.max(0, alpha))
      ctx.translate(letter.x + x, letter.y + y)
      ctx.rotate(turn)
      const [wide, high] = Array.isArray(scale) ? scale : [scale, scale]
      ctx.scale(wide * letter.size / 100, high * letter.size / 100)
      ctx.translate(letter.dx * 100, letter.dy * 100)
      if (letter.turned) ctx.rotate(Math.PI / 2)
      ctx.font = letter.font
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      if (glow) {
        ctx.shadowColor = glow
        // It is in the page's own pixels, whatever is drawn.
        const { c, d } = ctx.getTransform()
        ctx.shadowBlur = spread * 100 * Math.hypot(c, d)
      }
      // A square of these hangs so far under the line it is written on.
      const low = letter.text.charCodeAt(0) < 0x2e80 ? 35 : 38
      if (stroke) {
        ctx.lineJoin = 'round'
        ctx.lineWidth = line * 100
        ctx.strokeStyle = stroke
        ctx.strokeText(letter.text, 0, low)
      }
      if (fill) {
        ctx.fillStyle = fill
        ctx.fillText(letter.text, 0, low)
      }
      ctx.restore()
    }
  }

  /** Draws the shader `source` over the whole picture, over what was drawn before. */
  shade(source, uniforms = {}) {
    const gl = this.deep()
    this.drew.shaded = true
    let made = this.programs.get(source)
    if (!made) {
      if (this.programs.size >= MOST_PROGRAMS) {
        for (const { program } of this.programs.values()) gl.deleteProgram(program)
        this.programs.clear()
      }
      this.programs.set(source, made = this.program(gl, source))
    }
    const { program, places } = made
    const { f } = this
    const [beat, music] = [f.beat, f.music]
    const own = { _size: [this.width, this.height], size: [this.width, this.height], time: f.time, progress: f.progress, duration: f.duration, beat: beat.index + beat.phase, pulse: beat.pulse, bar: beat.bar + beat.barPhase, loud: music.loud, low: music.low, mid: music.mid, high: music.high, voice: f.voice.loud, ...Object.fromEntries(this.uses.map(use => [use, f[use]])) }
    gl.useProgram(program)
    gl.bindVertexArray(null)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.SCISSOR_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    let unit = 0
    for (const { name, type, size, place } of places) {
      const value = Object.hasOwn(uniforms, name) ? uniforms[name] : own[name]
      if (value === undefined || (value === null && type === gl.SAMPLER_2D && this.uses.includes(name))) throw new Error(this.uses.includes(name) ? `there is a ${name} in draw alone` : `the shader’s uniform ${name} was given no value`)
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        this.texture(gl, value, name)
        gl.uniform1i(place, unit++)
        continue
      }
      const many = isColour(value) ? [1, 3, 5].map(at => parseInt(value.slice(at, at + 2), 16) / 255) : typeof value === 'boolean' ? [Number(value)] : typeof value === 'number' ? [value] : Array.from(value).flat()
      const long = { [gl.FLOAT]: 1, [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4, [gl.INT]: 1, [gl.INT_VEC2]: 2, [gl.INT_VEC3]: 3, [gl.INT_VEC4]: 4, [gl.BOOL]: 1, [gl.FLOAT_MAT2]: 4, [gl.FLOAT_MAT3]: 9, [gl.FLOAT_MAT4]: 16 }[type]
      if (!long) throw new Error(`the shader’s uniform ${name} is of a kind f.shade does not set: use f.gl`)
      if (many.length % long !== 0 || many.length > long * size || many.some(each => !Number.isFinite(each))) throw new Error(`the shader’s uniform ${name} takes ${long}${size > 1 ? ` × ${size}` : ''} numbers, and was given ${plainly(value).slice(0, 60)}${!Object.hasOwn(uniforms, name) && Object.hasOwn(own, name) ? ': it has that name’s own value (the guide lists them); call yours otherwise' : ''}`)
      if (type === gl.FLOAT_MAT2) gl.uniformMatrix2fv(place, false, many)
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(place, false, many)
      else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(place, false, many)
      else gl[`uniform${long}${type === gl.INT || type === gl.BOOL || type === gl.INT_VEC2 || type === gl.INT_VEC3 || type === gl.INT_VEC4 ? 'i' : 'f'}v`](place, many)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
  }

  program(gl, source) {
    const takes = name => this.uses.includes(name) && ON_F.includes(name)
    if (typeof source !== 'string') throw new Error('f.shade takes a fragment shader’s text')
    if (/^\s*#version/.test(source)) throw new Error('f.shade puts #version, precision, uv, at and the usual uniforms in by itself: leave out #version')
    // The usual ones may be written out all the same.
    const text = source.replace(/^[ \t]*precision\s+\w+\s+\w+\s*;/gm, '').replace(/^[ \t]*(?:in|varying)\s+vec2\s+(?:uv|at)\s*;/gm, '').replace(/^[ \t]*uniform\s+(?:float|vec2)\s+(\w+)\s*;/gm, (whole, name) => (USUAL.has(name) ? '' : whole)).replace(/^[ \t]*uniform\s+sampler2D\s+(\w+)\s*;/gm, (whole, name) => (takes(name) ? '' : whole))
    const out = /\bout\s+vec4\s+(\w+)\s*;/.exec(text)?.[1]
    if (!/\bvoid\s+main\s*\(/.test(text)) throw new Error('the shader needs void main() { … }, which sets colour, a vec4')
    // Colour and how much of it there is are given apart, as they are thought of.
    const whole = `${this.before}${out ? '' : 'out vec4 colour;'}\n#line 1\n${text.replace(/\bvoid\s+main\s*\(\s*(?:void)?\s*\)/, 'void _main()')}\nvoid main(){_main();${out ?? 'colour'}=clamp(${out ?? 'colour'},0.,1.);${out ?? 'colour'}.rgb*=${out ?? 'colour'}.a;}`
    const program = gl.createProgram()
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, whole]]) {
      const shader = gl.createShader(kind)
      gl.shaderSource(shader, text)
      try { gl.compileShader(shader) } catch (error) {
        const plain = error.message.replace(/ → .*$/gm, '').replace(/^shader: /, '')
        // Where it is written out in the scene, its line there.
        const [from, line] = [this.code.indexOf(source), Number(/ERROR:\s*\d+:(\d+)/.exec(plain)?.[1])]
        throw Object.assign(new Wrong(`in a shader, by its own lines:\n${told(plain, source)}`), from >= 0 && line ? { place: { line: this.code.slice(0, from).split('\n').length + line - 1, column: 0 } } : {})
      }
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getProgramInfoLog(program)}`)
    const places = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, index) => {
      const { name, type, size } = gl.getActiveUniform(program, index)
      return { name: name.replace(/\[0\]$/, ''), type, size, place: gl.getUniformLocation(program, name) }
    })
    return { program, places }
  }

  texture(gl, picture, name) {
    const drawn = picture instanceof OffscreenCanvas
    if (!drawn && !(picture instanceof ImageBitmap)) throw new Error(`the shader’s ${name} must be a picture: an image of params, or an OffscreenCanvas`)
    const had = this.textures.get(picture)
    const texture = had ?? gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    if (had && !drawn) return
    this.textures.set(picture, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, this.shares.has(picture))
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawn || this.solid.has(picture) ? picture : this.apart(picture))
    for (const [what, how] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, what, how)
  }

  /** `picture` on a canvas: of a bitmap the card takes colour with how much of it there is multiplied in, whatever it is told. */
  apart(picture) {
    this.side ??= new OffscreenCanvas(1, 1).getContext('2d')
    const { canvas } = this.side
    if (canvas.width !== picture.width || canvas.height !== picture.height) [canvas.width, canvas.height] = [picture.width, picture.height]
    else this.side.clearRect(0, 0, canvas.width, canvas.height)
    this.side.drawImage(picture, 0, 0)
    return canvas
  }

  /** Has it stand in a film of so large a frame, from `offset` on in it, with these `values`; what it made before for others it makes again. */
  tune({ width, height, sheet, seed, duration, into, offset, values, images }) {
    if (width !== this.width || height !== this.height) this.across = undefined
    Object.assign(this, { width, height, sheet, seed, duration, into, offset, senses: undefined, ja: undefined })
    this.f = this.given()
    for (const [id, picture] of images) {
      const old = this.images.get(id)
      if (old) {
        if (this.textures.has(old)) this.gl.deleteTexture(this.textures.get(old))
        old.close()
      }
      this.images.set(id, picture)
    }
    const params = {}
    this.keyed.clear()
    this.read.clear()
    this.early.clear()
    for (const { key, kind, value, min, max, whole, choices } of this.declared) {
      const given = Object.hasOwn(values, key) ? values[key] : value
      const isAt = kind === 'point' || kind === 'area'
      const plain = given => (kind === 'image' ? this.images.get(given) ?? null
        : kind === 'number' ? (typeof given === 'number' ? Math.min(max, Math.max(min, given)) : value)
          : kind === 'toggle' ? given === true
            : kind === 'choice' ? (choices.includes(given) ? given : value)
              : kind === 'colour' ? (isColour(given) ? given : value)
                : isAt ? (isPlace(given, kind) ? given : value) : String(given ?? ''))
      if (isAt) {
        // Where it is goes by the shot and the faces too: it is told of the moment. Where nobody is it goes with, it is where the code has it.
        const keys = isKeyed(given) ? given.map(each => ({ ...each, value: plain(each.value) })) : [{ at: 0, value: plain(given) }]
        if (isKeyed(given)) this.keyed.set(key, keys)
        Object.defineProperty(params, key, { enumerable: true, get: () => {
          this.reads(key)
          const { shot, faces } = this.where
          const at = keyedAt(keys, this.f.time, each => placeOn(each, this, shot, faces))
          return { ...at ?? placeOn(value, this, shot), seen: at !== null }
        } })
        continue
      }
      if (!isKeyed(given) || (kind !== 'number' && kind !== 'colour')) {
        params[key] = plain(isKeyed(given) ? value : given)
        continue
      }
      // It is another at each moment, and told of once it is read there.
      const keys = given.map(each => ({ ...each, value: plain(each.value) }))
      this.keyed.set(key, keys)
      Object.defineProperty(params, key, { enumerable: true, get: () => { this.reads(key); return stepped(keyedAt(keys, this.f.time), whole) } })
    }
    this.f.params = params
    this.set = false
  }

  /** Puts `f` at `time`, for what `turn` says of chance. */
  moment(time, turn, ...keys) {
    const { f } = this
    f.time = time
    f.at = time + this.offset
    this.where = {}
    // Where the others are is known of the moment that is drawn alone.
    for (const use of USES) f[use] = null
    Object.assign(f, { figures: [], figure: null, view: { x: 0, y: 0, width: this.width, height: this.height, zoom: 1 } })
    f.progress = this.duration > 0 ? Math.min(1, Math.max(0, (time - this.into) / this.duration)) : 0
    at(time, this.seed, turn, ...keys)
  }

  async begin() {
    turn += 1
    this.drew = {}
    this.moment(0, 1)
    this.kept.clear()
    this.keeps = true
    this.stepped = -1
    // What is read here alone stays as it was at the beginning.
    this.ready = false
    try { this.state = this.module.setup ? await this.module.setup(this.f) : {} } finally { this.ready = true }
    this.set = true
  }

  /** Goes on, or back and on, by whole steps to the one at `time`. */
  async stepTo(time, going) {
    const wanted = Math.floor(time * STEPS + 0.001)
    if (this.stepped > wanted) {
      const back = [...this.kept.keys()].filter(step => step <= wanted).at(-1)
      if (back === undefined) await this.begin()
      else [this.state, this.stepped] = [structuredClone(this.kept.get(back)), back]
    }
    let last = clock()
    while (this.stepped < wanted) {
      const step = this.stepped + 1
      turn += 1
      this.moment(step / STEPS, 2, step)
      const next = await this.module.step(this.state, this.f)
      if (next !== undefined) this.state = next
      this.stepped = step
      if (this.keeps && step % KEPT_EACH === 0 && !this.kept.has(step) && this.kept.size < KEPT_MOST) {
        // One that holds what is not whole once it is copied goes from its beginning each time.
        if (isPlain(this.state)) this.kept.set(step, structuredClone(this.state))
        else {
          this.keeps = false
          this.kept.clear()
        }
      }
      if (clock() - last > 200) {
        last = clock()
        going()
      }
    }
  }

  /** Where it takes the camera, or how it lights the figures (`what`), so many times (`each` a second) from where it begins on. */
  tell({ what, count, each }) {
    const parts = TELLS[what]
    const all = new Float32Array(count * parts.many)
    for (let index = 0; index < count; index += 1) {
      turn += 1
      this.moment(this.into + index / each, 4)
      const given = this.module[what](this.f)
      const told = given ?? parts.none ?? {}
      if (typeof told !== 'object' || typeof told.then === 'function') throw new Wrong(`${what} must give { ${Object.keys(parts.usual).join(', ')} }, and not later`)
      const read = {}
      for (const name of Object.keys(parts.usual)) {
        const value = told[name] ?? parts.usual[name]
        const colour = typeof parts.usual[name] === 'string'
        if (colour ? !isColour(value) : typeof value !== 'number' || !Number.isFinite(value)) throw new Wrong(`${what} gave ${name} ${plainly(value)}: it must be a ${colour ? 'colour, #rrggbb' : 'number'}`)
        read[name] = value
      }
      all.set(parts.as(read), index * parts.many)
    }
    return all
  }

  async draw({ pictures, ...asked }, going) {
    try { return await this.drawn(asked, pictures, going) } finally {
      // They are of this moment alone.
      for (const each of Object.values(pictures ?? {})) {
        if (this.textures.has(each)) this.gl.deleteTexture(this.textures.get(each))
        this.textures.delete(each)
        each.close()
      }
    }
  }

  async drawn({ time, across, down, view, figures, shot, faces, cut = 0 }, pictures, going) {
    this.sized(across, down)
    if (!this.set) await this.begin()
    if (this.module.step) await this.stepTo(time, going)
    this.moment(time, 3)
    if (this.uses.includes('each')) figures = figures.map(figure => ({ ...figure, picture: pictures?.[`each ${figure.id}`] ?? pictures?.each ?? null, ...(this.uses.includes('parts') ? { parts: pictures?.[`parts ${figure.id}`] ?? pictures?.parts ?? null } : {}) }))
    Object.assign(this.f, { view, figures, figure: figures[0] ?? null, cut })
    this.where = { shot, faces }
    if (this.uses.includes('parts')) for (const parts of [pictures?.parts, ...figures.map(figure => figure.parts)]) if (parts) this.shares.add(parts)
    // A side of the cut that is not given is as the picture is.
    for (const use of this.uses) {
      if (!ON_F.includes(use)) continue
      const given = this.f[use] = pictures?.[use] ?? (use === 'parts' ? null : pictures?.picture) ?? null
      if (given && use !== 'people' && use !== 'parts') this.solid.add(given)
    }
    this.drew = {}
    turn += 1
    await this.module.draw?.(this.f, this.state)
    const { flat, deep, shaded, taken } = this.drew
    if (flat && shaded && !taken && !this.told) {
      this.told = true
      console.warn('f.shade was used and f.ctx was taken too, so the 2D picture is what is seen and the shader is not. Do not take ctx, or lay the shader on it: ctx.drawImage(f.gl.canvas, 0, 0, f.width, f.height)')
    }
    if (!flat && !deep) this.flat()
    if (deep) settle(this.gl)
    // Where both were drawn on, the flat one is the picture: what is of the other a scene lays on it itself.
    const drawn = flat || !deep ? this.page : this.space
    if (!pictures) return drawn.transferToImageBitmap()
    // What it leaves free stays as it was.
    this.ground ??= new OffscreenCanvas(across, down).getContext('2d', { alpha: false })
    const { canvas } = this.ground
    if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down]
    this.ground.drawImage(pictures.picture, 0, 0, across, down)
    this.ground.drawImage(drawn, 0, 0)
    return canvas.transferToImageBitmap()
  }
}
const USUAL = new Set(['size', 'time', 'progress', 'duration', 'beat', 'pulse', 'bar', 'loud', 'low', 'mid', 'high', 'voice'])

/** Whether a copy of `value` is all it is: of things of a class it is not. */
function isPlain(value, seen = new Set()) {
  if (typeof value === 'function' || typeof value === 'symbol') return false
  if (typeof value !== 'object' || value === null || seen.has(value)) return true
  seen.add(value)
  const from = Object.getPrototypeOf(value)
  if (from === Map.prototype) return [...value].every(pair => isPlain(pair, seen))
  if (from === Set.prototype) return [...value].every(each => isPlain(each, seen))
  if (from === ArrayBuffer.prototype || (ArrayBuffer.isView(value) && NUMBERS.has(from))) return true
  if (from !== Object.prototype && from !== Array.prototype && from !== null) return false
  // One that is worked out when it is asked for would be copied as what it was.
  return Reflect.ownKeys(value).every(key => { const { get, set, value: held } = Object.getOwnPropertyDescriptor(value, key); return !get && !set && typeof key === 'string' && isPlain(held, seen) })
}
const NUMBERS = new Set([Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array].map(kind => kind.prototype))

const partsOf = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16) / 255)
/** What is told beforehand: what there is of it with what is usual, and the numbers (`many`) it is told in. */
const TELLS = {
  camera: { many: 3, usual: { x: 0, y: 0, zoom: 1 }, as: ({ x, y, zoom }) => [x, y, zoom] },
  light: { many: 13, none: { strength: 0, shade: 0, rim: 0, tint: 0 }, usual: { strength: 0.5, shade: 0.4, rim: 0.5, tint: 0.2, around: 0.2, from: 90, colour: '#ffffff', dark: '#5a5aa0' }, as: ({ strength, shade, rim, tint, around, from, colour, dark }) => [strength, shade, rim, tint, around, Math.cos(from * Math.PI / 180), Math.sin(from * Math.PI / 180), ...partsOf(colour), ...partsOf(dark)] },
}

let settle = null

async function load(code, plain, parts) {
  const url = blobUrl(new Blob([code], { type: 'text/javascript' }))
  at(0, 0)
  let module
  try {
    module = await import(url)
  } catch (error) {
    const place = placeOf(error, url)
    throw Object.assign(new Wrong(plainly(error)), { place: place.line || !(error instanceof SyntaxError) ? place : await unread(code) })
  }
  if (typeof module.draw !== 'function' && (module.draw !== undefined || (typeof module.camera !== 'function' && typeof module.light !== 'function'))) throw new Wrong('a scene must have: export function draw(f) { … }')
  for (const name of ['setup', 'step', 'camera', 'light']) if (module[name] !== undefined && typeof module[name] !== 'function') throw new Wrong(`${name} must be a function`)
  of = new Scene(module, url, code)
  if (of.uses.includes('parts')) {
    const named = module.parts === undefined ? undefined : [module.parts].flat()
    if (named && (named.length === 0 || named.length > 3 || named.some(part => typeof part !== 'string' || !part.trim()))) throw new Wrong('parts must be 1 to 3 names, as ["hair", "topwear+bottomwear"]')
    if (named && JSON.stringify(named) !== JSON.stringify(parts)) throw new Wrong(`write parts as one plain line: export const parts = ${JSON.stringify(named)}`)
  }
  if (of.uses.length > 0 && !plain) throw new Wrong(`write uses as one plain line: export const uses = ${JSON.stringify(of.uses)}`)
  return of.declared
}

/** What is asked is done one after another. */
let last = Promise.resolve()
const answer = ({ id, ...ask }) => {
  last = last.then(async () => {
    const tell = (what, pass = []) => post({ id, ...what, said: said.splice(0) }, pass)
    try {
      const began = clock()
      if (ask.load) return tell({ loaded: await load(ask.load, ask.uses, ask.parts), captions: of.module.captions !== false, camera: of.module.camera !== undefined, light: of.module.light !== undefined, draws: of.module.draw !== undefined })
      if (ask.tune) return tell({ tuned: of.tune(ask.tune) ?? true })
      if (ask.told) {
        const told = of.tell(ask.told)
        return tell({ told, took: clock() - began }, [told.buffer])
      }
      const picture = await of.draw(ask.draw, () => post({ id, going: true }))
      tell({ picture, took: clock() - began, unread: [...of.keyed.keys()].filter(key => of.early.has(key) && !of.read.has(key)) }, [picture])
    } catch (error) {
      tell({ wrong: { reset: error instanceof Reset, late: error instanceof Late, message: (error instanceof Wrong ? error.message : plainly(error)).slice(0, 2000), ...(error?.place ?? placeOf(error, of?.url ?? 'blob:')) } })
    }
  })
}

self.onmessage = ({ ports }) => {
  self.onmessage = null
  const [port] = ports
  post = port.postMessage.bind(port)
  const name = `rounds_${Array.from(crypto.getRandomValues(new Uint32Array(3)), part => part.toString(36)).join('')}`
  settle = guardGraphics(self.WebGL2RenderingContext, name)
  guardGraphics(self.WebGLRenderingContext, name)
  closeOff()
  holdOn()
  port.onmessage = ({ data }) => answer(data)
}
