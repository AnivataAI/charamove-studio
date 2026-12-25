// Writes public/licences.txt: the licences of everything the Mac app is built with, as shown in Settings → About.
// Run it after a dependency changes: node tools/licences.mjs

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const NAMED = /^(licen[cs]e|copying|notice|copyright|unlicense)([-_.].*)?$/i
const textsIn = folder => readdirSync(folder, { withFileTypes: true })
  .filter(entry => entry.isFile() && NAMED.test(entry.name))
  .map(entry => readFileSync(join(folder, entry.name), 'utf8').replace(/\r\n?/g, '\n').trim())
  .sort()

/** By what is written, the parts it is of. */
const found = new Map()
const without = []
const add = (name, licence, texts) => {
  if (texts.length === 0) return void without.push(`${name}: ${licence ?? '?'}`)
  for (const text of texts) found.set(text, [...(found.get(text) ?? []), name])
}

// The page: what is needed when it runs, and what those need.
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages
for (const [path, { version, dev, license }] of Object.entries(lock)) {
  if (path === '' || dev) continue
  add(`${path.replace(/^.*node_modules\//, '')} ${version}`, license, existsSync(join(root, path)) ? textsIn(join(root, path)) : [])
}

// The program: every crate that goes into it, not those of its tests or that only build it.
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--offline', '--locked', '--filter-platform', 'aarch64-apple-darwin'], { cwd: join(root, 'src-tauri'), maxBuffer: 1 << 28 }))
const crates = new Map(meta.packages.map(each => [each.id, each]))
const nodes = new Map(meta.resolve.nodes.map(each => [each.id, each]))
const wanted = new Set()
const follow = id => {
  if (wanted.has(id)) return
  wanted.add(id)
  for (const { pkg, dep_kinds } of nodes.get(id).deps) if (dep_kinds.some(({ kind }) => kind === null)) follow(pkg)
}
follow(meta.resolve.root)
wanted.delete(meta.resolve.root)
for (const id of wanted) {
  const { name, version, license, manifest_path } = crates.get(id)
  const folder = dirname(manifest_path)
  add(`${name} ${version}`, license, [folder, join(folder, 'LICENSES')].filter(existsSync).flatMap(textsIn))
}

// What is here by itself.
add('Anivata Sans', 'OFL-1.1', [readFileSync(join(root, 'public/fonts/OFL.txt'), 'utf8').trim()])
add('Lucide icons', 'ISC', [/\/\*!\n([\s\S]*?)\*\//.exec(readFileSync(join(root, 'src/Icon.tsx'), 'utf8'))[1].replace(/^ \* ?/gm, '').trim()])
add('Myriad Figure Player', 'see its repository', textsIn(join(root, 'player')))

const line = '='.repeat(60)
const out = [...found].map(([text, names]) => ({ names: [...new Set(names)].sort(), text })).sort((a, b) => a.names[0].localeCompare(b.names[0], 'en', { sensitivity: 'base' }))
writeFileSync(join(root, 'public/licences.txt'), [
  ...out.map(({ names, text }) => `${names.join(', ')}\n${line}\n${text}\n`),
  ...(without.length > 0 ? [`Licences named without their text\n${line}\n${without.sort().join('\n')}\n`] : []),
].join('\n\n'))
console.log(`${wanted.size} crates, ${out.length} texts, ${without.length} without a text`)
