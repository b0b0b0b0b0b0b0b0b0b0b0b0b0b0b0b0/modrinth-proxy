import { NextResponse } from 'next/server'
import { isPhantomCrawlerPath } from './lib/relativeContentUrls'
import { LOCALE_COOKIE } from './lib/i18n/config'
import { resolveLocale } from './lib/i18n/resolveLocale'

const SERVER_LANGUAGE_BY_LOCALE = { orv: 'ru', be: 'ru' }

function addDefaultServerLanguage(url, request) {
  if (url.pathname !== '/discover/servers' || url.searchParams.has('sl')) return
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value
  const accept = request.headers.get('accept-language')
  if (!cookie && !accept) return
  const locale = resolveLocale(cookie, accept)
  url.searchParams.append('sl', SERVER_LANGUAGE_BY_LOCALE[locale] || locale)
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl

  if (isPhantomCrawlerPath(pathname)) {
    return new NextResponse(null, {
      status: 410,
      headers: { 'Cache-Control': 'public, max-age=86400' },
    })
  }
  
  const redirects = {
    '/mods': '/discover/mods',
    '/resourcepacks': '/discover/resourcepacks',
    '/datapacks': '/discover/datapacks',
    '/shaders': '/discover/shaders',
    '/modpacks': '/discover/modpacks',
    '/plugins': '/discover/plugins',
    '/servers': '/discover/servers',
  }
  
  for (const [oldPath, newPath] of Object.entries(redirects)) {
    if (pathname === oldPath || pathname.startsWith(oldPath + '/')) {
      const newPathname = pathname.replace(oldPath, newPath)
      const newUrl = new URL(newPathname + search, request.url)
      if (newPath === '/discover/servers' && !newUrl.searchParams.has('sst')) {
        newUrl.searchParams.set('sst', 'online')
        addDefaultServerLanguage(newUrl, request)
      }
      return NextResponse.redirect(newUrl, 308)
    }
  }

  if (pathname === '/discover/servers' && !request.nextUrl.searchParams.has('sst')) {
    const newUrl = new URL(request.url)
    newUrl.searchParams.set('sst', 'online')
    addDefaultServerLanguage(newUrl, request)
    return NextResponse.redirect(newUrl, 307)
  }

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-modrinth-pathname', pathname + search)
  return NextResponse.next({
    request: { headers: requestHeaders },
  })
}

export const config = {
  matcher: [
    '/banner.webp',
    '/ads/:path*',
    '/mods/:path*',
    '/resourcepacks/:path*',
    '/datapacks/:path*',
    '/shaders/:path*',
    '/modpacks/:path*',
    '/plugins/:path*',
    '/servers/:path*',
    '/discover/servers',
    '/mod/:path*',
    '/plugin/:path*',
    '/modpack/:path*',
    '/resourcepack/:path*',
    '/shader/:path*',
    '/datapack/:path*',
    '/server/:path*',
    '/project/:path*',
    '/api/:path*',
  ],
}
