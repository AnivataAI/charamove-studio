// Signs a version's installers for updating from within the app, and writes `latest.json`, which tells the app of them.
//
//   node tools/updates.mjs <folder> [notes.md]
//
// The folder holds that version's installers, as the release workflow makes them; what is written is put beside them,
// and all of it goes into the release. The private key is read from TAURI_SIGNING_PRIVATE_KEY, or on a Mac from the
// keychain, and is neither printed nor written anywhere.

import { execFileSync } from 'node:child_process'
import { createHash, createPublicKey, verify } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Which systems an installer is for, by how its name ends. The first of its kind is also for an app that does not say how it was installed. */
const KINDS = [
  [/aarch64\.app\.tar\.gz$/, ['darwin-aarch64']],
  [/(x64|x86_64)\.app\.tar\.gz$/, ['darwin-x86_64']],
  [/x64-setup\.exe$/, ['windows-x86_64-nsis', 'windows-x86_64']],
  [/x64[^/]*\.msi$/, ['windows-x86_64-msi']],
  [/amd64\.AppImage$/, ['linux-x86_64-appimage', 'linux-x86_64']],
  [/amd64\.deb$/, ['linux-x86_64-deb']],
  [/x86_64\.rpm$/, ['linux-x86_64-rpm']],
]

export const systemsOf = name => KINDS.find(([ending]) => ending.test(name))?.[1] ?? []

/** What tells the app of version `version`; `signed`: each installer's name and signature. */
export function latest(version, notes, repository, signed) {
  const platforms = {}
  for (const { name, signature } of signed) {
    for (const system of systemsOf(name)) {
      if (platforms[system]) throw new Error(`Two installers for ${system}: ${name} is one`)
      platforms[system] = { url: `${repository}/releases/download/v${version}/${encodeURIComponent(name.replaceAll(' ', '.'))}`, signature }
    }
  }
  if (Object.keys(platforms).length === 0) throw new Error('No installer there is one the app updates from')
  return { version, notes, pub_date: new Date().toISOString(), platforms }
}

/**
 * Whether `signature`, as it goes into `latest.json`, is of `bytes` and of version `version`, by the key whose public half
 * is `pubkey`, as the app has it: with any other, the app would take no update.
 */
export function isSigned(pubkey, signature, bytes, version) {
  const lines = text => Buffer.from(text, 'base64').toString('utf8').split('\n').map(line => line.trim())
  const key = Buffer.from(lines(pubkey)[1] ?? '', 'base64')
  const [, signed, comment = '', whole = ''] = lines(signature)
  const own = Buffer.from(signed ?? '', 'base64')
  // Two letters for the kind, eight bytes that name the key, then the key or the signature.
  if (key.length !== 42 || own.length !== 74 || own.toString('latin1', 0, 2) !== 'ED' || !own.subarray(2, 10).equals(key.subarray(2, 10))) return false
  const by = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: key.subarray(10).toString('base64url') }, format: 'jwk' })
  const told = comment.replace(/^trusted comment: /, '')
  return verify(null, createHash('blake2b512').update(bytes).digest(), by, own.subarray(10))
    && verify(null, Buffer.concat([own.subarray(10), Buffer.from(told)]), by, Buffer.from(whole, 'base64'))
    && told.split('\t').includes(`version:${version}`)
}

function main([folder, notes]) {
  if (!folder) throw new Error('Usage: node tools/updates.mjs <folder> [notes.md]')
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { version, plugins } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  const repository = plugins.updater.endpoints[0].split('/releases/')[0]
  const key = process.env.TAURI_SIGNING_PRIVATE_KEY || execFileSync('security', ['find-generic-password', '-s', 'Charamove Studio updates', '-w'], { encoding: 'utf8' }).trim()
  const env = { ...process.env, TAURI_SIGNING_PRIVATE_KEY: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? '' }
  const signed = readdirSync(folder).filter(name => systemsOf(name).length > 0).map(name => {
    if (!name.includes(version) && !name.endsWith('.app.tar.gz')) throw new Error(`${name} is not of version ${version}`)
    const file = resolve(folder, name)
    execFileSync(process.execPath, [join(root, 'node_modules/@tauri-apps/cli/tauri.js'), 'signer', 'sign', '--app-version', version, file], { env, stdio: ['ignore', 'ignore', 'inherit'] })
    const signature = readFileSync(`${file}.sig`, 'utf8').trim()
    if (!isSigned(plugins.updater.pubkey, signature, readFileSync(file), version)) throw new Error(`${name} was not signed with the key the app updates by`)
    return { name: basename(file), signature }
  })
  const told = latest(version, notes ? readFileSync(notes, 'utf8').trim() : '', repository, signed)
  writeFileSync(join(folder, 'latest.json'), `${JSON.stringify(told, null, 2)}\n`)
  console.log(`${version}: ${Object.keys(told.platforms).join(', ')}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)) } catch (error) {
    // Not the error itself: what a failed command was given would be printed with it.
    console.error(error instanceof Error ? error.message.split('\n')[0] : 'It could not be done')
    process.exit(1)
  }
}
