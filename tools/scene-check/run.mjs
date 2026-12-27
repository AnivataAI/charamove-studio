// `node tools/scene-check/run.mjs [chrome|webkit] [part,part]`: builds the page of checks (page.ts) and opens it in
// Chrome without a window, and on a Mac in the web view the shell uses, with the shell's own policy for the page and
// for the rooms (host.swift). Ends with an error when one of them fails. Each takes under a minute.

import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const wanted = process.argv.slice(2).filter(each => ['chrome', 'webkit'].includes(each))
const only = process.argv.slice(2).filter(each => !['chrome', 'webkit'].includes(each))[0] ?? ''
const work = mkdtempSync(join(tmpdir(), 'scene-check-'))
const site = join(work, 'site')

const page = readFileSync(join(root, 'src/scenes/room.html'), 'utf8').replace(/\r\n?/g, '\n')
const hash = createHash('sha256').update(page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'))).digest('base64')
const policy = readFileSync(join(root, 'src/scenes/policy.txt'), 'utf8').trim().replace('HASH', hash)
const own = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8')).app.security.csp

let failed = 0
function heard(where, line, done) {
  const said = JSON.parse(line)
  if (said.done) return done(said.failed)
  console.log(where, 'FAILED' in said || !('ok' in said) ? JSON.stringify(said) : `ok ${said.ok}`)
}

async function chrome() {
  const program = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync)
  if (!program) return console.log('chrome is not here: not checked')
  let end
  const ended = new Promise(resolve => { end = resolve })
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://x').pathname
    if (path === '/said') {
      let body = ''
      request.on('data', piece => { body += piece }).on('end', () => { response.end(); heard('chrome', body, end) })
      return
    }
    if (path === '/@scene/') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': policy }).end(page)
    try {
      const file = readFileSync(join(site, path))
      response.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/html', 'content-security-policy': own.replace('frame-src', "frame-src 'self'") }).end(file)
    } catch { response.writeHead(404).end() }
  }).listen(0, '127.0.0.1')
  await new Promise(resolve => server.on('listening', resolve))
  const browser = spawn(program, ['--headless=new', '--no-first-run', `--user-data-dir=${join(work, 'chrome')}`, `http://127.0.0.1:${server.address().port}/page.html?only=${only}`], { stdio: 'ignore' })
  const late = setTimeout(() => { console.log('chrome: time is up'); end(1) }, 120000)
  failed += await ended
  clearTimeout(late)
  browser.kill()
  server.close()
}

async function webkit() {
  if (process.platform !== 'darwin') return console.log('webkit is on a Mac only: not checked')
  const program = join(work, 'host')
  execFileSync('swiftc', ['-O', join(root, 'tools/scene-check/host.swift'), '-o', program], { stdio: 'inherit' })
  writeFileSync(join(work, 'room.html'), page)
  const browser = spawn(program, [site, join(work, 'room.html'), own, policy, only], { stdio: ['ignore', 'pipe', 'inherit'] })
  let rest = ''
  failed += await new Promise(resolve => {
    browser.stdout.on('data', piece => {
      const lines = (rest + piece).split('\n')
      rest = lines.pop()
      for (const line of lines) if (line.startsWith('{')) heard('webkit', line, resolve)
        else console.log('webkit', line)
    })
    browser.on('exit', code => resolve(code === 0 ? 0 : 1))
  })
  browser.kill()
}

try {
  await build({ configFile: false, root: join(root, 'tools/scene-check'), base: './', logLevel: 'warn', build: { outDir: site, emptyOutDir: true, target: 'es2024', rolldownOptions: { input: join(root, 'tools/scene-check/page.html') } } })
  // One after the other: how fast they are is measured.
  if (wanted.length === 0 || wanted.includes('chrome')) await chrome()
  if (wanted.length === 0 || wanted.includes('webkit')) await webkit()
} finally {
  await new Promise(resolve => setTimeout(resolve, 300))
  rmSync(work, { recursive: true, force: true })
}
console.log(failed === 0 ? 'all good' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
