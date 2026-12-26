// For the page's tests: finds the player from its source, as vite does for the page, and the
// player's own files, which name one another without an ending. `?raw` gives a file as its text, as vite does.

import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

const PLAYER = /^@myriad-you\/figure-player(?:\/(\w+))?$/

const SOURCE = new URL('player/src/', import.meta.url).href

registerHooks({
  resolve(name, context, next) {
    const player = PLAYER.exec(name)
    if (player) return next(new URL(`player/src/${player[1] ?? 'index'}.ts`, import.meta.url).href, context)
    const within = name.startsWith('.') && !/\.\w+$/.test(name) && context.parentURL?.startsWith(SOURCE)
    return next(within ? `${name}.ts` : name, context)
  },
  load(url, context, next) {
    if (!url.endsWith('?raw')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))}` }
  },
})
