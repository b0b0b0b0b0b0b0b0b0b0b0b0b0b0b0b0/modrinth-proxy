import { promises as fs } from 'fs'
import path from 'path'

const DIR = path.join(process.cwd(), 'data', 'modrinth-big-cache')
const NEXT_CACHE_LIMIT = 1.4 * 1024 * 1024
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const MEMORY_SLOTS = 12

const memory = (globalThis.__bigResponseMemory ??= new Map())

function safePart(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120)
}

function fileFor(group, stamp) {
  return path.join(DIR, `${safePart(group)}__${safePart(stamp)}.json`)
}

function remember(key, data) {
  memory.delete(key)
  if (memory.size >= MEMORY_SLOTS) memory.delete(memory.keys().next().value)
  memory.set(key, data)
}

export async function readBigResponse(group, stamp) {
  if (!group || !stamp) return null
  const file = fileFor(group, stamp)
  if (memory.has(file)) {
    const data = memory.get(file)
    remember(file, data)
    return data
  }
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'))
    remember(file, data)
    return data
  } catch {
    return null
  }
}

export async function readNewestBigResponse(group) {
  if (!group) return null
  const prefix = `${safePart(group)}__`
  try {
    const names = (await fs.readdir(DIR)).filter((name) => name.startsWith(prefix))
    let newest = null
    for (const name of names) {
      const stat = await fs.stat(path.join(DIR, name)).catch(() => null)
      if (stat && (!newest || stat.mtimeMs > newest.mtimeMs)) newest = { name, mtimeMs: stat.mtimeMs }
    }
    if (!newest) return null
    return JSON.parse(await fs.readFile(path.join(DIR, newest.name), 'utf8'))
  } catch {
    return null
  }
}

async function sweep(group, keepFile) {
  const prefix = `${safePart(group)}__`
  const now = Date.now()
  const names = await fs.readdir(DIR).catch(() => [])
  for (const name of names) {
    const full = path.join(DIR, name)
    if (full === keepFile) continue
    if (name.startsWith(prefix)) {
      await fs.unlink(full).catch(() => {})
      memory.delete(full)
      continue
    }
    const stat = await fs.stat(full).catch(() => null)
    if (stat && now - stat.mtimeMs > MAX_AGE_MS) {
      await fs.unlink(full).catch(() => {})
      memory.delete(full)
    }
  }
}

export async function keepBigResponse(group, stamp, data) {
  if (!group || !stamp || data == null) return false
  let text
  try {
    text = JSON.stringify(data)
  } catch {
    return false
  }
  if (Buffer.byteLength(text) <= NEXT_CACHE_LIMIT) return false
  const file = fileFor(group, stamp)
  try {
    await fs.mkdir(DIR, { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    await fs.writeFile(temp, text)
    await fs.rename(temp, file)
    remember(file, data)
    await sweep(group, file)
    return true
  } catch {
    return false
  }
}
