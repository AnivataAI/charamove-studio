import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The player is built from its source (the `player` submodule, pinned to a commit): the studio
// previews with the very code it edits for, ahead of any release of it.
const player = (entry: string) => fileURLToPath(new URL(`./player/src/${entry}.ts`, import.meta.url))

/** Which version of a player is built in, as its own package says. */
const versionIn = (folder: string): string => JSON.parse(readFileSync(new URL(`./${folder}/package.json`, import.meta.url), 'utf8')).version

/** Serves STUDIO_DEV_PACKAGES (and its `images/<hash>.png`) to the page's dev host (src/devHost.ts) under `npm run dev`. */
function devPackages(): Plugin {
  const root = process.env.STUDIO_DEV_PACKAGES
  return {
    name: 'studio-dev-packages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/@studio-dev-packages', (request, response, next) => {
        if (!root) return next()
        const path = decodeURIComponent((request.url ?? '/').split('?')[0])
        if (path === '/index.json') {
          const names = readdirSync(root).filter(name => existsSync(join(root, name, 'manifest.json')))
          response.setHeader('content-type', 'application/json')
          response.end(JSON.stringify(names))
          return
        }
        const [, name, file] = path.split('/')
        // Pictures for added pieces, by hash, as the library keeps them.
        if (name === 'images' && /^[0-9a-f]{64}\.png$/.test(file ?? '')) {
          response.setHeader('content-type', 'image/png')
          createReadStream(join(root, 'images', file)).on('error', () => next()).pipe(response)
          return
        }
        if (!name || name.includes('..') || (file !== 'manifest.json' && file !== 'atlas.png')) return next()
        response.setHeader('content-type', file === 'atlas.png' ? 'image/png' : 'application/json')
        createReadStream(join(root, name, file)).on('error', () => next()).pipe(response)
      })
    },
  }
}

/** Serves the room that scenes run in (src/scenes/room.html) under `npm run dev`, with the policy the shell gives it (src-tauri/src/scenes.rs). */
function devRoom(): Plugin {
  return {
    name: 'studio-dev-room',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/@scene/', (_, response) => {
        const page = readFileSync(new URL('./src/scenes/room.html', import.meta.url), 'utf8').replace(/\r\n?/g, '\n')
        const hash = createHash('sha256').update(page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'))).digest('base64')
        response.setHeader('content-type', 'text/html; charset=utf-8')
        response.setHeader('content-security-policy', readFileSync(new URL('./src/scenes/policy.txt', import.meta.url), 'utf8').trim().replace('HASH', hash))
        response.end(page)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devPackages(), devRoom()],
  clearScreen: false,
  define: {
    PLAYER_VERSIONS: JSON.stringify({ ours: versionIn('player'), livliv: versionIn('node_modules/@livliv-dev/player'), catchlight: versionIn('node_modules/@catchlight/player') }),
  },
  resolve: {
    alias: [
      { find: /^@myriad-you\/figure-player\/contract$/, replacement: player('contract') },
      { find: /^@myriad-you\/figure-player\/workbench$/, replacement: player('workbench') },
      { find: /^@myriad-you\/figure-player\/internals$/, replacement: player('internals') },
      { find: /^@myriad-you\/figure-player$/, replacement: player('index') },
    ],
  },
  // It finds its .wasm beside it.
  optimizeDeps: { exclude: ['@catchlight/player'] },
  server: { port: 5310, strictPort: true },
  build: { target: 'es2024' },
  worker: { format: 'es' },
})
