// Writes public/licences.txt: the licences of everything the app is built with, as shown in Settings → About.
// Run it after a dependency changes: node tools/licences.mjs

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const NAMED = /^(licen[cs]e|copying|notice|copyright|unlicense|third-party-notices)([-_.].*)?$/i
const textsIn = folder => readdirSync(folder, { withFileTypes: true })
  .filter(entry => entry.isFile() && NAMED.test(entry.name))
  .map(entry => readFileSync(join(folder, entry.name), 'utf8').replace(/\r\n?/g, '\n').trim())
  .sort()

/** By what is written, the parts it is of. */
const found = new Map()
const without = []
const add = (name, licence, texts, source) => {
  // This licence also asks that it be said where the source is.
  const part = /MPL/.test(licence ?? '') && source ? `${name} (${source})` : name
  if (texts.length === 0) return void without.push(`${name}: ${licence ?? '?'}, ${source ?? 'no address'}`)
  for (const text of texts) found.set(text, [...(found.get(text) ?? []), part])
}

/** For parts packed without their licence: it as it is in their repository, kept in tools/licences. */
const KEPT = join(root, 'tools/licences')
const keptOf = repository => {
  const place = repository && /github\.com\/([^/]+)\/([^/#]+?)(\.git)?(\/|#|$)/.exec(repository)
  if (!place) return []
  // (By its earlier name in what was made before it had this one.)
  if (['charamove-player', 'myriad-figure-player'].includes(place[2])) return textsIn(join(root, 'player'))
  return readdirSync(KEPT).filter(name => name.startsWith(`${place[1]}--${place[2]}--`)).sort().map(name => readFileSync(join(KEPT, name), 'utf8').replace(/\r\n?/g, '\n').trim())
}

// The page: what is needed when it runs, and what those need.
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages
for (const [path, { version, dev, license }] of Object.entries(lock)) {
  const name = path.replace(/^.*node_modules\//, '')
  // (Types are gone once it is built.)
  if (path === '' || dev || name.startsWith('@types/')) continue
  const { repository } = JSON.parse(readFileSync(join(root, path, 'package.json'), 'utf8'))
  // (MediaPipe's package does not say where it is from.)
  const source = name.startsWith('@mediapipe/') ? 'https://github.com/google-ai-edge/mediapipe' : (repository?.url ?? repository)?.replace(/^git\+/, '')
  const texts = textsIn(join(root, path))
  add(`${name} ${version}`, license, texts.length > 0 ? texts : keptOf(source), source)
}

// The program: every crate that goes into it on any computer it is made for, not those of its tests or that only build it.
const TARGETS = ['aarch64-apple-darwin', 'x86_64-apple-darwin', 'x86_64-pc-windows-msvc', 'x86_64-unknown-linux-gnu']
const crates = new Map()
for (const target of TARGETS) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--offline', '--locked', '--filter-platform', target], { cwd: join(root, 'src-tauri'), maxBuffer: 1 << 28 }))
  const packages = new Map(meta.packages.map(each => [each.id, each]))
  const nodes = new Map(meta.resolve.nodes.map(each => [each.id, each]))
  const wanted = new Set()
  const follow = id => {
    if (wanted.has(id)) return
    wanted.add(id)
    for (const { pkg, dep_kinds } of nodes.get(id).deps) if (dep_kinds.some(({ kind }) => kind === null)) follow(pkg)
  }
  follow(meta.resolve.root)
  wanted.delete(meta.resolve.root)
  for (const id of wanted) crates.set(id, packages.get(id))
}
// This one is worded the same for all.
const MPL = 'MPL-2.0'
const plain = []
for (const { name, version, license, repository, manifest_path } of crates.values()) {
  const folder = dirname(manifest_path)
  const packed = [folder, join(folder, 'LICENSES')].filter(existsSync).flatMap(textsIn)
  const texts = packed.length > 0 ? packed : keptOf(repository ?? (name === 'libappindicator-sys' ? 'https://github.com/tauri-apps/libappindicator-rs' : null))
  if (texts.length === 0 && license === MPL) plain.push([`${name} ${version}`, repository])
  else add(`${name} ${version}`, license, texts, repository)
}
const mpl = [...found.keys()].find(text => /^Mozilla Public License Version 2\.0/.test(text))
for (const [name, source] of plain) add(name, MPL, mpl ? [mpl] : [], source)

// What is here by itself.
add('Anivata Sans', 'OFL-1.1', [readFileSync(join(root, 'public/fonts/OFL.txt'), 'utf8').trim()])
add(`JIZURA ${readFileSync(join(root, 'vendor/jizura/VERSION'), 'utf8').trim()}`, 'MIT', [readFileSync(join(root, 'vendor/jizura/LICENSE'), 'utf8').replace(/\r\n?/g, '\n').trim()])
add('MediaPipe Face Landmarker (vendor/mediapipe)', 'Apache-2.0', [readFileSync(join(root, 'vendor/mediapipe/LICENSE'), 'utf8').replace(/\r\n?/g, '\n').trim()])
add('Lucide icons', 'ISC', [/\/\*!\n([\s\S]*?)\*\//.exec(readFileSync(join(root, 'src/Icon.tsx'), 'utf8'))[1].replace(/^ \* ?/gm, '').trim()])
add('Myriad Figure Player', 'see its repository', textsIn(join(root, 'player')))

if (without.length > 0) {
  console.error(`No licence text for:\n${without.sort().join('\n')}\nPut it in tools/licences as <owner>--<repository>--<file>.`)
  process.exit(1)
}
const line = '='.repeat(60)
const out = [...found].map(([text, names]) => ({ names: [...new Set(names)].sort(), text })).sort((a, b) => a.names[0].localeCompare(b.names[0], 'en', { sensitivity: 'base' }))
const own = 'Charamove Studio is free software under the GNU Affero General Public License, version 3 (AGPL-3.0-only), and comes with no warranty.\nSource and licence: https://github.com/Myriad-You/charamove-studio\n\nIt includes the work of others below, each under its own licence.\n\n\n'
writeFileSync(join(root, 'public/licences.txt'), own + out.map(({ names, text }) => `${names.join(', ')}\n${line}\n${text}\n`).join('\n\n'))
console.log(`${crates.size} crates, ${out.length} texts`)
