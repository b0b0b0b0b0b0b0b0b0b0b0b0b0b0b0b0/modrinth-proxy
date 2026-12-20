import { cache } from 'react'
import { filterOrganization } from './contentFilter'
import { suggestLayoutCorrection } from './keyboardLayout'
import {
  getModrinthCache,
  getModrinthCacheStale,
  setModrinthCache,
} from './modrinthResponseCache'
import { canonicalizeLoaderId } from './loaders'
import { determineActualProjectType } from './projectType'
import { dependentCatalogFacets, dependentCatalogsFor, parseDependentOptions } from './dependentsFilter'
import { intlLocale } from './i18n/config'
import { SITE_NAME, SITE_ORIGIN } from './site'

export const MODRINTH_API = 'https://api.modrinth.com/v2'
export const MODRINTH_SERVER_API = 'https://api.modrinth.com/v3'
export const MODRINTH_CDN_HOST = 'cdn.modrinth.com'
export const MODRINTH_CDN = `https://${MODRINTH_CDN_HOST}`
export const MODRINTH_USER_AGENT = `${SITE_NAME} (+${SITE_ORIGIN})`

export function modrinthRequestHeaders() {
  return { 'User-Agent': MODRINTH_USER_AGENT }
}

export const MODRINTH_FETCH_TIMEOUT_MS = 15000

function modrinthFetch(url, init = {}) {
  return fetch(url, {
    headers: modrinthRequestHeaders(),
    signal: AbortSignal.timeout(MODRINTH_FETCH_TIMEOUT_MS),
    ...init,
  })
}

function mapLoaderAliasInFacet(facet) {
  if (typeof facet !== 'string') return facet
  if (facet.startsWith('categories!=')) {
    return 'categories!=' + canonicalizeLoaderId(facet.slice('categories!='.length))
  }
  if (facet.startsWith('categories:')) {
    return 'categories:' + canonicalizeLoaderId(facet.slice('categories:'.length))
  }
  return facet
}

function mapFacetStringForSearchApi(facet) {
  if (typeof facet !== 'string') return facet
  const withLoader = mapLoaderAliasInFacet(facet)
  if (withLoader.startsWith('project_type:')) {
    return 'project_types:' + withLoader.slice('project_type:'.length)
  }
  if (withLoader.startsWith('versions:')) {
    return 'game_versions:' + withLoader.slice('versions:'.length)
  }
  return withLoader
}

function mapFacetsForSearchApi(facets) {
  return facets.map((group) =>
    Array.isArray(group) ? group.map(mapFacetStringForSearchApi) : group,
  )
}

function coerceSideValue(side) {
  if (side == null) return undefined
  if (Array.isArray(side)) return side[0]
  return side
}

const ENV_SIDES = {
  client_only: { client_side: 'required', server_side: 'unsupported' },
  server_only: { client_side: 'unsupported', server_side: 'required' },
  dedicated_server_only: { client_side: 'unsupported', server_side: 'required' },
  client_and_server: { client_side: 'required', server_side: 'required' },
  client_or_server: { client_side: 'optional', server_side: 'optional' },
  client_or_server_prefers_both: {
    client_side: 'optional',
    server_side: 'optional',
  },
}

function environmentToSides(env) {
  const key = String(coerceSideValue(env) ?? '').toLowerCase().replace(/\s+/g, '_')
  return ENV_SIDES[key] ?? {}
}

function normalizeGalleryImages(gallery) {
  if (!Array.isArray(gallery)) return gallery
  return gallery.map((entry) =>
    typeof entry === 'string' ? { url: entry, raw_url: entry } : entry,
  )
}

function deriveLegacyExternalUrls(project) {
  const lu =
    project.link_urls && typeof project.link_urls === 'object'
      ? project.link_urls
      : null
  const pick = (key) => (lu && lu[key]?.url ? lu[key].url : undefined)

  const donationPlatformLabel = (raw) => {
    const p = String(raw ?? '').toLowerCase().replace(/-/g, '_')
    const map = {
      github: 'GitHub Sponsors',
      patreon: 'Patreon',
      paypal: 'PayPal',
      ko_fi: 'Ko-fi',
      kofi: 'Ko-fi',
      opencollective: 'Open Collective',
      buy_me_a_coffee: 'Buy Me a Coffee',
      bmac: 'Buy Me a Coffee',
    }
    return map[p] ?? (raw ? String(raw).replace(/_/g, ' ') : 'Other')
  }

  let donationFromLinks = []
  if (lu) {
    donationFromLinks = Object.values(lu).filter(
      (e) =>
        e &&
        typeof e === 'object' &&
        e.donation === true &&
        typeof e.url === 'string',
    )
    donationFromLinks = donationFromLinks.map((e) => ({
      url: e.url,
      platform: donationPlatformLabel(e.platform),
    }))
  }

  const donation_urls =
    Array.isArray(project.donation_urls) && project.donation_urls.length > 0
      ? project.donation_urls
      : donationFromLinks.length > 0
        ? donationFromLinks
        : project.donation_urls

  return {
    issues_url: project.issues_url ?? pick('issues'),
    source_url: project.source_url ?? pick('source'),
    wiki_url: project.wiki_url ?? pick('wiki'),
    discord_url: project.discord_url ?? pick('discord'),
    donation_urls,
  }
}

function normalizeSearchHit(hit) {
  if (!hit || typeof hit !== 'object') return hit
  const sides = environmentToSides(hit.environment)
  const orgForFilter =
    typeof hit.organization_id === 'string'
      ? hit.organization_id
      : hit.organization
  const normalized = {
    ...hit,
    gallery: normalizeGalleryImages(hit.gallery),
    project_id: hit.project_id ?? hit.id,
    title: hit.title ?? hit.name,
    description: hit.summary ?? hit.description ?? '',
    project_type:
      hit.project_type ??
      (Array.isArray(hit.project_types) ? hit.project_types[0] : undefined),
    organization: orgForFilter,
    client_side: coerceSideValue(hit.client_side) ?? sides.client_side,
    server_side: coerceSideValue(hit.server_side) ?? sides.server_side,
    follows: hit.follows ?? hit.followers,
    date_modified: hit.date_modified ?? hit.updated ?? hit.date_created,
  }
  return { ...normalized, ...deriveLegacyExternalUrls(normalized) }
}

function normalizeSearchResponse(payload) {
  if (!payload || !Array.isArray(payload.hits)) return payload
  return {
    ...payload,
    hits: payload.hits.map(normalizeSearchHit),
  }
}

export function normalizeProject(project) {
  if (!project || typeof project !== 'object') return project
  const hasV2Body = project.body != null && project.body !== ''
  const envSides = environmentToSides(project.environment)
  const primaryType =
    project.project_type ??
    (Array.isArray(project.project_types) ? project.project_types[0] : undefined)
  const withPrimaryType = { ...project, project_type: primaryType }
  return {
    ...project,
    gallery: normalizeGalleryImages(project.gallery),
    title: project.title ?? project.name,
    body: hasV2Body ? project.body : (project.description ?? ''),
    description: hasV2Body
      ? (project.description ?? '')
      : (project.summary ?? ''),
    project_type: determineActualProjectType(withPrimaryType),
    client_side:
      coerceSideValue(project.client_side) ?? envSides.client_side,
    server_side:
      coerceSideValue(project.server_side) ?? envSides.server_side,
    follows: project.follows ?? project.followers,
    date_modified:
      project.date_modified ?? project.updated ?? project.published,
    ...deriveLegacyExternalUrls(project),
  }
}

function normalizeVersion(version) {
  if (!version || typeof version !== 'object') return version
  return {
    ...version,
    game_versions: Array.isArray(version.game_versions) ? version.game_versions : [],
    loaders: Array.isArray(version.loaders) ? version.loaders : [],
    dependencies: Array.isArray(version.dependencies) ? version.dependencies : [],
    files: Array.isArray(version.files) ? version.files : [],
  }
}

function normalizeVersionsList(versions) {
  return Array.isArray(versions) ? versions.map(normalizeVersion) : versions
}

export function sanitizeBackdropImageUrl(u) {
  if (typeof u !== 'string') return null
  const s = u.trim()
  if (!s || !/^https?:\/\//i.test(s)) return null
  return s
}

export function resolveProjectFeaturedBackdropUrl(project) {
  if (!project || typeof project !== 'object') return null

  let candidate = null
  const fg =
    typeof project.featured_gallery === 'string' &&
    project.featured_gallery.trim()
      ? project.featured_gallery.trim()
      : null
  if (fg) candidate = fg

  const gallery = project.gallery
  const pickUrl = (entry) => {
    if (!entry) return null
    if (typeof entry === 'string') return entry.trim() || null
    const u = entry.url || entry.raw_url
    return typeof u === 'string' && u.trim() ? u.trim() : null
  }

  if (!candidate && Array.isArray(gallery) && gallery.length > 0) {
    const featured = gallery.find(
      (e) => e && (e.featured === true || e.featured === 'true'),
    )
    candidate = pickUrl(featured) || pickUrl(gallery[0])
  }

  if (!candidate && typeof project.icon_url === 'string' && project.icon_url.trim()) {
    candidate = project.icon_url.trim()
  }

  return sanitizeBackdropImageUrl(candidate)
}

function relativeLuminanceSrgb255(r, g, b) {
  const lin = (c) => {
    const v = Math.max(0, Math.min(255, c)) / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  const R = lin(r)
  const G = lin(g)
  const B = lin(b)
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

export function wcagContrastRatio(rgbA, rgbB) {
  const La = relativeLuminanceSrgb255(rgbA[0], rgbA[1], rgbA[2])
  const Lb = relativeLuminanceSrgb255(rgbB[0], rgbB[1], rgbB[2])
  const light = Math.max(La, Lb) + 0.05
  const dark = Math.min(La, Lb) + 0.05
  return light / dark
}

export function contrastingTextHexForAccentRgb(bgR, bgG, bgB) {
  const bg = [bgR, bgG, bgB]
  const nearBlack = [16, 16, 18]
  const white = [255, 255, 255]
  const cb = wcagContrastRatio(nearBlack, bg)
  const cw = wcagContrastRatio(white, bg)
  return cb >= cw ? '#101012' : '#ffffff'
}

function parseModrinthPackedRgb(color) {
  let n = color
  if (typeof n === 'string' && /^\d+$/.test(String(n).trim())) {
    n = parseInt(String(n).trim(), 10)
  }
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const u = Math.trunc(n)
  if (u < 0 || u > 0xffffff) return null
  return {
    u,
    r: (u >> 16) & 0xff,
    g: (u >> 8) & 0xff,
    b: u & 0xff,
  }
}

export function resolveModrinthProjectAccent(color) {
  const rgb = parseModrinthPackedRgb(color)
  if (!rgb) return null
  const { r, g, b, u } = rgb
  const accentHex = `#${u.toString(16).padStart(6, '0')}`
  const activeFgHex = contrastingTextHexForAccentRgb(r, g, b)
  const tr = 0.2
  const baseR = 49
  const baseG = 52
  const baseB = 58
  return {
    accentHex,
    activeFgHex,
    trackBgCss: `rgb(${Math.round(r * tr + baseR * (1 - tr))},${Math.round(g * tr + baseG * (1 - tr))},${Math.round(b * tr + baseB * (1 - tr))})`,
  }
}

export function modrinthHoverAccentHex(color, opts = {}) {
  const lumMin = opts.lumMin ?? 0.11
  const lumMax = opts.lumMax ?? 0.68
  const rgb = parseModrinthPackedRgb(color)
  if (!rgb) return null
  const L = relativeLuminanceSrgb255(rgb.r, rgb.g, rgb.b)
  if (L < lumMin || L > lumMax) return null
  return `#${rgb.u.toString(16).padStart(6, '0')}`
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchModrinthJson(url, options) {
  try {
    return await fetchModrinthJsonDirect(url, options)
  } catch (error) {
    const delivered = await globalThis.__searchCourierLookup?.(url)
    if (delivered) return delivered
    if (error && typeof error === 'object') error.modrinthUrl = url
    throw error
  }
}

async function fetchModrinthJsonDirect(url, { nextRevalidate = 10800, maxRetries = 2, memoryCache = true } = {}) {
  if (process.env.NODE_ENV !== 'production' && process.env.MODRINTH_FAKE_SEARCH_429 === '1' && url.includes('/search?')) {
    throw new Error('Modrinth API error: 429')
  }
  const cacheTtlMs = Math.max(nextRevalidate, 60) * 1000
  const cached = memoryCache ? getModrinthCache(url) : null
  if (cached) return cached

  const retryDelays = [1000, 3000]

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await modrinthFetch(url, {
        next: { revalidate: nextRevalidate },
      })

      if (response.status === 429) {
        const stale = getModrinthCacheStale(url)
        if (stale) {
          console.warn('Modrinth API 429, serving stale cache:', url)
          return stale
        }
        throw new Error('Modrinth API error: 429')
      }

      if (!response.ok) {
        throw new Error(`Modrinth API error: ${response.status}`)
      }

      const data = await response.json()
      if (memoryCache) setModrinthCache(url, data, cacheTtlMs)
      return data
    } catch (error) {
      const stale = getModrinthCacheStale(url)
      if (stale && (error.message?.includes('429') || attempt === maxRetries)) {
        console.warn('Modrinth API error, serving stale cache:', url, error.message)
        return stale
      }

      if (attempt === maxRetries) {
        throw error
      }

      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        await sleep(retryDelays[attempt] || 3000)
        continue
      }

      throw error
    }
  }
}

function isServerSearchFacets(facets) {
  return facets.some(group => {
    if (Array.isArray(group)) {
      return group.some(facet => typeof facet === 'string' && facet.includes('project_type:minecraft_java_server'));
    }
    return typeof group === 'string' && group.includes('project_type:minecraft_java_server');
  });
}

export async function fetchSearchResults({
  query = '',
  facets = [],
  limit = 20,
  offset = 0,
  index,
  nextRevalidate = 10800,
  memoryCache = true,
}) {
  const params = new URLSearchParams({
    limit: limit.toString(),
    offset: offset.toString(),
  });

  if (query) {
    params.append('query', query);
  }

  const isServerSearch = isServerSearchFacets(facets);

  if (facets.length > 0) {
    const withLoaderIds = facets.map((group) =>
      Array.isArray(group) ? group.map(mapLoaderAliasInFacet) : mapLoaderAliasInFacet(group),
    )
    const finalFacets = isServerSearch ? mapFacetsForSearchApi(withLoaderIds) : withLoaderIds
    params.append('facets', JSON.stringify(finalFacets));
  }

  if (index && index !== 'relevance') {
    params.append('index', index);
  }

  const baseUrl = isServerSearch ? MODRINTH_SERVER_API : MODRINTH_API;
  const url = `${baseUrl}/search?${params}`

  const payload = await fetchModrinthJson(url, { nextRevalidate, memoryCache })
  return normalizeSearchResponse(payload)
}

export async function searchMods({
  query = '',
  facets = [],
  limit = 20,
  offset = 0,
  index,
  nextRevalidate = 10800,
}) {
  const trimmed = query?.trim() || ''
  const run = (q) => fetchSearchResults({ query: q, facets, limit, offset, index, nextRevalidate })

  const result = await run(trimmed)
  if (!trimmed || (result?.total_hits ?? 0) > 0) {
    return { ...result, effectiveQuery: trimmed, layoutCorrection: null }
  }

  const corrected = suggestLayoutCorrection(trimmed)
  if (corrected && corrected !== trimmed) {
    const correctedResult = await run(corrected)
    if ((correctedResult?.total_hits ?? 0) > 0) {
      return {
        ...correctedResult,
        effectiveQuery: corrected,
        layoutCorrection: offset === 0 ? { from: trimmed, to: corrected } : null,
      }
    }
  }

  return { ...result, effectiveQuery: trimmed, layoutCorrection: null }
}

export async function searchServers({
  query = '',
  newFilters = '',
  limit = 20,
  offset = 0,
  index,
  nextRevalidate = 180,
}) {
  const params = new URLSearchParams({
    limit: limit.toString(),
    offset: offset.toString(),
  });

  if (query) {
    params.append('query', query);
  }

  if (newFilters) {
    params.append('new_filters', newFilters);
  }

  if (index && index !== 'relevance') {
    params.append('index', index);
  }

  const url = `${MODRINTH_SERVER_API}/search?${params}`;

  const payload = await fetchModrinthJson(url, { nextRevalidate })
  return normalizeSearchResponse(payload)
}


export class ModrinthHttpError extends Error {
  constructor(status, url) {
    super(`Modrinth API error: ${status}`)
    this.name = 'ModrinthHttpError'
    this.status = status
    this.url = url
  }
}

export function isModrinthNotFound(error) {
  return error instanceof ModrinthHttpError && error.status === 404
}

const STALE_KEEP_MS = 60 * 1000

async function fetchJsonWithStale(url, init, normalize, { keepStale = true } = {}) {
  let lastError = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await modrinthFetch(url, attempt === 0 ? init : { cache: 'no-store' })
      if (response.ok) {
        const data = normalize(await response.json())
        if (keepStale) setModrinthCache(url, data, STALE_KEEP_MS)
        return data
      }
      lastError = new ModrinthHttpError(response.status, url)
      if (response.status === 404 || response.status === 410) throw lastError
      if (response.status === 429) break
    } catch (error) {
      if (isModrinthNotFound(error) || error?.status === 410) throw error
      lastError = error
    }
  }

  const stale = keepStale ? getModrinthCacheStale(url) : null
  if (stale) {
    console.warn('Modrinth API unavailable, serving stale cache:', url, lastError?.message)
    return stale
  }

  const delivered = await globalThis.__courierLookup?.(url)
  if (delivered) {
    const data = normalize(delivered)
    if (data && typeof data === 'object') courierResults.add(data)
    return data
  }
  throw lastError
}

const courierResults = new WeakSet()
const PROJECT_REVALIDATE_S = 24 * 60 * 60

export function isCourierData(value) {
  return Boolean(value && typeof value === 'object' && courierResults.has(value))
}

async function fetchProject(slugOrId, baseUrl = MODRINTH_API) {
  const url = `${baseUrl}/project/${encodeURIComponent(slugOrId)}`
  const project = await fetchJsonWithStale(url, { next: { revalidate: PROJECT_REVALIDATE_S } }, normalizeProject)
  if (!courierResults.has(project)) {
    globalThis.__noteProjectStamp?.(project?.id, versionsStamp(project))
    globalThis.__noteProjectView?.(project?.id)
  }
  return project
}

export async function getMod(slugOrId) {
  return fetchProject(slugOrId, MODRINTH_API)
}

const DEPENDENTS_TTL_MS = 24 * 60 * 60 * 1000
const DEPENDENTS_REVALIDATE_S = 24 * 60 * 60
const DEPENDENTS_RETRY_MS = 10 * 60 * 1000
const DEPENDENTS_MAX_ENTRIES = 5000
const dependentsCache = (globalThis.__dependentsCache ??= new Map())

async function loadProjectDependents(projectId, catalogs) {
  const counts = await Promise.all(
    catalogs.map(async (catalog) => {
      try {
        const data = await fetchSearchResults({
          facets: dependentCatalogFacets(catalog, projectId),
          limit: 1,
          nextRevalidate: DEPENDENTS_REVALIDATE_S,
          memoryCache: false,
        })
        return { catalog, count: data?.total_hits ?? 0 }
      } catch {
        return null
      }
    }),
  )
  if (counts.includes(null)) throw new Error('dependents unavailable')
  return counts.filter((entry) => entry.count > 0)
}

export async function getProjectDependents({ id, projectType, loaders = [] }) {
  const catalogs = dependentCatalogsFor(projectType, loaders)
  if (!id || catalogs.length === 0) return []
  const key = `${id}:${catalogs.join(',')}`
  const cached = dependentsCache.get(key)
  if (cached && (cached.promise || Date.now() < cached.expires)) return cached.promise ?? cached.value

  const promise = loadProjectDependents(id, catalogs)
  dependentsCache.set(key, { promise, value: cached?.value })
  try {
    const value = await promise
    dependentsCache.delete(key)
    if (dependentsCache.size >= DEPENDENTS_MAX_ENTRIES) dependentsCache.delete(dependentsCache.keys().next().value)
    dependentsCache.set(key, { value, expires: Date.now() + DEPENDENTS_TTL_MS })
    return value
  } catch {
    const value = cached?.value ?? []
    dependentsCache.set(key, { value, expires: Date.now() + DEPENDENTS_RETRY_MS })
    return value
  }
}

export async function getDependentFilterProjects(searchParams) {
  return Promise.all(
    parseDependentOptions(searchParams).map(async ({ id }) => {
      try {
        const project = await getMod(id)
        return { id, title: project?.title || id }
      } catch {
        return { id, title: id }
      }
    }),
  )
}

export async function getServer(slugOrId) {
  return fetchProject(slugOrId, MODRINTH_SERVER_API)
}

export function stampTime(stamp) {
  return Number(String(stamp || '').split('.')[1]) || 0
}

export function versionsStamp(project) {
  const count = Array.isArray(project?.versions) ? project.versions.length : 0
  const updated = Date.parse(project?.updated || '') || 0
  return count || updated ? `${count}.${updated}` : ''
}

export async function getModVersions(slugOrId) {
  const project = await fetchProject(slugOrId, MODRINTH_API).catch(() => null)
  const own = versionsStamp(project)
  const known = project && !courierResults.has(project) ? globalThis.__knownProjectStamp?.(project.id) || '' : ''
  const stamp = stampTime(known) > stampTime(own) ? known : own
  const group = `versions-${project?.id || slugOrId}`
  const kept = stamp ? await globalThis.__readBigResponse?.(group, stamp) : null
  if (kept) return kept
  const url = `${MODRINTH_API}/project/${encodeURIComponent(slugOrId)}/version${stamp ? `?v=${stamp}` : ''}`
  try {
    const versions = await fetchJsonWithStale(url, { next: { revalidate: 21600 } }, normalizeVersionsList, { keepStale: false })
    if (stamp && !courierResults.has(versions)) globalThis.__keepBigResponse?.(group, stamp, versions)?.catch?.(() => {})
    return versions
  } catch (error) {
    if (isModrinthNotFound(error)) throw error
    const newest = await globalThis.__readNewestBigResponse?.(group)
    if (newest) return newest
    throw error
  }
}

export const getProjectDisclosures = cache(async (slugOrId) => {
  if (!slugOrId) return []
  const url = `${MODRINTH_SERVER_API}/project/${encodeURIComponent(slugOrId)}/disclosures`
  try {
    const payload = await fetchModrinthJson(url, { nextRevalidate: 86400 })
    return Array.isArray(payload?.disclosures) ? payload.disclosures : []
  } catch {
    return []
  }
})

export function pruneVersionsForDownloadPicker(versions) {
  if (!Array.isArray(versions)) return []

  const newestByCombo = new Map()
  for (const version of versions) {
    if (!Array.isArray(version?.files) || version.files.length === 0) continue
    const channel = String(version.version_type || 'release').toLowerCase()
    const date = new Date(version.date_published || 0).getTime()
    const gameVersions = Array.isArray(version.game_versions) ? version.game_versions : []
    const loaders = Array.isArray(version.loaders) ? version.loaders : []
    for (const gameVersion of gameVersions) {
      for (const loader of loaders) {
        const key = `${gameVersion}\u0000${loader}\u0000${channel}`
        const current = newestByCombo.get(key)
        if (!current || date > new Date(current.date_published || 0).getTime()) {
          newestByCombo.set(key, version)
        }
      }
    }
  }

  const kept = new Set(newestByCombo.values())
  return versions.filter((version) => kept.has(version))
}

export function modrinthFileUrl(version, file) {
  if (file?.url) return file.url
  if (!version?.project_id || !version?.id || !file?.filename) return undefined
  return `https://cdn.modrinth.com/data/${version.project_id}/versions/${version.id}/${encodeURIComponent(file.filename)}`
}

export function slimVersionsForList(versions) {
  if (!Array.isArray(versions)) return []
  return versions.map((v) => {
    const files = Array.isArray(v.files) ? v.files : []
    const file = files.find((f) => f?.primary) || files[0]
    return {
      id: v.id,
      project_id: v.project_id,
      name: v.name,
      version_number: v.version_number,
      version_type: v.version_type,
      date_published: v.date_published,
      downloads: v.downloads,
      environment: v.environment,
      game_versions: Array.isArray(v.game_versions) ? v.game_versions : [],
      loaders: Array.isArray(v.loaders) ? v.loaders : [],
      ...(v.project_types ? { project_types: v.project_types } : {}),
      files: file
        ? [
            {
              ...(file.url !== modrinthFileUrl(v, { filename: file.filename }) ? { url: file.url } : {}),
              filename: file.filename,
              size: file.size,
              primary: true,
            },
          ]
        : [],
    }
  })
}

export function slimVersionsForChangelog(versions) {
  if (!Array.isArray(versions)) return []
  return versions.map((v) => ({
    id: v.id,
    name: v.name,
    version_number: v.version_number,
    version_type: v.version_type,
    date_published: v.date_published,
    changelog: v.changelog,
  }))
}

export function slimVersionsForHeader(versions) {
  if (!Array.isArray(versions)) return []
  return versions.map((v) => ({
    id: v.id,
    project_id: v.project_id,
    name: v.name,
    version_number: v.version_number,
    version_type: v.version_type,
    featured: v.featured,
    date_published: v.date_published,
    downloads: v.downloads,
    game_versions: Array.isArray(v.game_versions) ? v.game_versions : [],
    loaders: Array.isArray(v.loaders) ? v.loaders : [],
    ...(v.project_types ? { project_types: v.project_types } : {}),
    dependencies: (Array.isArray(v.dependencies) ? v.dependencies : []).map((d) => ({
      project_id: d.project_id,
      version_id: d.version_id,
      file_name: d.file_name,
      dependency_type: d.dependency_type,
    })),
    files: (Array.isArray(v.files) ? v.files : []).map((f) => ({
      id: f.id,
      url: f.url,
      filename: f.filename,
      primary: f.primary,
      size: f.size,
      ...(f.file_type ? { file_type: f.file_type } : {}),
    })),
  }))
}

export async function getCategories() {
  const response = await modrinthFetch(`${MODRINTH_API}/tag/category`, {
    next: { revalidate: 604800 },
  });

  if (!response.ok) {
    throw new Error(`Categories not found: ${response.status}`);
  }

  return response.json();
}

function normalizeGameVersionTagRows(rows) {
  if (!Array.isArray(rows)) return rows
  return rows.map((row) => ({
    version: row.value ?? row.version,
    version_type: row.type ?? row.version_type,
    date: row.created ?? row.date,
    major: Boolean(row.major),
  }))
}

export async function getMinecraftVersions() {
  const url = `${MODRINTH_API}/tag/game_version`
  const response = await modrinthFetch(url, {
    next: { revalidate: 86400 },
  });

  if (!response.ok) {
    throw new Error(`Minecraft versions not found: ${response.status}`);
  }

  const data = await response.json()
  return normalizeGameVersionTagRows(data)
}

export async function getTeamMembers(projectId) {
  const url = `${MODRINTH_API}/project/${encodeURIComponent(projectId)}/members`
  
  try {
    const response = await modrinthFetch(url, {
      next: { revalidate: 86400 },
    });

    if (!response.ok) {
      return response.status === 404 ? [] : couriedMembers(url);
    }

    return response.json();
  } catch (error) {
    return couriedMembers(url);
  }
}

async function couriedMembers(url) {
  const delivered = await globalThis.__courierLookup?.(url)
  return Array.isArray(delivered) ? delivered : []
}

export async function getOrganization(organizationId) {
  if (!organizationId) return null

  const url = `${MODRINTH_SERVER_API}/organization/${encodeURIComponent(organizationId)}`

  try {
    const response = await modrinthFetch(url, {
      next: { revalidate: 86400 },
    })

    if (response.status === 404 || response.status === 410) {
      globalThis.__forgetOrganizationCopy?.(organizationId)
      return null
    }
    if (!response.ok) return savedOrganization(organizationId)

    const data = await response.json()
    if (!data?.id) return savedOrganization(organizationId)
    globalThis.__saveOrganizationCopy?.(organizationId, data)
    return filterOrganization(data)
  } catch {
    return savedOrganization(organizationId)
  }
}

async function savedOrganization(organizationId) {
  const copy = globalThis.__organizationCopy?.(organizationId)
  if (copy?.id) return filterOrganization(copy)
  const url = `${MODRINTH_SERVER_API}/organization/${encodeURIComponent(organizationId)}`
  const delivered = await globalThis.__courierLookup?.(url)
  return delivered?.id === organizationId ? filterOrganization(delivered) : null
}

export async function getUserOrganizations(userId) {
  if (!userId) return []

  const url = `${MODRINTH_SERVER_API}/user/${encodeURIComponent(userId)}/organizations`

  try {
    const response = await modrinthFetch(url, {
      next: { revalidate: 86400 },
    })

    if (!response.ok) return []

    const data = await response.json()
    if (!Array.isArray(data)) return []

    return data.filter((org) => org?.id).map(filterOrganization)
  } catch {
    return []
  }
}

export async function getProjectAuthors(slug, organizationId) {
  const [teamMembers, organization] = await Promise.all([
    getTeamMembers(slug),
    organizationId ? getOrganization(organizationId) : Promise.resolve(null),
  ])

  const resolvedTeamMembers =
    teamMembers.length > 0 ? teamMembers : (organization?.members ?? [])

  return { teamMembers: resolvedTeamMembers, organization }
}

export async function getOrganizationProjects(organizationId) {
  if (!organizationId) return []

  const url = `${MODRINTH_SERVER_API}/organization/${encodeURIComponent(organizationId)}/projects`

  try {
    const response = await modrinthFetch(url, {
      next: { revalidate: 3600 },
    })

    if (!response.ok) return []

    const data = await response.json()
    if (!Array.isArray(data)) return []

    return data.map(normalizeProject)
  } catch {
    return []
  }
}

export function formatDownloads(downloads) {
  if (!downloads && downloads !== 0) return '0';
  if (downloads >= 1000000) {
    return `${(downloads / 1000000).toFixed(1)}M`;
  }
  if (downloads >= 1000) {
    return `${(downloads / 1000).toFixed(1)}K`;
  }
  return downloads.toString();
}

export function formatDownloadsExactRu(downloads) {
  const n = downloads == null || downloads === '' ? NaN : Number(downloads)
  const v = Number.isFinite(n) ? Math.floor(n) : 0
  return new Intl.NumberFormat('ru-RU').format(Math.max(0, v))
}

export function formatDate(dateString, locale = 'ru') {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'long' }).format(date)
}

export const VERSION_ENV_GROUPS = ['client', 'server', 'both', 'clientOrServer', 'singleplayer']

const VERSION_ENV_GROUP_BY_KEY = {
  client_only: 'client',
  server_only: 'server',
  dedicated_server_only: 'server',
  client_and_server: 'both',
  server_only_client_optional: 'both',
  client_only_server_optional: 'both',
  client_or_server_prefers_both: 'both',
  client_or_server: 'clientOrServer',
  singleplayer_only: 'singleplayer',
}

export function versionEnvironmentGroup(environment) {
  if (environment == null || environment === '') return null
  return VERSION_ENV_GROUP_BY_KEY[String(environment).toLowerCase().replace(/\s+/g, '_')] ?? null
}

const PROJECT_ENV_ORDER = ['client', 'server', 'singleplayer', 'both']

const PROJECT_ENV_BY_KEY = {
  client_only: ['client'],
  client_only_server_optional: ['client', 'both'],
  server_only: ['server', 'singleplayer'],
  server_only_client_optional: ['server', 'singleplayer', 'both'],
  dedicated_server_only: ['server'],
  singleplayer_only: ['singleplayer'],
  client_and_server: ['both'],
  client_or_server: ['client', 'server'],
  client_or_server_prefers_both: ['client', 'server', 'both'],
}

export function projectEnvironments(environment) {
  const list = Array.isArray(environment) ? environment : environment ? [environment] : []
  const found = new Set()
  list.forEach((env) => {
    const key = String(env).toLowerCase().replace(/\s+/g, '_')
    ;(PROJECT_ENV_BY_KEY[key] || []).forEach((side) => found.add(side))
  })
  return PROJECT_ENV_ORDER.filter((side) => found.has(side))
}

export function formatVersionEnvironment(environment) {
  if (environment == null || environment === '') return '—'
  const key = String(environment).toLowerCase().replace(/\s+/g, '_')
  const labels = {
    unknown: 'Неизвестно',
    dedicated_server_only: 'Только выделенные серверы',
    client_only: 'Клиент',
    server_only: 'Сервер',
    client_and_server: 'Клиент и сервер',
    client_or_server: 'Клиент или сервер',
    client_or_server_prefers_both: 'Клиент и сервер',
    server_only_client_optional: 'Сервер, клиент по желанию',
    client_only_server_optional: 'Клиент, сервер по желанию',
    singleplayer_only: 'Одиночная игра',
  }
  if (labels[key]) return labels[key]
  return key.replace(/_/g, ' ')
}

export async function getVersion(versionId) {
  const response = await modrinthFetch(`${MODRINTH_API}/version/${encodeURIComponent(versionId)}`, {
    next: { revalidate: 21600 },
  });

  if (!response.ok) {
    throw new Error(`Version not found: ${response.status}`);
  }

  return normalizeVersion(await response.json());
}

export async function getUser(userId) {
  const response = await modrinthFetch(`${MODRINTH_API}/user/${encodeURIComponent(userId)}`, {
    next: { revalidate: 43200 },
  });

  if (!response.ok) {
    return null;
  }

  return response.json();
}

export async function getVersionFromFileHash(hash, algorithm = 'sha512') {
  const normalizedHash = String(hash || '').trim().toLowerCase()
  const normalizedAlgorithm = String(algorithm || 'sha512').trim().toLowerCase()
  if (!/^[a-f0-9]+$/.test(normalizedHash)) {
    throw new Error('Invalid hash format')
  }

  const url = `${MODRINTH_API}/version_file/${normalizedHash}?algorithm=${encodeURIComponent(normalizedAlgorithm)}`
  const request = async (init) => {
    const response = await modrinthFetch(url, init)

    if (response.status === 404) {
      return null
    }

    if (!response.ok) {
      throw new Error(`Modrinth API error: ${response.status}`)
    }

    return normalizeVersion(await response.json())
  }

  try {
    return await request({ next: { revalidate: 300 } })
  } catch (error) {
    return request({ cache: 'no-store' })
  }
}

export async function getVersionUpdateFromHash(
  hash,
  algorithm,
  { loaders = [], game_versions = [], version_types = null } = {},
) {
  const normalizedHash = String(hash || '').trim().toLowerCase()
  const normalizedAlgorithm = String(algorithm || 'sha512').trim().toLowerCase()
  if (!/^[a-f0-9]+$/.test(normalizedHash)) {
    throw new Error('Invalid hash format')
  }

  const body = {
    loaders: Array.isArray(loaders) ? loaders : [],
    game_versions: Array.isArray(game_versions) ? game_versions : [],
  }
  if (Array.isArray(version_types) && version_types.length > 0) {
    body.version_types = version_types
  }

  const url = `${MODRINTH_API}/version_file/${normalizedHash}/update?algorithm=${encodeURIComponent(normalizedAlgorithm)}`
  const response = await modrinthFetch(url, {
    method: 'POST',
    headers: {
      ...modrinthRequestHeaders(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    next: { revalidate: 300 },
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error(`Modrinth API error: ${response.status}`)
  }

  return normalizeVersion(await response.json())
}

export function formatFileSize(bytes) {
  if (!bytes) return '0 Б';
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
}

export function compressVersionRanges(versions) {
  if (!versions || versions.length === 0) return [];
  if (versions.length === 1) return [versions[0]];

  const sortedVersions = [...versions].sort((a, b) => {
    const aParts = a.split('.').map(n => parseInt(n) || 0);
    const bParts = b.split('.').map(n => parseInt(n) || 0);
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const diff = (aParts[i] || 0) - (bParts[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  });

  const getMajorMinor = (version) => {
    const parts = version.split('.');
    if (parts.length >= 2) {
      return `${parts[0]}.${parts[1]}`;
    }
    return version;
  };

  const isConsecutive = (v1, v2) => {
    const p1 = v1.split('.').map(n => parseInt(n) || 0);
    const p2 = v2.split('.').map(n => parseInt(n) || 0);
    
    if (p1[0] !== p2[0] || p1[1] !== p2[1]) return false;
    
    const patch1 = p1[2] || 0;
    const patch2 = p2[2] || 0;
    
    return patch2 === patch1 + 1;
  };

  const groups = [];
  let currentGroup = [sortedVersions[0]];
  let currentMajorMinor = getMajorMinor(sortedVersions[0]);
  
  for (let i = 1; i < sortedVersions.length; i++) {
    const versionMajorMinor = getMajorMinor(sortedVersions[i]);
    
    if (versionMajorMinor === currentMajorMinor) {
      currentGroup.push(sortedVersions[i]);
    } else {
      groups.push(currentGroup);
      currentGroup = [sortedVersions[i]];
      currentMajorMinor = versionMajorMinor;
    }
  }
  groups.push(currentGroup);

  return groups.map(group => {
    if (group.length === 1) {
      return group[0];
    }
    
    const majorMinor = getMajorMinor(group[0]);
    const isAllConsecutive = group.every((v, i) => {
      if (i === 0) return true;
      return isConsecutive(group[i - 1], v);
    });
    
    if (isAllConsecutive && group.length > 2) {
      const firstParts = group[0].split('.').map(n => parseInt(n) || 0);
      const lastParts = group[group.length - 1].split('.').map(n => parseInt(n) || 0);
      
      if (firstParts[0] === lastParts[0] && firstParts[1] === lastParts[1]) {
        const firstPatch = firstParts[2] || 0;
        const lastPatch = lastParts[2] || 0;
        const expectedCount = lastPatch - firstPatch + 1;
        
        if (group.length === expectedCount && firstPatch <= 1) {
          return `${majorMinor}.x`;
        }
      }
    }
    
    const first = group[0];
    const last = group[group.length - 1];
    return `${first}–${last}`;
  }).reverse();
}

export function groupVersionsByMajor(versions) {
  if (!versions || versions.length === 0) return [];
  
  const snapshotVersions = [];
  const majorVersionGroups = new Map();
  
  versions.forEach(version => {
    const isSnapshot = /^\d+w\d+[a-z]/.test(version);
    
    if (isSnapshot) {
      snapshotVersions.push(version);
    } else {
      const match = version.match(/^(\d+\.\d+)/);
      if (match) {
        const major = match[1];
        if (!majorVersionGroups.has(major)) {
          majorVersionGroups.set(major, []);
        }
        majorVersionGroups.get(major).push(version);
      } else {
        snapshotVersions.push(version);
      }
    }
  });
  
  const result = [];
  
  const sortedSnapshots = snapshotVersions.sort((a, b) => {
    const aMatch = a.match(/^(\d+)w(\d+)/);
    const bMatch = b.match(/^(\d+)w(\d+)/);
    if (aMatch && bMatch) {
      const aYear = parseInt(aMatch[1]);
      const bYear = parseInt(bMatch[1]);
      if (aYear !== bYear) return bYear - aYear;
      return parseInt(bMatch[2]) - parseInt(aMatch[2]);
    }
    return b.localeCompare(a);
  });
  
  if (sortedSnapshots.length > 0) {
    result.push(sortedSnapshots[0]);
  }
  
  const sortedMajors = Array.from(majorVersionGroups.keys()).sort((a, b) => {
    const aParts = a.split('.').map(n => parseInt(n));
    const bParts = b.split('.').map(n => parseInt(n));
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const diff = (bParts[i] || 0) - (aParts[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  });
  
  sortedMajors.forEach(major => {
    result.push(`${major}.x`);
  });
  
  return result;
}
