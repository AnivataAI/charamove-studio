// Checks the rooms that scenes run in, in a real browser: what they cannot reach, that what never ends is ended, where a
// mistake is, that a moment is always the same, and how fast it goes. Run by run.mjs.

import { Room, SceneSlow, SceneWrong, type Placed } from '../../src/scenes/room.ts'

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

const EMPTY = { beats: [], bars: [], inBar: 4, each: 0.5, rate: 60, loud: new Uint8Array(2), bands: new Uint8Array(32), voice: new Uint8Array(2), lines: [] }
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

const parts: Record<string, () => Promise<void>> = {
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
    const many = await room.draw(moment(0), 20000).then(() => null, error => error)
    await check('so much drawn that the card does not keep up is ended', many instanceof SceneWrong && /graphics card/.test(many.message), String(many))
    room.close()
  },
}

try {
  await tell({ browser: navigator.userAgent })
  for (const [name, part] of Object.entries(parts)) if (!only || only.split(',').includes(name)) await part().catch(error => check(name, false, `${String(error)} ${error?.stack ?? ''}`))
} finally {
  await tell({ done: true, failed })
}
