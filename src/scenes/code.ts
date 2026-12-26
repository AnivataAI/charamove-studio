// A scene's code as something short, to tell one from another by.

import type { Scene } from '../animate/document.ts'

export const hashOf = (code: string) => {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (let index = 0; index < code.length; index += 1) [a, b] = [Math.imul(a ^ code.charCodeAt(index), 2654435761), Math.imul(b ^ code.charCodeAt(index), 1597334677)]
  return ((a ^ b >>> 15) >>> 0).toString(36) + ((b ^ a >>> 13) >>> 0).toString(36)
}

const hashes = new WeakMap<Scene, string>()
/** That of `scene`'s code. */
export function codeOf(scene: Scene): string {
  let hash = hashes.get(scene)
  if (!hash) hashes.set(scene, hash = hashOf(scene.code))
  return hash
}
