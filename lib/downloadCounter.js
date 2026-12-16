import { createHash } from 'crypto'
import { getDb, getMeta, setMeta } from './db'
import { isProjectId, parseDownloadUrl, rememberProject } from './account'

const DAY_MS = 24 * 60 * 60 * 1000
const MSK_OFFSET_MS = 3 * 60 * 60 * 1000
const FLUSH_MS = 30_000
const FLUSH_SIZE = 500
const REPEAT_WINDOW_MS = 10 * 60 * 1000
const REPEAT_MAX = 50_000
const LOOKUP_RETRY_MS = 60 * 60 * 1000
const LOOKUP_CONCURRENCY = 3
const CHART_DAYS = 20
const SINCE_KEY = 'download_counts_since'
const APP_SINCE_KEY = 'app_download_counts_since'
const APP_FIELDS = {
  edition: ['modrinth', 'astral'],
  platform: ['windows', 'macos', 'linux'],
  format: ['exe', 'msi', 'dmg', 'flathub', 'appimage', 'deb', 'rpm'],
  place: ['hero', 'card', 'files'],
}
const SERVER_SINCE_KEY = 'server_click_counts_since'
const SERVER_ACTIONS = ['play', 'copy']
const TOP_SERVERS = 10
const BM_SINCE_KEY = 'bm_launcher_counts_since'
const BM_ACTIONS = ['install', 'play', 'site']
const BM_PLACES = ['modal', 'versions', 'server']
const TOP_BM = 10

const state = (globalThis.__downloadCounter ??= {
  pending: new Map(),
  timer: null,
  repeats: new Map(),
  lookups: new Map(),
  lookupsRunning: 0,
})
state.appPending ??= new Map()
state.serverPending ??= new Map()
state.bmPending ??= new Map()

function mskDay(ms) {
  return Math.floor((ms + MSK_OFFSET_MS) / DAY_MS)
}

function repeatKey(ip, url) {
  return createHash('sha256').update(`${ip}\n${url}`).digest('base64url').slice(0, 22)
}

function isRepeat(ip, url, now) {
  for (const [key, until] of state.repeats) {
    if (until > now) break
    state.repeats.delete(key)
  }
  const key = repeatKey(ip, url)
  const until = state.repeats.get(key)
  if (until && until > now) return true
  state.repeats.delete(key)
  if (state.repeats.size >= REPEAT_MAX) state.repeats.delete(state.repeats.keys().next().value)
  state.repeats.set(key, now + REPEAT_WINDOW_MS)
  return false
}

function flush() {
  if (state.timer) {
    clearTimeout(state.timer)
    state.timer = null
  }
  flushApp()
  flushServers()
  flushBm()
  if (state.pending.size === 0) return
  const rows = [...state.pending.entries()]
  state.pending.clear()
  try {
    const db = getDb()
    const upsert = db.prepare(
      `INSERT INTO download_counts (day, project_id, n) VALUES (?, ?, ?)
       ON CONFLICT(day, project_id) DO UPDATE SET n = n + excluded.n`,
    )
    db.transaction(() => {
      for (const [key, n] of rows) {
        const [day, projectId] = key.split('|')
        upsert.run(Number(day), projectId, n)
      }
    })()
    if (!getMeta(SINCE_KEY)) setMeta(SINCE_KEY, Date.now())
  } catch (error) {
    console.warn('Download counter flush failed:', error?.message)
  }
}

function flushApp() {
  if (state.appPending.size === 0) return
  const rows = [...state.appPending.entries()]
  state.appPending.clear()
  try {
    const db = getDb()
    const upsert = db.prepare(
      `INSERT INTO app_download_counts (day, edition, platform, format, place, n) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(day, edition, platform, format, place) DO UPDATE SET n = n + excluded.n`,
    )
    db.transaction(() => {
      for (const [key, n] of rows) {
        const [day, edition, platform, format, place] = key.split('|')
        upsert.run(Number(day), edition, platform, format, place, n)
      }
    })()
    if (!getMeta(APP_SINCE_KEY)) setMeta(APP_SINCE_KEY, Date.now())
  } catch (error) {
    console.warn('App download counter flush failed:', error?.message)
  }
}

function flushServers() {
  if (state.serverPending.size === 0) return
  const rows = [...state.serverPending.entries()]
  state.serverPending.clear()
  try {
    const db = getDb()
    const upsert = db.prepare(
      `INSERT INTO server_click_counts (day, project_id, action, n) VALUES (?, ?, ?, ?)
       ON CONFLICT(day, project_id, action) DO UPDATE SET n = n + excluded.n`,
    )
    db.transaction(() => {
      for (const [key, n] of rows) {
        const [day, projectId, action] = key.split('|')
        upsert.run(Number(day), projectId, action, n)
      }
    })()
    if (!getMeta(SERVER_SINCE_KEY)) setMeta(SERVER_SINCE_KEY, Date.now())
  } catch (error) {
    console.warn('Server click counter flush failed:', error?.message)
  }
}

function flushBm() {
  if (state.bmPending.size === 0) return
  const rows = [...state.bmPending.entries()]
  state.bmPending.clear()
  try {
    const db = getDb()
    const upsert = db.prepare(
      `INSERT INTO bm_launcher_counts (day, action, place, project_id, version_id, n) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(day, action, place, project_id, version_id) DO UPDATE SET n = n + excluded.n`,
    )
    db.transaction(() => {
      for (const [key, n] of rows) {
        const [day, action, place, projectId, versionId] = key.split('|')
        upsert.run(Number(day), action, place, projectId, versionId, n)
      }
    })()
    if (!getMeta(BM_SINCE_KEY)) setMeta(BM_SINCE_KEY, Date.now())
  } catch (error) {
    console.warn('BM Launcher counter flush failed:', error?.message)
  }
}

function scheduleFlush() {
  if (state.pending.size + state.appPending.size + state.serverPending.size + state.bmPending.size >= FLUSH_SIZE) {
    return flush()
  }
  if (state.timer) return
  state.timer = setTimeout(flush, FLUSH_MS)
  state.timer.unref?.()
}

function learnProject(projectId, now) {
  const last = state.lookups.get(projectId)
  if (last && now - last < LOOKUP_RETRY_MS) return
  if (state.lookupsRunning >= LOOKUP_CONCURRENCY) return
  try {
    if (getDb().prepare('SELECT 1 FROM projects WHERE id = ?').get(projectId)) return
  } catch {
    return
  }
  state.lookups.set(projectId, now)
  state.lookupsRunning += 1
  rememberProject(projectId)
    .catch(() => null)
    .finally(() => {
      state.lookupsRunning -= 1
    })
}

export function countDownload(url, ip, now = Date.now()) {
  const download = parseDownloadUrl(url)
  if (!download || !isProjectId(download.projectId)) return false
  if (isRepeat(ip, `${download.projectId}/${download.versionId}`, now)) return false
  const key = `${mskDay(now)}|${download.projectId}`
  state.pending.set(key, (state.pending.get(key) || 0) + 1)
  scheduleFlush()
  learnProject(download.projectId, now)
  return true
}

export function getDownloadStats(now = Date.now()) {
  flush()
  const db = getDb()
  const today = mskDay(now)
  const from = today - (CHART_DAYS - 1)
  const perDay = new Map(
    db
      .prepare('SELECT day, SUM(n) AS n FROM download_counts WHERE day >= ? GROUP BY day')
      .all(from)
      .map((row) => [row.day, row.n]),
  )
  const days = Array.from({ length: CHART_DAYS }, (_, index) => {
    const day = from + index
    return { date: day * DAY_MS, count: perDay.get(day) || 0 }
  })
  const since = Number(getMeta(SINCE_KEY)) || null
  return {
    total: db.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM download_counts').get().n,
    today: perDay.get(today) || 0,
    month: days.reduce((sum, day) => sum + day.count, 0),
    days,
    since,
    types: db
      .prepare(
        `SELECT COALESCE(projects.project_type, 'unknown') AS type, SUM(download_counts.n) AS n
         FROM download_counts LEFT JOIN projects ON projects.id = download_counts.project_id
         GROUP BY type ORDER BY n DESC`,
      )
      .all(),
  }
}

export function countAppDownload(id, ip, now = Date.now()) {
  if (typeof id !== 'string' || id.length > 64) return false
  const parts = id.split(':')
  const names = Object.keys(APP_FIELDS)
  if (parts.length !== names.length) return false
  if (!names.every((name, index) => APP_FIELDS[name].includes(parts[index]))) return false
  if (isRepeat(ip, `app:${parts.slice(0, 3).join(':')}`, now)) return false
  const key = `${mskDay(now)}|${parts.join('|')}`
  state.appPending.set(key, (state.appPending.get(key) || 0) + 1)
  scheduleFlush()
  return true
}

export function getAppDownloadStats(now = Date.now()) {
  flush()
  const db = getDb()
  const today = mskDay(now)
  const from = today - (CHART_DAYS - 1)
  const perDay = new Map(
    db
      .prepare('SELECT day, SUM(n) AS n FROM app_download_counts WHERE day >= ? GROUP BY day')
      .all(from)
      .map((row) => [row.day, row.n]),
  )
  const days = Array.from({ length: CHART_DAYS }, (_, index) => {
    const day = from + index
    return { date: day * DAY_MS, count: perDay.get(day) || 0 }
  })
  const split = (column) =>
    db.prepare(`SELECT ${column} AS type, SUM(n) AS n FROM app_download_counts GROUP BY ${column} ORDER BY n DESC`).all()
  return {
    total: db.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM app_download_counts').get().n,
    today: perDay.get(today) || 0,
    month: days.reduce((sum, day) => sum + day.count, 0),
    days,
    since: Number(getMeta(APP_SINCE_KEY)) || null,
    editions: split('edition'),
    platforms: split('platform'),
    formats: split('format'),
    places: split('place'),
  }
}

export function countServerClick(id, ip, now = Date.now()) {
  if (typeof id !== 'string' || id.length > 64) return false
  const [projectId, action, ...rest] = id.split(':')
  if (rest.length || !isProjectId(projectId) || !SERVER_ACTIONS.includes(action)) return false
  if (isRepeat(ip, `server:${projectId}:${action}`, now)) return false
  const key = `${mskDay(now)}|${projectId}|${action}`
  state.serverPending.set(key, (state.serverPending.get(key) || 0) + 1)
  scheduleFlush()
  learnProject(projectId, now)
  return true
}

export function getServerClickStats(now = Date.now()) {
  flush()
  const db = getDb()
  const today = mskDay(now)
  const from = today - (CHART_DAYS - 1)
  const perDay = new Map()
  for (const row of db
    .prepare('SELECT day, action, SUM(n) AS n FROM server_click_counts WHERE day >= ? GROUP BY day, action')
    .all(from)) {
    const entry = perDay.get(row.day) || { play: 0, copy: 0 }
    entry[row.action] = row.n
    perDay.set(row.day, entry)
  }
  const days = Array.from({ length: CHART_DAYS }, (_, index) => {
    const day = from + index
    const entry = perDay.get(day)
    return { date: day * DAY_MS, count: entry ? entry.play + entry.copy : 0 }
  })
  const totals = Object.fromEntries(
    db.prepare('SELECT action, SUM(n) AS n FROM server_click_counts GROUP BY action').all().map((row) => [row.action, row.n]),
  )
  return {
    play: totals.play || 0,
    copy: totals.copy || 0,
    today: (perDay.get(today)?.play || 0) + (perDay.get(today)?.copy || 0),
    days,
    since: Number(getMeta(SERVER_SINCE_KEY)) || null,
    top: db
      .prepare(
        `SELECT server_click_counts.project_id AS id, projects.slug, projects.title, projects.icon_url,
                SUM(CASE WHEN action = 'play' THEN n ELSE 0 END) AS play,
                SUM(CASE WHEN action = 'copy' THEN n ELSE 0 END) AS copy
         FROM server_click_counts LEFT JOIN projects ON projects.id = server_click_counts.project_id
         WHERE day >= ?
         GROUP BY server_click_counts.project_id
         ORDER BY play + copy DESC, projects.title LIMIT ?`,
      )
      .all(from, TOP_SERVERS),
  }
}

export function countBmLauncherClick(id, ip, now = Date.now()) {
  if (typeof id !== 'string' || id.length > 64) return false
  const [action, place, projectId, versionId = '', ...rest] = id.split(':')
  if (rest.length || !BM_ACTIONS.includes(action) || !BM_PLACES.includes(place)) return false
  if (!isProjectId(projectId)) return false
  if (versionId && !isProjectId(versionId)) return false
  if (isRepeat(ip, `bm:${id}`, now)) return false
  const key = `${mskDay(now)}|${action}|${place}|${projectId}|${versionId}`
  state.bmPending.set(key, (state.bmPending.get(key) || 0) + 1)
  scheduleFlush()
  learnProject(projectId, now)
  return true
}

export function getBmLauncherStats(now = Date.now()) {
  flush()
  const db = getDb()
  const today = mskDay(now)
  const from = today - (CHART_DAYS - 1)
  const perDay = new Map(
    db
      .prepare('SELECT day, SUM(n) AS n FROM bm_launcher_counts WHERE day >= ? GROUP BY day')
      .all(from)
      .map((row) => [row.day, row.n]),
  )
  const days = Array.from({ length: CHART_DAYS }, (_, index) => {
    const day = from + index
    return { date: day * DAY_MS, count: perDay.get(day) || 0 }
  })
  const totals = Object.fromEntries(
    db.prepare('SELECT action, SUM(n) AS n FROM bm_launcher_counts GROUP BY action').all().map((row) => [row.action, row.n]),
  )
  return {
    install: totals.install || 0,
    play: totals.play || 0,
    site: totals.site || 0,
    today: perDay.get(today) || 0,
    days,
    since: Number(getMeta(BM_SINCE_KEY)) || null,
    places: db
      .prepare('SELECT place AS type, SUM(n) AS n FROM bm_launcher_counts GROUP BY place ORDER BY n DESC')
      .all(),
    topProjects: db
      .prepare(
        `SELECT bm_launcher_counts.project_id AS id, projects.slug, projects.title, projects.icon_url, projects.project_type AS type,
                SUM(CASE WHEN action = 'install' THEN n ELSE 0 END) AS install,
                SUM(CASE WHEN action = 'play' THEN n ELSE 0 END) AS play,
                SUM(CASE WHEN action = 'site' THEN n ELSE 0 END) AS site
         FROM bm_launcher_counts LEFT JOIN projects ON projects.id = bm_launcher_counts.project_id
         WHERE day >= ?
         GROUP BY bm_launcher_counts.project_id
         ORDER BY install + play + site DESC, projects.title LIMIT ?`,
      )
      .all(from, TOP_BM),
    topVersions: db
      .prepare(
        `SELECT bm_launcher_counts.version_id AS id, projects.slug, projects.title, projects.icon_url, projects.project_type AS type,
                SUM(n) AS n
         FROM bm_launcher_counts JOIN projects ON projects.id = bm_launcher_counts.project_id
         WHERE day >= ? AND action = 'install' AND version_id != ''
         GROUP BY bm_launcher_counts.version_id
         ORDER BY n DESC, projects.title LIMIT ?`,
      )
      .all(from, TOP_BM),
  }
}
