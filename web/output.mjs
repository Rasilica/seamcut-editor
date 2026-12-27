import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const marker = '.seamcut-build.json'

function manifest(root, kind) {
  function record(relative) {
    const file = join(root, relative)
    const stat = lstatSync(file)
    if (stat.isFile()) return createHash('sha256').update(readFileSync(file)).digest('hex')
    if (!stat.isDirectory()) throw new Error('Unexpected build entry: ' + file)
    return readdirSync(file).sort().filter(name => relative || name !== marker)
      .map(name => [name, record(join(relative, name))])
  }
  return JSON.stringify({ kind, contents: record('') })
}

function replaceable(folder, kind) {
  const stat = lstatSync(folder, { throwIfNoEntry: false })
  if (!stat) return false
  if (stat.isDirectory()) {
    if (!readdirSync(folder).length) return true
    const stamp = join(folder, marker)
    if (lstatSync(stamp, { throwIfNoEntry: false })?.isFile() &&
        readFileSync(stamp, 'utf8') === manifest(folder, kind)) return true
  }
  throw new Error('Use an empty folder or an unchanged ' + kind + ' build. Preserved ' + folder)
}

export async function generate(destination, kind, make) {
  const folder = resolve(destination)
  replaceable(folder, kind)
  mkdirSync(dirname(folder), { recursive: true })
  const work = mkdtempSync(join(dirname(folder), '.seamcut-'))
  const next = join(work, 'next')
  const old = join(work, 'previous')
  try {
    mkdirSync(next)
    await make(next)
    writeFileSync(join(next, marker), manifest(next, kind), { flag: 'wx' })
    if (replaceable(folder, kind)) renameSync(folder, old)
    try {
      renameSync(next, folder)
    } catch (error) {
      if (existsSync(old) && !existsSync(folder)) renameSync(old, folder)
      throw error
    }
    rmSync(old, { recursive: true, force: true })
  } finally {
    if (!existsSync(old)) rmSync(work, { recursive: true, force: true })
  }
}
