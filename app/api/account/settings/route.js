import { getSessionUser, isSameOrigin, setCalmCookie, setFestiveCookie, setNewsBadgeCookie } from '@/lib/auth'
import {
  clearNotifyMutes,
  isGameLoader,
  isGameVersion,
  isServerCore,
  isUpdateChannels,
  setAccountPreference,
  setGameProfile,
  setQuietWindow,
  setUpdateChannels,
  setUserTimezone,
} from '@/lib/account'
import { getRequestLocale } from '@/lib/i18n/server'
import { isValidQuietWindow, isValidTimeZone } from '@/lib/quietHours'
import { checkRateLimit } from '@/lib/rateLimit'
import { setTelegramNotify } from '@/lib/telegramBot'
import { setDiscordNotify } from '@/lib/updateNotifier'

const RATE_LIMIT = { limit: 30, windowMs: 10 * 60 * 1000 }

export const dynamic = 'force-dynamic'

export async function POST(request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 })

  const user = await getSessionUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const rate = checkRateLimit(`account-settings:${user.id}`, RATE_LIMIT)
  if (!rate.ok) return Response.json({ error: 'rate_limit' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const changes = {
    telegram: body?.telegram,
    discord: body?.discord,
    trackDownloads: body?.trackDownloads,
    recordHistory: body?.recordHistory,
    newsBadge: body?.newsBadge,
    festive: body?.festive,
    calm: body?.calm,
    ownServer: body?.ownServer,
    quietNights: body?.quietNights,
  }
  const booleans = Object.entries(changes).filter(([, value]) => typeof value === 'boolean')
  const unmuteAll = body?.unmuteAll === true
  const profileFields = {
    loader: [body?.gameLoader, isGameLoader],
    gameVersion: [body?.gameVersion, isGameVersion],
    serverCore: [body?.serverCore, isServerCore],
    serverVersion: [body?.serverVersion, isGameVersion],
  }
  const profile = {}
  for (const [key, [value, valid]] of Object.entries(profileFields)) {
    if (value === undefined) continue
    if (value !== '' && !valid(value)) return Response.json({ error: 'bad_request' }, { status: 400 })
    profile[key] = value
  }
  const hasProfile = Object.keys(profile).length > 0
  const hasTimezone = body?.timezone !== undefined
  if (hasTimezone && !isValidTimeZone(body.timezone)) return Response.json({ error: 'bad_request' }, { status: 400 })
  const hasQuietWindow = body?.quietFrom !== undefined || body?.quietTo !== undefined
  if (hasQuietWindow && !isValidQuietWindow(body.quietFrom, body.quietTo)) {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }
  const hasChannels = body?.updateChannels !== undefined
  if (hasChannels && !isUpdateChannels(body.updateChannels)) return Response.json({ error: 'bad_request' }, { status: 400 })
  if (booleans.length === 0 && !unmuteAll && !hasProfile && !hasTimezone && !hasQuietWindow && !hasChannels) {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }
  if (hasChannels) setUpdateChannels(user.id, body.updateChannels)
  if (hasProfile) setGameProfile(user.id, profile)
  if (hasTimezone) setUserTimezone(user.id, body.timezone)
  if (hasQuietWindow) setQuietWindow(user.id, body.quietFrom, body.quietTo)

  for (const [key, value] of booleans) {
    if (key === 'telegram') setTelegramNotify(user.id, value, await getRequestLocale())
    else if (key === 'discord') {
      const result = await setDiscordNotify(user.id, value, await getRequestLocale())
      if (result !== 'ok') return Response.json({ error: `discord_${result}` }, { status: 409 })
    } else setAccountPreference(user.id, key, value)
    if (key === 'newsBadge') await setNewsBadgeCookie(value)
    if (key === 'festive') await setFestiveCookie(value)
    if (key === 'calm') await setCalmCookie(value)
  }
  if (unmuteAll) clearNotifyMutes(user.id)
  return Response.json({ ok: true })
}
