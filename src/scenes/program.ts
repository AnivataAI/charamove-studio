// The program a room runs, as one text: its parts put one after another, for it can fetch none. Nothing of it is seen
// from outside it: a scene that runs beside it could else take what it goes by.

import keys from './keys.js?raw'
import places from './places.js?raw'
import runtime from './runtime.js?raw'
import sense from './sense.js?raw'
import shaders from './shaders.js?raw'
import type from './type.js?raw'

export const program = `(() => {\n'use strict'\n${joined([keys, places, sense, shaders, type, runtime])}\n})()`

/** Modules that name only one another, each after those it needs, as one. */
export function joined(parts: readonly string[]): string {
  return parts.map(part => part.replace(/^import .*$/gm, '').replace(/^export (?=const|function|class)/gm, '')).join('\n')
}
