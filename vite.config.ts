import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The player is built from its source (the `player` submodule, pinned to a commit): the studio
// previews with the very code it edits for, ahead of any release of it.
const player = (entry: string) => fileURLToPath(new URL(`./player/src/${entry}.ts`, import.meta.url))

/** Serves STUDIO_DEV_PACKAGES to the page's dev host (src/devHost.ts) under `npm run dev`. */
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
        if (!name || name.includes('..') || (file !== 'manifest.json' && file !== 'atlas.png')) return next()
        response.setHeader('content-type', file === 'atlas.png' ? 'image/png' : 'application/json')
        createReadStream(join(root, name, file)).on('error', () => next()).pipe(response)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devPackages()],
  clearScreen: false,
  resolve: {
    alias: [
      { find: /^@myriad-you\/figure-player\/workbench$/, replacement: player('workbench') },
      { find: /^@myriad-you\/figure-player\/internals$/, replacement: player('internals') },
      { find: /^@myriad-you\/figure-player$/, replacement: player('index') },
    ],
  },
  server: { port: 5310, strictPort: true },
  build: { target: 'es2024' },
})
