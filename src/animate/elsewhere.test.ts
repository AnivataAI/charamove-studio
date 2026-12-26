import assert from 'node:assert/strict'
import { test } from 'node:test'
import { staysHere } from './elsewhere.ts'

test('nothing is asked of any place but its own', async () => {
  const asked: string[] = []
  class Requests { open(_method: string, url: string) { asked.push(url) } }
  const scope = {
    location: { href: 'tauri://localhost/assets/face.worker.js' },
    fetch: async (input: RequestInfo | URL) => { asked.push(input instanceof Request ? input.url : String(input)); return new Response('') },
    XMLHttpRequest: Requests,
    WebSocket: class {},
    navigator: { sendBeacon: (url: string) => { asked.push(url); return true } },
  }
  staysHere(scope as never)
  await scope.fetch('/assets/model.task')
  await scope.fetch(new URL('blob:tauri://localhost/1'))
  new Requests().open('GET', 'tauri://localhost/assets/a.wasm')
  assert.deepEqual(asked.splice(0), ['/assets/model.task', 'blob:tauri://localhost/1', 'tauri://localhost/assets/a.wasm'])
  for (const url of ['https://odml.pa.googleapis.com/v1/log', '//odml.pa.googleapis.com/v1/log', 'http://localhost/', 'http://127.0.0.1:80/', 'tauri://other/', new Request('https://a.example/', { method: 'POST' })]) await assert.rejects(scope.fetch(url), /refused/)
  assert.throws(() => new Requests().open('POST', 'https://odml.pa.googleapis.com/v1/log'), /refused/)
  assert.equal(scope.navigator.sendBeacon('https://a.example/'), false)
  assert.throws(() => new scope.WebSocket(), /refused/)
  assert.deepEqual(asked, [])
})
