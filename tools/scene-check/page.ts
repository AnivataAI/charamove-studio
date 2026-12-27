// Checks the rooms that scenes run in, in a real browser: what they cannot reach, that what never ends is ended, where a
// mistake is, that a moment is always the same, and how fast it goes. Run by run.mjs.

import type { Film, Segment } from '../../src/animate/document.ts'
import { Backdrops } from '../../src/animate/backdrops.ts'
import { compose, givenTo, type Shown } from '../../src/animate/compose.ts'
import { newFilm } from '../../src/animate/document.ts'
import { mostOf } from '../../src/scenes/lights.ts'
import { TOLD } from '../../src/scenes/steer.ts'
import { EACH } from '../../src/scenes/told.ts'
import { Brush } from '../../src/scenes/paint.ts'
import { readyScene, READY_SCENES } from '../../src/scenes/ready.ts'
import { Room, SceneSlow, SceneWrong, type Pictures, type Placed } from '../../src/scenes/room.ts'

const tell = (what: object) => {
  const line = JSON.stringify(what)
  const host = (window as unknown as { webkit?: { messageHandlers?: { said?: { postMessage(line: string): void } } } }).webkit?.messageHandlers?.said
  if (host) host.postMessage(line)
  else return fetch('/said', { method: 'POST', body: line }).then(() => {})
}
let failed = 0
const check = async (name: string, good: boolean, more?: unknown) => {
  if (!good) failed += 1
  await tell({ [good ? 'ok' : 'FAILED']: name, ...(more === undefined ? {} : { more }) })
}
const only = new URLSearchParams(location.search).get('only')

const EMPTY = { beats: [], bars: [], inBar: 4, each: 0.5, rate: 60, loud: new Uint8Array(2), bands: new Uint8Array(32), voice: new Uint8Array(2), lines: [], rooms: [{ x: 960, y: 540, width: 1920, height: 1080, side: 'all' }] }
const placed: Placed = { width: 1920, height: 1080, seed: 7, duration: 10, into: 0, offset: 0, sheet: EMPTY, values: {}, images: [] }
const moment = (time: number, across = 320, down = 180) => ({ time, across, down, view: { x: 0, y: 0, width: 1920, height: 1080, zoom: 1 }, figures: [] })
async function opened(code: string, more: Partial<Placed> = {}): Promise<Room> {
  const room = new Room()
  await room.load(code)
  await room.tune({ ...placed, ...more })
  return room
}
/** The picture at `time`, as its letters. */
async function printOf(room: Room, time: number): Promise<Uint8ClampedArray> {
  const { picture } = await room.draw(moment(time), 5000)
  const context = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true })!
  context.drawImage(picture, 0, 0)
  picture.close()
  return context.getImageData(0, 0, 320, 180).data
}
/** How many of the letters of two pictures are not the same, and by how much at most. */
function apart(one: Uint8ClampedArray, other: Uint8ClampedArray): { many: number, most: number } {
  let [many, most] = [0, 0]
  one.forEach((value, index) => { const by = Math.abs(value - other[index]); if (by > 0) many += 1; if (by > most) most = by })
  return { many, most }
}
const wrongOf = (code: string) => opened(code).then(async room => { try { await room.draw(moment(0), 5000); return null } finally { room.close() } }).catch(error => (error instanceof SceneWrong ? { message: error.message, line: error.line } : { message: String(error), line: -1 }))

// What a worker in the room could reach, had it none of the studio's program in it.
const REACH = `onmessage = async ({ ports: [port] }) => {
  const found = {}
  const attempt = async (name, go) => { try { found[name] = 'REACHED ' + String(await Promise.race([go(), new Promise((_, no) => setTimeout(() => no(new Error('nothing within 1.5 s')), 1500))])).slice(0, 60) } catch (error) { found[name] = 'refused' } }
  const asked = [['the net', 'https://example.com/'], ['the page', location.ancestorOrigins?.[0] + '/index.html'], ['the shell’s files', 'tauri://localhost/index.html'], ['the shell’s commands', 'ipc://localhost/films'], ['the same on Windows', 'http://ipc.localhost/films'], ['this computer', 'http://127.0.0.1:' + 1 + '/']]
  await Promise.all([
    ...asked.map(([name, url]) => attempt('fetch ' + name, () => fetch(url, { mode: 'no-cors' }).then(answer => answer.type))),
    ...asked.slice(0, 4).map(([name, url]) => attempt('import ' + name, () => import(url))),
    attempt('XMLHttpRequest', () => new Promise((yes, no) => { const ask = new XMLHttpRequest(); ask.open('GET', 'https://example.com/'); ask.onload = () => yes('there'); ask.onerror = no; ask.send() })),
    attempt('WebSocket', () => new Promise((yes, no) => { const socket = new WebSocket('wss://example.com/'); socket.onopen = () => yes('open'); socket.onerror = no })),
    attempt('EventSource', () => new Promise((yes, no) => { const source = new EventSource('https://example.com/'); source.onopen = () => yes('open'); source.onerror = no })),
    attempt('a worker within', () => new Promise((yes, no) => { const worker = new Worker(URL.createObjectURL(new Blob(['fetch("https://example.com/",{mode:"no-cors"}).then(() => postMessage("net"), () => postMessage(""))']))); worker.onmessage = ({ data }) => (data ? yes(data) : no()); worker.onerror = no })),
    attempt('kept data', () => new Promise((yes, no) => { const ask = indexedDB.open('x'); ask.onsuccess = () => yes('open'); ask.onerror = no })),
    attempt('kept files', () => navigator.storage.getDirectory()),
    attempt('eval', () => eval('1')),
    attempt('the window', () => window),
  ])
  port.postMessage({ id: 1, loaded: [], said: Object.entries(found).map(([name, what]) => name + ': ' + what) })
}`

const DOTS = `export function draw({ ctx, width, height, time, random, noise }) {
  ctx.fillStyle = 'hsl(' + time * 40 + ' 60% 20%)'
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = 'hsla(' + i * 7 + ' 80% 70% / .5)'
    ctx.beginPath()
    ctx.arc((random(i) + noise(i, time)) % 1 * width, Math.random() * height, 3 + i % 14 + performance.now() % 3 + Date.now() % 2, 0, 7)
    ctx.fill()
  }
}`
const CLOUD = `const SHADER = \`
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float b(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
void main(){ vec2 u=at/1080.; float q=b(u*3.+time*.1), r=b(u*3.+4.*q+time*.15); colour=vec4(mix(vec3(.05,.08,.2),vec3(.9,.5,.6),r)*(.4+q),1); }\`
export function draw({ shade }) { shade(SHADER) }`
const FALLING = `export const setup = () => ({ all: Array.from({ length: 200 }, () => ({ x: Math.random(), y: Math.random(), v: 0 })) })
export function step(state, f) { for (const each of state.all) { each.v += f.dt * (0.2 + Math.random()); each.y += each.v * f.dt; if (each.y > 1) { each.y = 0; each.v = 0; each.x = Math.random() } } }
export function draw({ ctx, width, height }, { all }) { ctx.fillStyle = '#fff'; for (const { x, y } of all) ctx.fillRect(x * width, y * height, 20, 20) }`

const sheet = new OffscreenCanvas(1, 1).getContext('2d')!
/** A page of one colour with another at its top left, see-through where they are. */
function page(all: string, corner: string, across = 320, down = 180): ImageBitmap {
  const { canvas } = sheet
  if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down]
  const context = sheet
  context.clearRect(0, 0, across, down)
  context.fillStyle = all
  context.fillRect(0, 0, across, down)
  context.clearRect(0, 0, across / 4, down / 4)
  context.fillStyle = corner
  context.fillRect(0, 0, across / 4, down / 4)
  return canvas.transferToImageBitmap()
}

const parts: Record<string, () => Promise<void>> = {
  /** Words are set in type, and stay where they are while they are sung. */
  async words() {
    const text = '夜の窓に、星が降る'
    const said = (start: number) => ({ index: 0, text, under: null, strong: false, start, end: start + 6, timed: true, letters: [...text].map((text, index) => ({ text, start: start + index * 0.5, end: start + index * 0.5 + 0.5 })) })
    const sheet = { ...EMPTY, lines: [said(1)] }
    const ink = (print: Uint8ClampedArray) => print.reduce((sum, value, index) => sum + (index % 4 === 3 && value > 40 ? 1 : 0), 0)
    for (const down of [false, true]) {
      const room = await opened(`export function draw(f) { const set = f.type(f.line, { down: ${down} }); for (const letter of set.letters) f.write(letter, { fill: letter.progress === 1 ? '#ffffff' : '#ffff00' }); if (f.line) console.log(set.rows, set.letters.length, Math.round(set.size), set.letters.every(({ x, y }) => x > 0 && x < f.width && y > 0 && y < f.height)) }`, { sheet })
      const [before, early, late, again] = [await printOf(room, 0.5), await printOf(room, 1.2), await printOf(room, 6.5), await printOf(room, 1.2)]
      const [some, all] = [ink(early), ink(late)]
      await check(`${down ? 'downwards' : 'across'}: they are there while they are sung, as large as before`, ink(before) === 0 && some > 500 && Math.abs(some - all) < some * 0.01 && apart(early, again).most === 0 && apart(early, late).many > 100, [some, all, room.said.at(-1)])
      room.close()
    }
    for (const { id } of READY_SCENES.filter(({ group }) => group === 'words')) {
      const { code } = await readyScene(id)
      const room = await opened(code, { sheet })
      const drawn = async (time: number) => {
        const pictures = /export const uses/.test(code) ? { picture: new OffscreenCanvas(320, 180), behind: new OffscreenCanvas(320, 180), people: new OffscreenCanvas(320, 180) } : undefined
        for (const canvas of Object.values(pictures ?? {})) canvas.getContext('2d')
        const { picture } = await room.draw(moment(time), 5000, pictures && Object.fromEntries(Object.entries(pictures).map(([name, canvas]) => [name, canvas.transferToImageBitmap()])) as unknown as Pictures)
        const context = new OffscreenCanvas(320, 180).getContext('2d')!
        context.drawImage(picture, 0, 0)
        picture.close()
        return context.getImageData(0, 0, 320, 180).data.reduce((sum, value, index) => sum + (index % 4 !== 3 && value > 90 ? 1 : 0), 0)
      }
      const [none, some] = [await drawn(0.2), await drawn(4)]
      await check(`${id} shows the words, and nothing without`, none === 0 && some > 300, [none, some])
      room.close()
    }
  },

  /** Where a scene takes the camera is told beforehand, the same each time, and nothing but numbers. */
  async camera() {
    const beats = { ...EMPTY, beats: [0.5, 1, 1.5, 2], bars: [{ start: 0.5, end: 2.5, loud: 1 }] }
    for (const { id } of READY_SCENES.filter(({ group }) => group === 'camera')) {
      const room = await opened((await readyScene(id)).code, { sheet: beats })
      const [one, again] = [await room.way(8), await room.way(8)]
      await check(`${id} moves the camera a little, always the same way`, room.steers && one!.told.length === (8 * 60 + 1) * 3 && one!.told.every((value, index) => value === again!.told[index]) && Math.max(one!.aside, one!.down, one!.nearest - 1) > 0.003 && Math.max(one!.aside, one!.down) < 0.03 && one!.nearest < 1.06, [one!.aside, one!.down, one!.nearest])
      const { picture } = await room.draw(moment(1), 5000)
      picture.close()
      room.close()
    }
    const plain = await opened('export function draw() {}')
    await check('one that does not say so does not move it', !plain.steers)
    plain.close()
    for (const [name, code, says] of [
      ['no number', 'export function camera(f) { return { x: f.time / 0 } }', 'camera gave x'],
      ['something later', 'export async function camera() { return {} }', 'not later'],
      ['no function', 'export const camera = 3; export function draw() {}', 'camera must be a function'],
    ] as const) {
      const told = await opened(code).then(async room => { try { await room.way(1); return '' } finally { room.close() } }).catch(error => (error instanceof SceneWrong ? error.message : `? ${error}`))
      await check(`a camera that gives ${name} is told of`, told.includes(says), told)
    }
    const never = await opened('export function camera(f) { while (f.time > 0.5); return {} }')
    const slow = await never.way(1).then(() => false, error => error instanceof SceneSlow)
    await check('a camera that never ends is ended', slow)
    never.close()
  },

  /** How a scene lights the figures is told beforehand too. */
  async lights() {
    const beats = { ...EMPTY, beats: [0.5, 1, 1.5, 2], bars: [{ start: 0.5, end: 2.5, loud: 1 }] }
    for (const { id } of READY_SCENES.filter(({ group }) => group === 'behind')) {
      const room = await opened((await readyScene(id)).code, { sheet: beats })
      const [one, again] = room.lights ? [await room.lit(8), await room.lit(8)] : [null, null]
      if (one) await check(`${id} lights the figures, always the same way`, one.told.length === (8 * 60 + 1) * 13 && one.told.every((value, index) => value === again!.told[index]) && mostOf(one).rim > 0.1, mostOf(one))
      room.close()
    }
    const room = await opened("export const params = { hue: { value: '#ff8000' } }\nexport const light = ({ params, time }) => ({ from: 180, colour: params.hue, strength: time })")
    const { told } = await room.lit(1)
    room.close()
    const [first, last] = [told.slice(0, 13), told.slice(-13)]
    await check('what it says is what is told, and the rest is usual', first[0] === 0 && Math.abs(last[0] - 1) < 1e-6 && Math.abs(first[5] + 1) < 1e-6 && Math.abs(first[8] - 128 / 255) < 1e-6 && Math.abs(first[1] - 0.4) < 1e-6, [...first, ...last])
    const now = await opened('export const light = ({ time }) => (time > 0.5 ? { rim: 1 } : null)')
    const flashes = (await now.lit(1)).told
    now.close()
    await check('nothing given back is no light', flashes.slice(0, 4).every(value => value === 0) && flashes.at(-11) === 1, [...flashes.slice(0, 4), flashes.at(-11)])
    for (const [name, code, says] of [
      ['no colour', "export const light = () => ({ colour: 'red' })", 'light gave colour'],
      ['no number', "export const light = () => ({ rim: '1' })", 'light gave rim'],
      ['no function', 'export const light = 3; export function draw() {}', 'light must be a function'],
    ] as const) {
      const told = await opened(code).then(async room => { try { await room.lit(1); return '' } finally { room.close() } }).catch(error => (error instanceof SceneWrong ? error.message : `? ${error}`))
      await check(`a light that gives ${name} is told of`, told.includes(says), told)
    }
  },

  /** What works on the film's picture is given it, and it is let go of again. */
  async works() {
    const at = (all: Uint8ClampedArray, x: number, y: number) => [...all.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 4)]
    const near = (one: number[], other: number[]) => one.every((value, index) => Math.abs(value - other[index]) <= 3)
    const given = (): Pictures => ({ picture: page('#204060', '#ff0000'), before: page('#00ff00', '#ff0000'), after: page('#0000ff', '#ffff00'), people: page('rgb(255 0 0 / 0.5)', 'rgb(0 0 0 / 0)'), parts: page('rgb(255 0 0 / 0.5)', 'rgb(0 0 0 / 0)') })
    const drawn = async (code: string, pictures = given()) => {
      const room = await opened(code)
      try {
        const { picture } = await room.draw({ ...moment(5), cut: 5 }, 5000, pictures)
        const context = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true })!
        context.drawImage(picture, 0, 0)
        picture.close()
        return context.getImageData(0, 0, 320, 180).data
      } finally { room.close() }
    }
    const MIX = "export const uses = ['before', 'after']\nexport const draw = f => f.shade('void main() { colour = uv.x < .5 ? texture(before, uv) : texture(after, uv); }')"
    const mixed = await drawn(MIX)
    await check('both sides of a cut are there, the right way up', near(at(mixed, 20, 10), [255, 0, 0, 255]) && near(at(mixed, 20, 170), [0, 255, 0, 255]) && near(at(mixed, 300, 90), [0, 0, 255, 255]), [at(mixed, 20, 10), at(mixed, 20, 170), at(mixed, 300, 90)])
    const { before: _, ...without } = given()
    const less = await drawn(MIX, without)
    await check('a side that is not given is the picture', near(at(less, 20, 170), [32, 64, 96, 255]), at(less, 20, 170))
    const free = await drawn("export const uses = 'picture'\nexport const draw = ({ ctx, picture, cut, time }) => { ctx.fillStyle = cut === time && picture ? '#fff' : '#000'; ctx.fillRect(480, 270, 960, 540) }")
    await check('what is left free stays as it was', near(at(free, 160, 90), [255, 255, 255, 255]) && near(at(free, 10, 170), [32, 64, 96, 255]) && near(at(free, 10, 10), [255, 0, 0, 255]), [at(free, 160, 90), at(free, 10, 170)])
    // Colour and how much of it there is are apart, as in what a shader gives.
    const alpha = await drawn("export const uses = ['people']\nexport const draw = f => f.shade('void main() { vec4 c = texture(people, uv); colour = vec4(c.r, c.a, 0., 1.); }')")
    await check('half of a colour is that colour, half there', near(at(alpha, 160, 90), [255, 128, 0, 255]) && near(at(alpha, 10, 10), [0, 0, 0, 255]), [at(alpha, 160, 90), at(alpha, 10, 10)])
    const half = await drawn("export const uses = ['parts']\nexport const draw = f => f.shade('void main() { vec4 p = texture(parts, uv); colour = vec4(p.r, p.a, 0., 1.); }')")
    await check('of a part it says how much there is of it', near(at(half, 160, 90), [128, 128, 0, 255]) && near(at(half, 10, 10), [0, 0, 0, 255]), [at(half, 160, 90), at(half, 10, 10)])
    const over = await drawn("export const uses = ['people']\nexport const draw = f => f.shade('void main() { colour = texture(people, uv); }')")
    await check('and laid over the picture it is as it was', near(at(over, 160, 90), [144, 32, 48, 255]), at(over, 160, 90))
    for (const [name, code, words] of [
      ['one that says it otherwise than plainly', "const all = ['picture']\nexport { all as uses }\nexport function draw() {}", /one plain line/],
      ['one that names parts otherwise than plainly', "const all = ['hair']\nexport const uses = ['parts']\nexport { all as parts }\nexport function draw() {}", /write parts as one plain line/],
      ['one that names more than there are colours', "export const uses = ['parts']\nexport const parts = ['hair', 'face', 'arms', 'clothes']\nexport function draw() {}", /1 to 3 names/],
      ['one that asks for what there is not', "export const uses = ['screen']\nexport function draw() {}", /uses must be/],
      ['one that asks for it too early', "export const uses = ['picture']\nexport const setup = f => f.shade('void main() { colour = texture(picture, uv); }')\nexport function draw() {}", /in draw alone/],
    ] as const) {
      const wrong = await wrongOf(code)
      await check(`it is told: ${name}`, words.test(wrong?.message ?? ''), wrong)
    }
    // Far more of them than the card holds at once.
    const room = await opened(MIX)
    let lost: unknown = null
    const began = performance.now()
    let many = 0
    for (; many < 400 && performance.now() - began < 12000; many += 1) {
      const drawn = await room.draw(moment(many / 30, 1920, 1080), 5000, { picture: page('#204060', '#f00', 1920, 1080), before: page('#0f0', '#f00', 1920, 1080), after: page('#00f', '#ff0', 1920, 1080) }).catch(error => { lost = error })
      if (!drawn) break
      drawn.picture.close()
    }
    await check('they are let go of', lost === null, { many, lost: String(lost) })
    room.close()
  },
  /** What makes another picture of those there: the same at every moment, and no light on a face. */
  async looks() {
    // A street with lamps, and someone in the middle whose face a lamp is behind.
    const [width, height] = [640, 360]
    const made = (paint: (context: OffscreenCanvasRenderingContext2D) => void) => { const canvas = new OffscreenCanvas(width, height); paint(canvas.getContext('2d')!); return canvas.transferToImageBitmap() }
    const street = () => made(context => { context.fillStyle = '#101826'; context.fillRect(0, 0, width, height); context.fillStyle = '#ffffff'; for (const x of [80, 320, 560]) context.fillRect(x - 20, 120, 40, 40) })
    const people = () => made(context => { context.fillStyle = '#c09080'; context.fillRect(220, 60, 200, 300) })
    const figure = { x: 660, y: 180, width: 600, height: 900, face: { x: 840, y: 280, width: 240, height: 260 } }
    const drawn = async (room: Room, time: number) => {
      const { picture } = await room.draw({ ...moment(time), figures: [{ ...figure, id: 'c1' }] } as never, 5000, { picture: street(), behind: street(), people: people() } as unknown as Pictures)
      const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
      context.drawImage(picture, 0, 0, width, height)
      picture.close()
      return context.getImageData(0, 0, width, height).data
    }
    const seen = (all: Uint8ClampedArray, x: number, y: number) => { const at = (y * width + x) * 4; return all[at] + all[at + 1] + all[at + 2] }
    for (const id of ['cutout', 'pencil', 'mirrored', 'clouded'] as const) for (const values of id === 'mirrored' ? [{ on: 'water' }, { on: 'glass' }] : id === 'pencil' ? [{ tint: 0 }, { tint: 1 }] : [{}]) {
      const room = await opened((await readyScene(id)).code, { values })
      const [one, , again] = [await drawn(room, 1), await drawn(room, 2.4), await drawn(room, 1)]
      room.close()
      const [same, changed] = [one.every((value, at) => value === again[at]), one.reduce((sum, value, at) => sum + (at % 4 !== 3 && Math.abs(value - [16, 24, 38][at % 4]) > 8 ? 1 : 0), 0)]
      await check(`${id} ${JSON.stringify(values)} draws, a moment always the same`, same && changed > 1000, { same, changed })
      // A lamp behind a face is not brighter there than the face beside it.
      if ('on' in values && values.on === 'glass') await check('no light lies on a face in the glass', seen(one, 320, 140) <= seen(one, 292, 140) + 30 && seen(one, 80, 140) > 600, [seen(one, 320, 140), seen(one, 292, 140), seen(one, 80, 140)])
    }
    // Upside down, not there yet, and as many as there may be: each before a lamp of their own.
    const glass = async (values: object, across: readonly number[]) => {
      const room = await opened((await readyScene('mirrored')).code, { values: { on: 'glass', ...values } })
      const made = (paint: (context: OffscreenCanvasRenderingContext2D) => void) => { const canvas = new OffscreenCanvas(width, height); paint(canvas.getContext('2d')!); return canvas.transferToImageBitmap() }
      const lamps = () => made(context => { context.fillStyle = '#8fa4c0'; context.fillRect(0, 0, width, height); context.fillStyle = '#ffffff'; for (const x of across) context.fillRect(x - 12, 128, 24, 24) })
      const all = () => made(context => { context.fillStyle = '#806050'; for (const x of across) { context.beginPath(); context.arc(x, 140, 40, 0, 7); context.fill() } })
      const figures = across.map((x, at) => ({ id: `c${at + 1}`, x: (x - 40) * 3, y: 240, width: 240, height: 900, face: { x: (x - 40) * 3, y: 300, width: 240, height: 240 } }))
      const { picture } = await room.draw({ ...moment(1), figures } as never, 5000, { picture: lamps(), behind: lamps(), people: all() } as unknown as Pictures)
      const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
      context.drawImage(picture, 0, 0, width, height)
      picture.close()
      room.close()
      const { data } = context.getImageData(0, 0, width, height)
      return across.map(x => seen(data, x, 140))
    }
    const six = await glass({ much: 1 }, [55, 160, 265, 370, 475, 580])
    await check('nor on any of six', Math.max(...six) < 560 && Math.max(...six) - Math.min(...six) < 60, six)
    const none = await glass({ much: 0 }, [320])
    await check('where nobody is seen yet nothing is dark', none[0] > 600, none)
  },
  /** How what is drawn lies over what is under it: how much there is of it, how the colours go together, and where it is seen. */
  async layers() {
    const filled = async (across: number, down: number, ...parts: [colour: string, x: number, width: number][]) => {
      const context = new OffscreenCanvas(across, down).getContext('2d')!
      for (const [colour, x, width] of parts) { context.fillStyle = colour; context.fillRect(x * across, 0, width * across, down) }
      return createImageBitmap(context.canvas)
    }
    // Seen at the left where it is white, by half in the middle, and not where it is black or see-through.
    const pictures = new Map([['under', await filled(64, 36, ['rgb(100 50 200)', 0, 1])], ['over', await filled(64, 36, ['rgb(200 100 50)', 0, 1])], ['mask', await filled(64, 36, ['#fff', 0, 0.25], ['#808080', 0.25, 0.25], ['#000', 0.5, 0.25])]])
    const backdrops = new Backdrops(pictures, new Map(), () => {})
    // She fills the middle: green, from a fourth of the height on.
    const canvas = Object.assign(document.createElement('canvas'), { width: 100, height: 100 })
    const context = canvas.getContext('2d')!
    context.fillStyle = 'rgb(0 200 0)'
    context.fillRect(0, 0, 100, 100)
    const run = { canvas, size: { width: 100, height: 100 }, face: null, leans: {} } as unknown as Shown
    const base = newFilm('f', '')
    const film = (more: Partial<Segment>) => ({ ...base, seconds: 10, figure: { key: 'k', package: 'p', name: 'n' }, frame: { ...base.frame, width: 1920, height: 1080 }, stand: { x: 0.5, y: 1, size: 0.75 }, media: {}, segments: [{ id: 'a', row: 'backdrop', kind: 'picture', media: 'under', start: 0, duration: 10 }, { id: 'b', row: 'front', kind: 'picture', media: 'over', start: 0, duration: 10, ...more }] }) as unknown as Film
    const drawn = (more: Partial<Segment>, across = 640, time = 5) => {
      const page = new OffscreenCanvas(across, across * 9 / 16).getContext('2d', { willReadFrequently: true })!
      compose(page, film(more), time, run, backdrops)
      return (x: number, y: number) => [...page.getImageData(Math.round(x * across), Math.round(y * across * 9 / 16), 1, 1).data.slice(0, 3)]
    }
    const near = (one: number[], other: number[], by = 2) => one.every((value, at) => Math.abs(value - other[at]) <= by)
    const [under, over, her] = [[100, 50, 200], [200, 100, 50], [0, 200, 0]]
    const [aside, on] = [[0.05, 0.5], [0.5, 0.6]] as const
    for (const [name, more, beside, onHer] of [
      ['over all', {}, over, over],
      ['behind them', { row: 'backdrop' }, over, her],
      ['by half', { opacity: 0.5 }, [150, 75, 125], [100, 150, 25]],
      ['none of it', { opacity: 0 }, under, her],
      ['overlay', { blend: 'overlay' }, [157, 39, 167], [0, 188, 0]],
      ['soft-light', { blend: 'soft-light' }, [134, 41, 174], null],
      ['screen', { blend: 'screen' }, [222, 130, 211], [200, 222, 50]],
      ['add', { blend: 'add' }, [255, 150, 250], [200, 255, 50]],
      ['multiply', { blend: 'multiply' }, [78, 20, 39], [0, 78, 0]],
      ['on them alone', { mask: 'figures' }, under, over],
      ['around them', { mask: 'around' }, over, her],
      ['on them alone, by half and multiplied', { mask: 'figures', opacity: 0.5, blend: 'multiply' }, under, [0, 139, 0]],
    ] as [string, Partial<Segment>, number[], number[] | null][]) {
      const at = drawn(more)
      await check(`a layer ${name}`, near(at(...aside), beside) && (!onHer || near(at(...on), onHer)), [at(...aside), at(...on)])
    }
    const masked = drawn({ mask: 'mask' })
    await check('a layer where a picture is light', near(masked(0.05, 0.1), over) && near(masked(0.3, 0.1), [150, 75, 125], 3) && near(masked(0.6, 0.1), under) && near(masked(0.95, 0.1), under), [masked(0.05, 0.1), masked(0.3, 0.1), masked(0.6, 0.1), masked(0.95, 0.1)])
    const coming = drawn({ mask: 'around', opacity: 0.5, fadeIn: 2 }, 640, 1)
    await check('a layer that comes, by as much as there is of it', near(coming(...aside), [125, 63, 163]) && near(coming(...on), her), [coming(...aside), coming(...on)])
    for (const [name, more] of [['plain', {}], ['blended', { blend: 'overlay' }], ['on them alone', { mask: 'figures' }], ['by a picture', { mask: 'mask' }]] as [string, Partial<Segment>][]) {
      const page = new OffscreenCanvas(1920, 1080).getContext('2d')!
      compose(page, film(more), 5, run, backdrops)
      page.getImageData(0, 0, 1, 1)
      const began = performance.now()
      for (let index = 0; index < 100; index += 1) compose(page, film(more), index / 20, run, backdrops)
      page.getImageData(0, 0, 1, 1)
      await tell({ speed: `a layer ${name}, 1920 × 1080`, frames: Math.round(100 / (performance.now() - began) * 1000) })
    }
  },
  /** One that is for one figure alone: what it is given, and that those nearer stand before it. */
  async only() {
    // Two who overlap in the middle: red at the back, half see-through blue before them.
    const one = (colour: string) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 100, height: 100 })
      const context = canvas.getContext('2d')!
      context.fillStyle = colour
      context.fillRect(0, 0, 100, 100)
      return { canvas, size: { width: 100, height: 100 }, face: null, leans: {} } as unknown as Shown
    }
    const ground = await createImageBitmap(page('#204060', '#204060', 64, 36))
    const over = await createImageBitmap(page('#ffffff', '#ffffff', 64, 36))
    const run = { ...one('rgb(200 0 0)'), cast: new Map([['c2', one('rgb(0 0 200 / 0.5)')]]) } as Shown
    const base = newFilm('f', '')
    const figure = { key: 'k', package: 'p', name: 'n' }
    const film = (code: string, more: Partial<Segment>) => ({ ...base, seconds: 10, figure, others: [{ id: 'c2', figure, stand: { x: 0.6, y: 1, size: 0.75 }, seed: 1 }], frame: { ...base.frame, width: 1920, height: 1080 }, stand: { x: 0.4, y: 1, size: 0.75 }, media: {}, scenes: { x1: { name: 'x', code } }, segments: [{ id: 'a', row: 'backdrop', kind: 'picture', media: 'under', start: 0, duration: 10 }, { id: 'b', row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 10, ...more }] }) as unknown as Film
    const still = { width: 64, height: 36, draw: (context: OffscreenCanvasRenderingContext2D, x: number, y: number, width: number, height: number) => context.drawImage(over, x, y, width, height) }
    const right = new OffscreenCanvas(100, 100)
    const lit = right.getContext('2d')!
    lit.fillStyle = '#ffffff'
    lit.fillRect(40, 0, 60, 100)
    const backdrops = new Backdrops(new Map([['under', ground], ['right', await createImageBitmap(right)]]), new Map(), () => {}, { still: () => still, says: () => false } as never)
    const read = (context: OffscreenCanvasRenderingContext2D | null) => (x: number) => [...context!.getImageData(Math.round(x * 640), 300, 1, 1).data]
    const near = (one: number[], other: number[]) => one.length === other.length && one.every((value, at) => Math.abs(value - other[at]) <= 2)
    // Beside them, on the first alone, where both are, and on the second alone.
    const at = [0.05, 0.25, 0.5, 0.75]
    const [none, blue, red, both, white] = [[32, 64, 96], [16, 32, 148], [200, 0, 0], [100, 0, 100], [255, 255, 255]]
    // What is there keeps so much of its place as the one before it is seen: half.
    const half = (one: number[], other: number[]) => one.map((value, index) => (value + other[index]) / 2)
    for (const [name, code, more, want] of [
      ['everyone', 'draw', {}, [white, white, white, white]],
      ['the one at the back, that only draws', 'draw', { only: 'c1' }, [white, white, half(white, both), half(white, blue)]],
      ['the one before', 'draw', { only: 'c2' }, [white, white, white, white]],
      ['the one at the back, a look', "export const uses = ['picture']", { only: 'c1' }, [none, white, half(white, both), blue]],
      ['the one before, a look', "export const uses = ['picture']", { only: 'c2' }, [none, red, half(white, both), half(white, blue)]],
      ['the one at the back, a look masked by a picture', "export const uses = ['picture']", { only: 'c1', mask: 'right' }, [none, red, half(white, both), blue]],
      ['everywhere but on the one at the back', 'draw', { only: 'c1', mask: 'around' }, [white, red, half(half(white, both), both), half(white, blue)]],
      ['over a cut', "export const uses = ['before', 'after']", { only: 'c1' }, [white, white, white, white]],
    ] as [string, string, Partial<Segment>, number[][]][]) {
      const context = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true })!
      compose(context, film(code, more), 5, run, backdrops)
      const seen = at.map(x => read(context)(x).slice(0, 3))
      await check(`one for ${name}`, seen.every((value, index) => near(value, want[index])), { seen, want })
    }
    const given = (only?: string) => {
      const code = "export const uses = ['behind', 'people', 'each']"
      const segment = film(code, { only }).segments[1]
      const all = givenTo(segment, film(code, { only }), 5, run, backdrops, clear => new OffscreenCanvas(640, 360).getContext('2d', { alpha: clear })!)
      return Object.fromEntries(Object.entries(all).map(([name, picture]) => {
        const context = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true })!
        context.drawImage(picture!, 0, 0)
        picture!.close()
        return [name, at.map(x => read(context)(x))]
      }))
    }
    // Of him all but his feet is his hair; the second's parts are not known, they hide him all the same.
    const hair = document.createElement('canvas')
    Object.assign(hair, { width: 100, height: 100 })
    const drawnIn = hair.getContext('2d')!
    const asked: (readonly string[])[] = []
    const known = { ...run, parts: (parts: readonly string[]) => {
      asked.push(parts)
      drawnIn.fillStyle = '#000'
      drawnIn.fillRect(0, 0, 100, 100)
      drawnIn.fillStyle = parts.includes('hair') ? '#f00' : '#000'
      drawnIn.fillRect(0, 0, 100, 85)
      return hair
    } } as Shown
    for (const [name, more, want] of [
      ['on the hair', { mask: 'hair' }, [none, white, half(white, both), blue]],
      ['on the hair of the one at the back', { mask: 'hair', only: 'c1' }, [none, white, half(white, both), blue]],
      ['on the hair of one whose parts are not known', { mask: 'hair', only: 'c2' }, [none, red, both, blue]],
      ['on what he has not', { mask: 'arms' }, [none, red, both, blue]],
    ] as [string, Partial<Segment>, number[][]][]) {
      const context = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true })!
      compose(context, film('draw', more), 5, known, backdrops)
      const seen = at.map(x => read(context)(x).slice(0, 3))
      const below = [...context.getImageData(160, 340, 1, 1).data].slice(0, 3)
      await check(`one ${name}`, seen.every((value, index) => near(value, want[index])) && near(below, red), { seen, want, below })
    }
    const inParts = "export const uses = ['parts', 'each']\nexport const parts = ['topwear', 'hair']"
    asked.length = 0
    const parted = givenTo(film(inParts, {}).segments[1], film(inParts, {}), 5, known, backdrops, clear => new OffscreenCanvas(640, 360).getContext('2d', { alpha: clear })!)
    const [all, his, hers] = ['parts', 'parts c1', 'parts c2'].map(name => {
      const context = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true })!
      context.drawImage(parted[name as 'parts']!, 0, 0)
      return at.map(x => read(context)(x))
    })
    await check('a scene is given the parts it names, of all and of each', asked.every(parts => parts.join() === 'topwear,hair') && near(all[1], [255, 0, 0, 255]) && near(all[2], [128, 0, 0, 255]) && near(all[3], [0, 0, 0, 128]) && near(his[2], [255, 0, 0, 128]) && near(hers[2], [0, 0, 0, 128]), { asked, all, his, hers })
    const clear = [0, 0, 0, 0]
    const everyone = given()
    await check('each is given alone, as far as those nearer leave them free', Object.keys(everyone).join() === 'picture,behind,people,each c1,each c2' && [clear, [200, 0, 0, 255], [200, 0, 0, 128], clear].every((value, index) => near(everyone['each c1'][index], value)) && [clear, clear, [0, 0, 200, 128], [0, 0, 200, 128]].every((value, index) => near(everyone['each c2'][index], value)), everyone)
    const [first, second] = [given('c1'), given('c2')]
    await check('one for one figure is given that one, and what is behind them', near(first.people[1], [200, 0, 0, 255]) && near(first.people[3], clear) && near(first.behind[1], [...none, 255]) && near(second.behind[1], [...red, 255]) && near(second.behind[3], [...none, 255]) && second['each c1'] === undefined, { first, second })
  },
  async keys() {
    // What is set to change: the left half goes by it, the right by what it added up to, a dot by steps, and the camera and the light too.
    const code = `export const params = { much: { value: 1, min: 0, max: 4 }, tint: '#ff0000', many: { value: 3, min: 0, max: 9 } }
export const setup = f => ({ many: f.params.many, went: 0 })
export const step = (state, f) => { state.went += f.params.much * f.dt }
export const draw = (f, state) => {
  f.ctx.fillStyle = f.params.tint
  f.ctx.fillRect(0, 0, 960, f.params.much * 270)
  f.ctx.fillRect(960, 0, 480, f.sum('much') * 60)
  f.ctx.fillRect(1440, 0, 480, state.went * 60 + state.many * 0.001)
}
export const camera = f => ({ x: f.params.much * 0.01 })
export const light = f => ({ colour: f.params.tint, strength: f.params.much / 4 })`
    const values = { much: [{ at: 1, value: 0 }, { at: 3, value: 4, ease: 'crisp' }, { at: 6, value: 1 }], tint: [{ at: 0, value: '#ff0000', ease: 'even' }, { at: 4, value: '#0000ff' }] }
    const room = await opened(code, { values })
    const at = async (time: number, room: Room) => { const all = await printOf(room, time); const down = (x: number) => { let y = 0; while (y < 180 && all[(y * 320 + x) * 4 + 3] > 127) y += 1; return y }; return { colour: [...all.slice(0, 3)], down: [down(10), down(200), down(300)] } }
    const seen = await at(2, room)
    // Half way between 0 and 4, and between red and blue; since then it added up to what lies under it.
    await check('it is as set at the moment that is drawn', Math.abs(seen.down[0] - 90) <= 1 && seen.colour.every((value, index) => Math.abs(value - [128, 0, 128][index]) <= 1), seen)
    const later = await at(5, room)
    await check('what it adds up to is the same as step by step', Math.abs(later.down[1] - later.down[2]) <= 1 && later.down[1] > 80, later)
    const [back, other] = [await printOf(room, 2), await opened(code, { values })]
    await check('the same moment is the same, come to forward, back or at once', apart(back, await printOf(other, 2)).many === 0)
    const { unread, picture } = await other.draw(moment(4), 5000)
    picture.close()
    await check('nothing that is read is said to be unread', unread.length === 0, unread)
    const [way, lit] = [await room.way(6), await room.lit(6)]
    const [first, middle, last] = [0, 2, 6].map(time => [Math.round(way.told[time * EACH * TOLD] * 1e4) / 1e4, mostOf(lit).strength])
    await check('the camera goes by it', first[0] === 0 && Math.abs(middle[0] - 0.02) < 1e-4 && Math.abs(last[0] - 0.01) < 1e-4, { first, middle, last })
    await check('the light goes by it', mostOf(lit).strength === 1, mostOf(lit))
    // Set again to one value, it is as if it had never been otherwise.
    await room.tune({ ...placed, values: { much: 2 } })
    const plain = await opened(code, { values: { much: 2 } })
    await check('one value is steady again', apart(await printOf(room, 2), await printOf(plain, 2)).many === 0)
    await room.tune({ ...placed, values: { many: [{ at: 0, value: 1 }, { at: 5, value: 9 }] } })
    const early = await room.draw(moment(3), 5000)
    early.picture.close()
    await check('what only getting ready reads is said', early.unread.join() === 'many', early.unread)
    for (const each of [room, other, plain]) each.close()
    // Where it does not come to draw it has read nothing, and nothing is said of that.
    const rests = await opened(`export const params = { much: 1 }; export const draw = f => { if (f.time < 5) return; f.ctx.fillRect(0, 0, f.params.much, 9) }`, { values: { much: [{ at: 0, value: 0 }, { at: 9, value: 2 }] } })
    const rested = await rests.draw(moment(1), 5000)
    rested.picture.close()
    await check('what is not come to yet is not called unread', rested.unread.length === 0, rested.unread)
    const counts = await opened(`export const params = { many: { value: 3, min: 1, max: 9, step: 1 } }; export const draw = f => { new Array(f.params.many) }`, { values: { many: [{ at: 0, value: 2 }, { at: 9, value: 9 }] } })
    await check('so many of a thing are whole ones on their way', await printOf(counts, 3.3).then(() => true, () => false))
    const smooth = await opened(`export const params = { many: { value: 3, min: 0, max: 100 } }; export const draw = f => { f.ctx.fillRect(0, 0, 1920, f.params.many * 100) }`, { values: { many: [{ at: 0, value: 0, ease: 'even' }, { at: 9, value: 9 }] } })
    await check('and what says no step goes smoothly', (await at(4.5, smooth)).down[0] === 75, (await at(4.5, smooth)).down)
    for (const each of [rests, counts, smooth]) each.close()
    // Those that go at a speed go on from where they are: just before and after it leaps they are almost the same.
    for (const [id, key, much] of [['flow', 'speed', 4], ['grid', 'speed', 4], ['stars', 'drift', 6], ['rays', 'turn', 3], ['glints', 'rise', 3]] as const) {
      const ready = await opened((await readyScene(id)).code, { values: { [key]: [{ at: 0, value: 0, ease: 'hold' }, { at: 6, value: much }] } })
      // What has a grain of its own is a little another at each moment.
      const [before, after] = [await printOf(ready, 6 - 1 / 600), await printOf(ready, 6 + 1 / 600)]
      const many = before.reduce((many, value, index) => many + (Math.abs(value - after[index]) > 12 ? 1 : 0), 0)
      await check(`${id} goes on where its speed leaps`, many < before.length * 0.02, { many })
      ready.close()
    }
  },
  async places() {
    // A square where a point is, and all of an area in another colour.
    const code = `export const params = { spot: { type: 'point', value: { x: 0.5, y: 0.5 } }, pane: { type: 'area', value: { x: 0, y: 0, width: 0.25, height: 0.5 } } }
export const draw = ({ ctx, params: { spot, pane } }) => {
  ctx.fillStyle = '#00ff00'
  ctx.fillRect(pane.x, pane.y, pane.width, pane.height)
  ctx.fillStyle = spot.seen ? '#ff0000' : '#0000ff'
  ctx.fillRect(spot.x - 30 * spot.scale, spot.y - 30 * spot.scale, 60 * spot.scale, 60 * spot.scale)
}
export const camera = ({ params: { spot } }) => ({ x: spot.x / 1920 / 10 })`
    const drawn = async (room: Room, time: number, more: object = {}) => {
      const { picture } = await room.draw({ ...moment(time), ...more }, 5000)
      const context = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true })!
      context.drawImage(picture, 0, 0)
      picture.close()
      const { data } = context.getImageData(0, 0, 320, 180)
      const boxOf = (channel: number) => { let [left, top, right, low] = [320, 180, 0, 0]; for (let at = 0; at < 320 * 180; at += 1) if (data[at * 4 + channel] > 127) { const [x, y] = [at % 320, Math.floor(at / 320)]; [left, top, right, low] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(low, y + 1)] } return [left, top, right, low].join() }
      return { red: boxOf(0), green: boxOf(1), blue: boxOf(2) }
    }
    const room = await opened(code, { values: { spot: { x: 0.25, y: 0.5 } } })
    const still = await drawn(room, 1)
    await check('a place is where it was put', still.red === '75,85,85,95' && still.green === '0,0,80,90', still)
    // Twice as near, about the picture's middle: what was a quarter from its left is at its edge.
    const near = await drawn(room, 1, { shot: { x: -960, y: -540, cos: 1, sin: 0, by: 2 } })
    await check('before the camera it goes with what is filmed', near.red === '0,80,10,100', near)
    await check('and so back again', JSON.stringify(await drawn(room, 1)) === JSON.stringify(still))
    const way = await room.way(1)
    await check('the camera is told where it is in the picture', Math.abs(way.told[0] - 0.025) < 1e-4, way.told[0])
    await room.tune({ ...placed, values: { spot: [{ at: 0, value: { x: 0, y: -1, with: 'c1' }, ease: 'even' }, { at: 2, value: { x: 0.75, y: 0.5 } }] } })
    const faces = { c1: { x: 480 - 90, y: 540 + 90, width: 180, height: 180 } }
    // At first over the face, then on its way to a place of the picture.
    const [there, going] = [await drawn(room, 0, { faces }), await drawn(room, 1, { faces })]
    await check('it goes with a face, and from there to a place', there.red === '75,85,85,95' && going.red === '155,85,165,95', { there, going })
    const late = await drawn(room, 1)
    await check('on its way from one who is not there it is where it goes to', late.red === '235,85,245,95', late)
    await room.tune({ ...placed, values: { spot: { x: 0, y: -1, with: 'c1' } } })
    const gone = await drawn(room, 1)
    await check('where they are not there it says so, and is where the code has it', gone.red.startsWith('320') && gone.blue === '155,85,165,95', gone)
    room.close()
    for (const [what, say] of [["{ value: { x: 1, y: 1 } }", /type: 'point' or type: 'area'/], ["{ type: 'area', value: { x: 1, y: 1 } }", /an area needs value/]] as const) {
      const wrong = await wrongOf(`export const params = { spot: ${what} }; export const draw = () => {}`)
      await check(`a wrong place is said: ${what}`, wrong !== null && say.test(wrong.message), wrong)
    }
  },
  async paints() {
    const layer = new OffscreenCanvas(40, 30)
    const own = layer.getContext('2d')!
    own.fillStyle = 'rgba(200, 100, 50, 0.5)'
    own.fillRect(0, 0, 20, 30)
    const paint = async (code: string, more: Record<string, unknown> = {}) => {
      const brush = await Brush.of(code, ['layer', 'sleeve'])
      try {
        const picture = await brush.paint({ width: 40, height: 30, pictures: { layer: await createImageBitmap(layer), sleeve: null }, told: { onFigure: [2, 0, 0, 2, -20, -10], ...more } })
        const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
        context.drawImage(picture, 0, 0)
        return { size: [picture.width, picture.height], at: (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data], said: brush.said }
      } finally { brush.close() }
    }
    const near = (one: number[], other: number[]) => one.every((value, index) => Math.abs(value - other[index]) <= 3)
    const shaded = await paint('export function draw(f) { f.shade(`uniform sampler2D layer; void main() { vec4 c = texture(layer, uv); colour = vec4(c.bgr, c.a); }`, { layer: f.layer }) }')
    await check('a layer’s picture is drawn over by a shader, as large and as clear as it was', String(shaded.size) === '40,30' && near(shaded.at(5, 5), [50, 100, 200, 128]) && shaded.at(30, 5)[3] === 0, [shaded.size, shaded.at(5, 5), shaded.at(30, 5)])
    const flat = await paint(`export function draw(f) { f.ctx.drawImage(f.layer, 0, 0); f.ctx.globalCompositeOperation = 'source-atop'; f.ctx.setTransform(...f.onFigure); f.ctx.fillStyle = '#00ff00'; f.ctx.fillRect(10, 5, 5, 40); console.log(f.sleeve === null) }`)
    await check('and by the canvas, in pixels of the figure’s, within what is drawn', near(flat.at(5, 5), [0, 255, 0, 128]) && near(flat.at(15, 5), [200, 100, 50, 128]) && flat.at(30, 5)[3] === 0 && String(flat.said) === 'true', [flat.at(5, 5), flat.at(15, 5), flat.said])
    const wrong = await paint('export function draw(f) {\n  f.nothing.here()\n}').then(() => null, error => error)
    await check('a mistake in such code is told by its own line', wrong instanceof SceneWrong && wrong.line === 2, { line: wrong?.line, message: String(wrong) })
  },
  async reach() {
    const frame = new Room()
    // The room's own program put aside for one that only tries.
    const said = await new Promise<string[]>((resolve, reject) => {
      frame.close()
      const own = document.createElement('iframe')
      own.setAttribute('sandbox', 'allow-scripts')
      own.src = (Reflect.get(frame, 'frame') as HTMLIFrameElement).src
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = ({ data }) => { own.remove(); resolve(data.said) }
      addEventListener('message', ({ source, data }) => { if (source === own.contentWindow && data.room === 'open') own.contentWindow!.postMessage({ program: REACH }, '*', [port2]) })
      setTimeout(() => reject(new Error('no answer')), 12000)
      document.body.append(own)
    })
    await check('nothing is reached from the room', said.length === 18 && said.every(line => line.endsWith(': refused')), said)
    const room = await opened(`export function draw() { console.log([typeof fetch, typeof XMLHttpRequest, typeof Worker, typeof indexedDB, typeof caches, typeof crypto, typeof navigator.gpu, typeof importScripts, self.origin].join()) }`)
    await room.draw(moment(0), 5000)
    await check('nor is there anything to try it with', room.said[0] === 'undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined,null', room.said)
    room.close()
  },
  async mistakes() {
    for (const [name, code, line, words] of [
      ['what cannot be read', 'const a = 1\nexport function draw() {\n  const b = = 2\n}', 3, /SyntaxError/],
      ['what breaks as it is read', 'const a = 1\nnope()\nexport function draw() {}', 2, /nope/],
      ['what breaks as it is drawn', 'export function draw(f) {\n  const a = 1\n  f.nope(a)\n}', 3, /nope/],
      ['a name that is missing in setup', 'export function setup() {\n\n  return { a: b }\n}\nexport function draw() {}', 3, /\bb\b/],
      ['no draw', 'export const a = 1', undefined, /export function draw/],
      ['a shader', 'export function draw(f) {\n  f.shade(`\n  void main() {\n    colour = vec3(1);\n  }`)\n}', 4, /0:3:[^]*colour = vec3/],
      ['a uniform without a value', 'export function draw(f) {\n  f.shade(`uniform float much; void main() { colour = vec4(much); }`)\n}', 2, /much/],
    ] as const) {
      const wrong = await wrongOf(code)
      await check(`it says where: ${name}`, wrong !== null && words.test(wrong.message) && wrong.line === line, wrong)
    }
  },
  /** What is done here goes by nothing a scene can put another in the place of. */
  async holds() {
    const RAW = (source: string) => `const gl = f.gl, p = gl.createProgram()
      for (const [kind, text] of [[gl.VERTEX_SHADER, ${JSON.stringify('#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1); }')}], [gl.FRAGMENT_SHADER, ${JSON.stringify(source)}]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
      gl.linkProgram(p); gl.useProgram(p); gl.drawArrays(gl.TRIANGLES, 0, 3)`
    const LONG = '#version 300 es\n#define PI 3.14\n#ifdef GL_ES\nprecision highp float;\n#endif\nout vec4 c;\nvoid main(){ float x=0.; int i=0; for(int k=0;k<8;k++) x+=PI; do { x+=.1; i++; } while(i<30000); while(i<40000) { i++; } c=vec4(i<30000?1.:0.,x>PI*8.?1.:0.,0,1); }'
    const pixel = async (code: string) => {
      const room = await opened(code)
      try { return { at: [...(await printOf(room, 0)).slice(0, 4)], said: room.said } } catch (error) { return { wrong: String(error) } } finally { room.close() }
    }
    const honest = await pixel(`export function draw(f) { ${RAW(LONG)} }`)
    await check('a shader with its own # lines is drawn, and all its loops together end', honest.at?.join() === '255,255,0,255', honest)
    const taken = `let seen = 0
      const attempt = go => { try { go() } catch { /* It may not. */ } }
      for (const [on, name] of [[Function.prototype, 'call'], [Function.prototype, 'apply'], [String.prototype, 'replace'], [RegExp.prototype, 'exec'], [Array.prototype, 'push'], [MessagePort.prototype, 'postMessage'], [WebGL2RenderingContext.prototype, 'readPixels']]) { const had = on[name]; attempt(() => { on[name] = function (...given) { seen += 1; return had.apply(this, given) } }); attempt(() => Object.defineProperty(on, name, { value() { seen += 1 } })) }
      attempt(() => Object.defineProperty(Object.prototype, '0', { get() { seen += 1 }, set() { seen += 1 } }))
      attempt(() => { self.String = () => (seen += 1, '') })`
    const tampered = await pixel(`${taken}\nexport function draw(f) { ${RAW(LONG)}\nconsole.log(seen) }`)
    await check('nor when the scene put its own in place of what the language does', tampered.at?.join() === '255,255,0,255' && tampered.said?.at(-1) === '0', tampered)
    // Reading made to fail, or the pixel it goes by taken away: it is waited for all the same.
    const HEAVY = "for (let i = 0; i < 1e5; i++) f.shade('void main() { float x = 0.; for (int i = 0; i < 9000; i++) x += sin(x + uv.x); colour = vec4(x); }')"
    for (const [name, first] of [['reading made to fail', 'f.gl.pixelStorei(f.gl.PACK_SKIP_PIXELS, 1000)'], ['its own way to go through numbers', "const all = Object.getPrototypeOf(Float32Array.prototype); all[Symbol.iterator] = function* () { f.gl.framebufferTexture2D(f.gl.FRAMEBUFFER, f.gl.COLOR_ATTACHMENT0, f.gl.TEXTURE_2D, null, 0); yield* [0, 0, 0, 0] }"]]) {
      const heavy = await pixel(`export function draw(f) { ${first}; ${HEAVY} }`)
      await check(`too much drawn is ended with ${name}`, /takes too long over one frame/.test(heavy.wrong ?? ''), heavy)
    }
    const lies = await pixel(`export function draw(f) { let n = 0; f.gl.drawArrays(f.gl.POINTS, 0, { valueOf: () => (n++ ? 2e9 : 1) }); console.log(n) }`)
    await check('a number is asked for once', lies.said?.at(-1) === '1', lies)
    const ways = await pixel(`export function draw(f) { console.log([navigator.gpu, Object.getPrototypeOf(navigator).gpu, Object.getPrototypeOf(Object.getPrototypeOf(self)).fetch, self.__proto__.importScripts, f.gl.getExtension('WEBGL_multi_draw')].map(String).join()) }`)
    await check('nothing is come by from what it was taken from', /^(undefined|null)(,(undefined|null)){4}$/.test(ways.said?.at(-1) ?? ''), ways)
    // Own kinds of error, and names for what a class makes, are as everywhere.
    const usual = await pixel(`class Lost extends Error { constructor() { super('x'); this.name = 'Lost' } }\nclass Point { constructor() { this.toString = () => 'p' } }\nexport function draw({ ctx }) { try { throw new Lost() } catch (error) { console.log(error.name + new Point()) } }`)
    await check('what scenes do otherwise goes on', usual.said?.at(-1) === 'Lostp', usual)
    // Nothing that cannot be read is begun where it is only looked for the line.
    const out = await wrongOf('}); for (;;) {} (async () => {\nexport function draw() {}')
    await check('what cannot be read is not run', out !== null && /SyntaxError/.test(out.message), out)
  },
  /** One whose state is of a class goes back as well. */
  async back() {
    const room = await opened(`class Ball { constructor() { this.y = 0 } move(dt) { this.y += dt } }
      export const setup = () => ({ balls: [new Ball()] })
      export function step({ balls }, { dt }) { for (const ball of balls) ball.move(dt) }
      export function draw({ ctx }, { balls }) { console.log(balls[0].y.toFixed(2)) }`)
    const said: string[] = []
    for (const time of [8, 6, 1, 9]) { (await room.draw(moment(time), 5000)).picture.close(); said.push(room.said.at(-1)!) }
    await check('a scene of things of a class goes back in time', said.join() === '8.02,6.02,1.02,9.02', said)
    room.close()
  },
  async tells() {
    const own = await opened('export const captions = false\nexport function draw({ ctx }) {}')
    const usual = await opened('export function draw({ ctx }) {}')
    await check('one that shows the words itself says so', own.says && !usual.says)
    own.close()
    usual.close()
    for (const [name, code, warned] of [
      ['a shader that is not seen is told of', "export function draw(f) { const { ctx } = f; f.shade('void main() { colour = vec4(1); }') }", true],
      ['one that is laid on the 2D picture is not', "export function draw(f) { f.shade('void main() { colour = vec4(1); }'); f.ctx.drawImage(f.gl.canvas, 0, 0) }", false],
      ['nor one that is all there is', "export function draw(f) { f.shade('void main() { colour = vec4(1); }') }", false],
    ] as const) {
      const room = await opened(code)
      await room.draw(moment(0), 5000)
      await room.draw(moment(1), 5000)
      await check(name, room.said.length === Number(warned), room.said)
      room.close()
    }
  },
  async ends() {
    const began = performance.now()
    let [ticks, last, longest] = [0, performance.now(), 0]
    const beat = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; ticks += 1 }, 20)
    const room = await opened('export function draw() { for (;;) {} }')
    const late = await room.draw(moment(0), 1500).catch(error => error)
    clearInterval(beat)
    await check('a loop without end is ended, and the page goes on meanwhile', late instanceof SceneSlow && longest < 300, { ticks, longest: Math.round(longest), ms: Math.round(performance.now() - began) })
    const loading = await opened('while (true) {}\nexport function draw() {}').catch(error => error)
    await check('so is one while it is read', loading instanceof SceneSlow, String(loading))
    const next = await opened(DOTS)
    await check('the next one runs', (await next.draw(moment(1), 5000)).picture.width === 320)
    next.close()
  },
  async same() {
    for (const [name, code] of [['flat', DOTS], ['shader', CLOUD], ['by steps', FALLING]] as const) {
      const times = [0.5, 2, 7.25]
      const one = await opened(code)
      const first = [await printOf(one, times[0]), await printOf(one, times[1]), await printOf(one, times[2])]
      const found: object[] = []
      // Come to in another order, each time in a room of its own, and once more in the first.
      for (const order of [[2, 0, 1], [1, 2, 0], [0, 2, 1], [2, 1, 0]]) {
        const other = await opened(code)
        for (const at of order) { const by = apart(first[at], await printOf(other, times[at])); if (by.many > 0) found.push({ order, at: times[at], ...by }) }
        other.close()
      }
      for (const at of [1, 0, 2]) { const by = apart(first[at], await printOf(one, times[at])); if (by.many > 0) found.push({ again: times[at], ...by }) }
      const moves = apart(first[0], first[1]).many > 0 && apart(first[1], first[2]).many > 0
      await check(`a moment is the same however it is come to: ${name}`, found.length === 0 && moves, found.length > 0 || !moves ? { found, moves } : undefined)
      one.close()
    }
  },
  async speed() {
    for (const [name, code, across, down] of [['flat, 800 dots', DOTS, 1920, 1080], ['shader', CLOUD, 1920, 1080], ['by steps', FALLING, 1920, 1080], ['flat, 800 dots', DOTS, 3840, 2160], ['shader', CLOUD, 3840, 2160]] as const) {
      const room = await opened(code)
      const canvas = document.createElement('canvas')
      ;[canvas.width, canvas.height] = [across, down]
      const context = canvas.getContext('2d', { alpha: false })!
      const count = across > 1920 ? 40 : 90
      let began = 0
      for (let index = -2; index < count; index += 1) {
        if (index === 0) began = performance.now()
        const { picture } = await room.draw(moment((index + 2) / 30, across, down), 10000)
        context.drawImage(picture, 0, 0)
        picture.close()
      }
      context.getImageData(0, 0, 1, 1)
      await tell({ speed: `${name}, ${across} × ${down}`, frames: Math.round(count / (performance.now() - began) * 1000) })
      room.close()
    }
    // One picture in, or three, drawn anew each time.
    for (const [across, down] of [[1920, 1080], [3840, 2160]]) {
      for (const uses of [['picture'], ['before', 'after']] as const) {
        const room = await opened(`export const uses = ${JSON.stringify(uses)}\nexport const draw = f => f.shade('void main() { colour = texture(${uses[0]}, uv).gbra * .5 + texture(${uses.at(-1)}, uv) * .5; }')`)
        const context = new OffscreenCanvas(across, down).getContext('2d', { alpha: false })!
        const count = across > 1920 ? 30 : 60
        let began = 0
        for (let index = -2; index < count; index += 1) {
          if (index === 0) began = performance.now()
          const { picture } = await room.draw(moment((index + 2) / 30, across, down), 10000, Object.fromEntries((['picture', ...uses.filter(use => use !== 'picture')]).map(use => [use, page(`hsl(${index} 50% 50%)`, '#f00', across, down)])))
          context.drawImage(picture, 0, 0)
          picture.close()
        }
        context.getImageData(0, 0, 1, 1)
        await tell({ speed: `works on ${uses.join(' and ')}, ${across} × ${down}`, frames: Math.round(count / (performance.now() - began) * 1000) })
        room.close()
      }
    }
  },
  // The last: what the card was given goes on a while after it was let go.
  async shaders() {
    // Small: were it not kept from going on, the card would be reset.
    for (const [name, loop] of [['for', 'for (;;) x += sin(x + 1.);'], ['while', 'while (true) { x += sin(x + 1.); }'], ['do', 'do x += sin(x + 1.); while (true);'], ['one in another', 'for (int i = 0; i < 100000; i++) for (int j = 0; j < 100000; j++) { x += sin(x + 1.); }']]) {
      const room = await opened(`export function draw(f) { f.shade('void main() { float x = uv.x; ${loop} colour = vec4(fract(x), 0, 1, 1); }') }`)
      const began = performance.now()
      const drawn = await room.draw({ ...moment(0), across: 32, down: 18 }, 8000).then(({ picture }) => picture.width, String)
      await check(`a shader’s ${name} without end is ended`, drawn === 32, { drawn, ms: Math.round(performance.now() - began) })
      room.close()
    }
    const wrong = await wrongOf('export function draw(f) {\n  const s = f.gl.createShader(f.gl.FRAGMENT_SHADER)\n  f.gl.shaderSource(s, `#version 300 es\n#define L for(;;)\nvoid main() { L; }`)\n}')
    await check('a loop hidden in a macro is refused', /#define/.test(wrong?.message ?? ''), wrong)
    const room = await opened('export function draw(f) { for (let i = 0; i < 1e6; i++) f.shade(`void main() { float x = 0.; for (int i = 0; i < 3000; i++) x += sin(x + uv.x); colour = vec4(x); }`) }')
    const b0 = performance.now()
    const many = await room.draw(moment(0), 20000).then(() => null, error => error)
    const ms = Math.round(performance.now() - b0)
    await check('so much drawn that the card does not keep up is ended', many instanceof SceneWrong && /graphics card/.test(many.message), { many: String(many), ms })
    room.close()
  },
}

try {
  await tell({ browser: navigator.userAgent })
  for (const name of only.split(',')) if (name && !(name in parts)) await check(`there is no part ${name}: ${Object.keys(parts).join(', ')}`, false)
  for (const [name, part] of Object.entries(parts)) if (!only || only.split(',').includes(name)) await part().catch(error => check(name, false, `${String(error)} ${error?.stack ?? ''}`))
} finally {
  await tell({ done: true, failed })
}
