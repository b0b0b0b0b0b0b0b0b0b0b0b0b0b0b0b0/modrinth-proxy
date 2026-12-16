import { compareMinecraftVersionsDesc } from './minecraftVersionSort'

export const BM_LAUNCHER_SITE_URL = 'https://playbm.app/#download'

const BM_LAUNCHER_TYPE_BY_ROUTE = {
  mod: 'mod',
  modpack: 'modpack',
  resourcepack: 'resourcepack',
  shader: 'shader',
}

function buildBmLauncherUri(action, params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, String(value))
  }
  return `bmlauncher://${action}?${search.toString()}`
}

export function bmLauncherTypeForRoute(route) {
  return BM_LAUNCHER_TYPE_BY_ROUTE[route] || null
}

export function bmLauncherInstallUri({ project, type, version, title }) {
  return buildBmLauncherUri('install', { project, type, version, title })
}

export function bmLauncherPlayUri({ server, version, title }) {
  return buildBmLauncherUri('play', { server, version, title })
}

const RELEASE_VERSION = /^\d+(\.\d+)+$/

export function bmLauncherServerVersion(resource) {
  const content = resource?.minecraft_java_server?.content
  const recommended = content?.recommended_game_version
  if (recommended && RELEASE_VERSION.test(recommended)) return recommended
  const known = content?.supported_game_versions || resource?.game_versions || []
  return [...known].filter((v) => RELEASE_VERSION.test(v)).sort(compareMinecraftVersionsDesc)[0] || null
}
