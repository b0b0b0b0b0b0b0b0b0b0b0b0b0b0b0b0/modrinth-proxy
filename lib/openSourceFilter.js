function getAllParam(searchParams, key) {
  if (!searchParams) return []
  if (typeof searchParams.getAll === 'function') {
    return searchParams.getAll(key).filter(Boolean)
  }
  const value = searchParams[key]
  if (Array.isArray(value)) return value.filter(Boolean)
  if (value) return [value]
  return []
}

const FILE_TYPE_PREFIX = 'file_types:'
const CODE_CATALOGS = ['mods', 'plugins']

export const ADDITIONAL_FILE_TYPES = [
  { id: 'required-resource-pack', catalogs: ['datapacks'] },
  { id: 'optional-resource-pack', catalogs: ['datapacks'] },
  { id: 'sources-jar', catalogs: CODE_CATALOGS },
  { id: 'dev-jar', catalogs: CODE_CATALOGS },
  { id: 'javadoc-jar', catalogs: CODE_CATALOGS },
  { id: 'signature', catalogs: ['mods', 'plugins', 'resourcepacks', 'datapacks', 'shaders', 'modpacks'] },
]

const FILE_TYPE_IDS = new Set(ADDITIONAL_FILE_TYPES.map((type) => type.id))

function catalogOf(path) {
  const match = String(path || '').match(/(?:^|\/)(mods|resourcepacks|datapacks|shaders|modpacks|plugins)(?:\/|$)/)
  return match ? match[1] : ''
}

export function fileTypesForCatalog(path) {
  const catalog = catalogOf(path)
  return ADDITIONAL_FILE_TYPES.filter((type) => type.catalogs.includes(catalog)).map((type) => type.id)
}

export function parseFileTypes(searchParams) {
  const ids = []
  for (const value of getAllParam(searchParams, 'l')) {
    const decoded = decodeURIComponent(String(value))
    if (!decoded.startsWith(FILE_TYPE_PREFIX)) continue
    const id = decoded.slice(FILE_TYPE_PREFIX.length)
    if (FILE_TYPE_IDS.has(id) && !ids.includes(id)) ids.push(id)
  }
  return ids
}

export function fileTypeParam(id) {
  return FILE_TYPE_PREFIX + id
}

export function replaceFileTypeParams(params, ids) {
  const kept = params.getAll('l').filter((value) => !decodeURIComponent(value).startsWith(FILE_TYPE_PREFIX))
  params.delete('l')
  kept.forEach((value) => params.append('l', value))
  ids.filter((id) => FILE_TYPE_IDS.has(id)).forEach((id) => params.append('l', fileTypeParam(id)))
}

const STORAGE_KEY = 'catalog-open-source-filter'
const STATES = new Set(['selected', 'excluded', 'none'])

export function parseOpenSourceFilter(searchParams) {
  for (const value of getAllParam(searchParams, 'l')) {
    const decoded = decodeURIComponent(String(value))
    if (decoded === 'open_source:true') return 'selected'
    if (decoded === 'open_source:false' || decoded === 'open_source!=true') return 'excluded'
  }
  return 'none'
}

export function excludeOpenSourceParam(pathname = '') {
  const path = String(pathname)
  if (path.includes('plugin') || path.includes('modpack')) return 'open_source!=true'
  return 'open_source:false'
}

export function appendOpenSourceParams(params, state, pathname) {
  if (state === 'selected') params.append('l', 'open_source:true')
  if (state === 'excluded') params.append('l', excludeOpenSourceParam(pathname))
}

export function copyOpenSourceParams(params, searchParams) {
  const seen = new Set()
  for (const value of getAllParam(searchParams, 'l')) {
    const decoded = decodeURIComponent(String(value))
    const isFileType = decoded.startsWith(FILE_TYPE_PREFIX) && FILE_TYPE_IDS.has(decoded.slice(FILE_TYPE_PREFIX.length))
    if (
      !isFileType &&
      decoded !== 'open_source:true' &&
      decoded !== 'open_source:false' &&
      decoded !== 'open_source!=true'
    ) {
      continue
    }
    if (seen.has(decoded)) continue
    seen.add(decoded)
    params.append('l', decoded)
  }
}

export function appendOpenSourceFacets(facets, searchParams) {
  const state = parseOpenSourceFilter(searchParams)
  if (state === 'selected') facets.push(['open_source:true'])
  if (state === 'excluded') facets.push(['open_source:false'])
  const fileTypes = parseFileTypes(searchParams)
  if (fileTypes.length) facets.push(fileTypes.map(fileTypeParam))
}

export function loadStoredOpenSource() {
  if (typeof window === 'undefined') return 'none'
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return STATES.has(value) ? value : 'none'
  } catch {
    return 'none'
  }
}

export function saveStoredOpenSource(state) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, STATES.has(state) ? state : 'none')
  } catch {}
}

export function isServersPath(path) {
  return /(?:^|\/)servers(?:\/|$)/.test(String(path || ''))
}
