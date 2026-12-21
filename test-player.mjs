// For the page's tests: finds the player from its source, as vite does for the page, and the
// player's own files, which name one another without an ending.

import { registerHooks } from 'node:module'

const PLAYER = /^@myriad-you\/figure-player(?:\/(\w+))?$/

registerHooks({
  resolve(name, context, next) {
    const player = PLAYER.exec(name)
    if (player) return next(new URL(`player/src/${player[1] ?? 'index'}.ts`, import.meta.url).href, context)
    if (!name.startsWith('.') || /\.\w+$/.test(name)) return next(name, context)
    return next(`${name}.ts`, context)
  },
})
