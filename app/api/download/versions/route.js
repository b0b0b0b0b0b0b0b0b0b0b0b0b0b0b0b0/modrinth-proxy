import { isProjectId } from '@/lib/account'
import { isProjectBlocked } from '@/lib/contentFilter'
import { getModVersions, pruneVersionsForDownloadPicker, slimVersionsForHeader } from '@/lib/modrinth'
import { checkRateLimit, getClientIp } from '@/lib/rateLimit'

const RATE_LIMIT = { limit: 120, windowMs: 60_000 }

export const dynamic = 'force-dynamic'

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id')
  if (!isProjectId(id)) return Response.json({ error: 'bad_id' }, { status: 400 })
  if (!checkRateLimit(`download-versions:${getClientIp(request)}`, RATE_LIMIT).ok) {
    return Response.json({ error: 'rate_limit' }, { status: 429 })
  }
  if (await isProjectBlocked(null, id)) return Response.json({ error: 'not_found' }, { status: 404 })
  try {
    const versions = await getModVersions(id)
    return Response.json(slimVersionsForHeader(pruneVersionsForDownloadPicker(versions)), {
      headers: { 'Cache-Control': 'private, max-age=300' },
    })
  } catch (error) {
    return Response.json({ error: 'unavailable' }, { status: error?.status === 404 ? 404 : 503 })
  }
}
