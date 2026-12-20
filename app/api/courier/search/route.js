import { randomBytes } from 'crypto'
import { cookies } from 'next/headers'
import { isSameOrigin } from '@/lib/auth'
import { COURIER_COOKIE, COURIER_TTL_MS, putSearchDelivery } from '@/lib/courierStore'
import { MODRINTH_API } from '@/lib/modrinth'
import { checkRateLimit, getClientIp } from '@/lib/rateLimit'

const RATE_LIMIT = { limit: 30, windowMs: 60_000 }
const MAX_BYTES = 2 * 1024 * 1024
const MAX_HITS = 100
const SEARCH_URL = new URL(`${MODRINTH_API}/search`)

export const dynamic = 'force-dynamic'

function validSearchUrl(value) {
  if (typeof value !== 'string' || value.length > 4000) return false
  try {
    const url = new URL(value)
    return url.origin === SEARCH_URL.origin && url.pathname === SEARCH_URL.pathname && !url.hash
  } catch {
    return false
  }
}

function validSearchResponse(data) {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    Number.isFinite(data.total_hits) &&
    Array.isArray(data.hits) &&
    data.hits.length <= MAX_HITS &&
    data.hits.every((hit) => hit && typeof hit === 'object' && typeof hit.project_id === 'string' && typeof hit.slug === 'string')
  )
}

export async function POST(request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }

  const rate = checkRateLimit(`courier-search:${getClientIp(request)}`, RATE_LIMIT)
  if (!rate.ok) return Response.json({ error: 'rate_limit' }, { status: 429 })

  const length = Number(request.headers.get('content-length') || 0)
  if (length > MAX_BYTES) return Response.json({ error: 'too_large' }, { status: 413 })
  const text = await request.text().catch(() => '')
  if (!text || text.length > MAX_BYTES) return Response.json({ error: 'bad_request' }, { status: 400 })

  let body
  try {
    body = JSON.parse(text)
  } catch {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }
  if (!validSearchUrl(body?.url) || !validSearchResponse(body?.data)) {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }

  const cookieStore = await cookies()
  let token = cookieStore.get(COURIER_COOKIE)?.value
  if (!token || !/^[\w-]{16,64}$/.test(token)) {
    token = randomBytes(18).toString('base64url')
  }
  cookieStore.set(COURIER_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(COURIER_TTL_MS / 1000),
  })

  putSearchDelivery(token, body.url, body.data)
  return Response.json({ ok: true })
}
