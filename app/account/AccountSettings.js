'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useI18n, useT } from '../components/I18nProvider'
import { intlLocale } from '@/lib/i18n/config'
import { loadTimeZoneCities, timeZoneOption, timeZoneOptions } from '@/lib/timeZones'
import { signInWithTelegram } from '@/lib/telegramPopup'
import GamePicker from './GamePicker'
import ZoneClock from './ZoneClock'
import StyledTooltip from '../components/StyledTooltip'
import QuietDayBar from './QuietDayBar'
import {
  DAY_MINUTES,
  QUIET_STEP,
  isValidQuietWindow,
  msUntilQuietEnd,
  normalizeQuietWindow,
  quietLength,
} from '@/lib/quietHours'
import { useMinecraftVersions } from '../hooks/useMinecraftVersions'
import { rememberProfileField } from '@/lib/gameProfileSync'
import {
  getLoaderDisplayName,
  resolveLoader,
  PROFILE_MOD_LOADER_IDS,
  PROFILE_MOD_LOADER_MAIN,
  PROFILE_SERVER_CORE_IDS,
  PROFILE_SERVER_CORE_MAIN,
} from '@/lib/loaders'
import { NEWS_BADGE_EVENT } from '../components/NewsCounter'
import { onSoundsMutedChange, playChime, playPoof, setSoundsMuted, soundsMuted } from '../components/softSounds'
import { isHalloweenSeason, onGhostTurboChange, readGhostTurbo, setGhostTurbo } from '@/lib/halloween'
import { isNewYearSeason, onSnowTurboChange, readSnowTurbo, setSnowTurbo } from '@/lib/newYear'
import { ClearFavoritesButton, ClearHistoryButton } from './FavoriteActions'
import { announceFestiveChange, onFestiveChange } from '@/lib/festive'

function loaderOption(id) {
  const loader = resolveLoader(id)
  return { value: id, label: getLoaderDisplayName(id), icon: loader.icon, color: loader.color }
}

const PROFILE_PAYLOAD ={ loader: 'gameLoader', gameVersion: 'gameVersion', serverCore: 'serverCore', serverVersion: 'serverVersion' }

const LINK_BUTTON =
  'inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-modrinth-green px-2.5 py-1.5 text-xs font-bold leading-none text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'
const GHOST_BUTTON =
  'inline-flex shrink-0 items-center justify-center rounded-lg border border-gray-800 px-2.5 py-1.5 text-xs font-semibold leading-none text-gray-400 transition-colors hover:border-modrinth-green/50 hover:text-white disabled:opacity-50'

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${checked ? 'bg-modrinth-green' : 'bg-gray-700'}`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : ''}`}
      />
    </button>
  )
}

function Setting({ title, hint, nested, wide, children }) {
  return (
    <div
      className={`flex gap-4 ${
        wide ? 'flex-col items-stretch gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4' : 'items-center justify-between'
      } ${nested ? 'py-2' : 'py-3'}`}
    >
      <div className="min-w-0">
        <div className={`${nested ? 'text-[13px]' : 'text-sm'} font-semibold text-white`}>{title}</div>
        {hint ? <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-500">{hint}</p> : null}
      </div>
      {children}
    </div>
  )
}

export function SettingsCard({ title, hint, children }) {
  return (
    <section className="universal-card settings-section">
      <h2 className="text-xl font-bold text-white mb-1">{title}</h2>
      {hint ? <p className="text-gray-400 mb-2 text-xs md:text-sm">{hint}</p> : null}
      <div className="divide-y divide-gray-800">{children}</div>
    </section>
  )
}

function ErrorLine({ error }) {
  return error ? (
    <p className="mt-2 text-xs text-amber-600 dark:text-amber-400" role="alert">
      {error}
    </p>
  ) : null
}

function useAccountSave() {
  const t = useT()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [errorFor, setErrorFor] = useState(null)

  const save = async (key, payload, apply, revert, errorKeys = {}) => {
    if (busy) return false
    setBusy(key)
    setError('')
    setErrorFor(key)
    apply()
    try {
      const response = await fetch('/api/account/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        revert()
        const code = (await response.json().catch(() => null))?.error
        setError(t(errorKeys[code] || 'account.errGeneric'))
        return false
      }
      return true
    } catch {
      revert()
      setError(t('account.errGeneric'))
      return false
    } finally {
      setBusy(null)
    }
  }

  const setGeneralError = (value) => {
    setErrorFor(null)
    setError(value)
  }

  return { busy, setBusy, error, setError: setGeneralError, errorFor, save }
}

export function GameSettings({ game }) {
  const t = useT()
  const { busy, error, save } = useAccountSave()
  const [profile, setProfile] = useState(game.chosen)
  const { release: gameVersions, full: allGameVersions } = useMinecraftVersions()
  const [ownServer, setOwnServer] = useState(game.ownServer)

  const toggleOwnServer = () => {
    if (!ownServer) {
      save(
        'ownServer',
        { ownServer: true },
        () => setOwnServer(true),
        () => setOwnServer(false),
      )
      return
    }
    const previous = { serverCore: profile.serverCore, serverVersion: profile.serverVersion }
    save(
      'ownServer',
      { ownServer: false, serverCore: '', serverVersion: '' },
      () => {
        setOwnServer(false)
        setProfile((current) => ({ ...current, serverCore: '', serverVersion: '' }))
      },
      () => {
        setOwnServer(true)
        setProfile((current) => ({ ...current, ...previous }))
      },
    ).then((ok) => {
      if (!ok) return
      rememberProfileField('serverCore', '')
      rememberProfileField('serverVersion', '')
    })
  }

  return (
    <section className="universal-card settings-section">
      <h2 className="text-xl font-bold text-white mb-1">{t('set.gameTitle')}</h2>
      <p className="text-gray-400 text-xs md:text-sm">{t('set.gameHint')}</p>
      {[
        { title: t('set.modsTitle'), core: 'loader', version: 'gameVersion', coreLabel: t('set.loader'), versionLabel: t('set.gameVersion'), coreHelp: t('set.loaderHelp'), versionHelp: t('set.gameVersionHelp'), cores: PROFILE_MOD_LOADER_IDS, main: PROFILE_MOD_LOADER_MAIN },
        { title: t('set.pluginsTitle'), core: 'serverCore', version: 'serverVersion', coreLabel: t('set.serverCore'), versionLabel: t('set.serverVersion'), coreHelp: t('set.serverCoreHelp'), versionHelp: t('set.serverVersionHelp'), cores: PROFILE_SERVER_CORE_IDS, main: PROFILE_SERVER_CORE_MAIN, server: true },
      ].map((group) => (
        <div key={group.core} className="mt-5">
          {group.server ? (
            <div className="flex items-center justify-between gap-4 border-t border-gray-800 pt-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">{t('set.ownServer')}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{t('set.ownServerHint')}</p>
              </div>
              <Switch
                checked={ownServer}
                label={t('set.ownServer')}
                disabled={Boolean(busy)}
                onChange={toggleOwnServer}
              />
            </div>
          ) : (
            <div className="mb-2 text-sm font-semibold text-white">{group.title}</div>
          )}
          {group.server && !ownServer ? null : (
          <div className={`grid gap-3 sm:grid-cols-2 ${group.server ? 'mt-3' : ''}`}>
            {[
              {
                key: group.core,
                label: group.coreLabel,
                help: group.coreHelp,
                options: [
                  ...group.main.map(loaderOption),
                  { section: t('set.moreOptions') },
                  ...group.cores.filter((id) => !group.main.includes(id)).map(loaderOption),
                ],
                hint: game.guess[group.core] ? getLoaderDisplayName(game.guess[group.core]) : null,
              },
              {
                key: group.version,
                label: group.versionLabel,
                help: group.versionHelp,
                options: gameVersions.map((version) => ({ value: version, label: version })),
                allOptions: [
                  ...(profile[group.version] && !allGameVersions.includes(profile[group.version])
                    ? [{ value: profile[group.version], label: profile[group.version] }]
                    : []),
                  ...allGameVersions.map((version) => ({ value: version, label: version })),
                ],
                hint: game.guess[group.version] || null,
              },
            ].map((field) => (
              <GamePicker
                key={field.key}
                label={field.label}
                help={field.help}
                value={profile[field.key]}
                disabled={Boolean(busy)}
                searchPlaceholder={field.key === group.version ? t('set.versionSearch') : t('set.find')}
                emptyText={field.key === group.version ? t('set.versionNotFound') : t('set.nothingFound')}
                options={[{ value: '', label: t('set.auto'), hint: field.hint }, ...field.options]}
                allOptions={field.allOptions ? [{ value: '', label: t('set.auto'), hint: field.hint }, ...field.allOptions] : undefined}
                onChange={(next) =>
                  save(
                    field.key,
                    { [PROFILE_PAYLOAD[field.key]]: next },
                    () => setProfile((current) => ({ ...current, [field.key]: next })),
                    () => setProfile((current) => ({ ...current, [field.key]: profile[field.key] })),
                  ).then((ok) => ok && rememberProfileField(PROFILE_PAYLOAD[field.key], next))
                }
              />
            ))}
          </div>
          )}
        </div>
      ))}
      {Object.values(game.guess).some(Boolean) || Object.values(profile).some(Boolean) ? null : (
        <p className="mt-3 text-[11px] text-gray-600 dark:text-gray-500">{t('set.notGuessed')}</p>
      )}
      <ErrorLine error={error} />
    </section>
  )
}

function clockLabel(minutes, locale) {
  const hour = Math.floor(minutes / 60) % 24
  const minute = String(minutes % 60).padStart(2, '0')
  if (locale.toLowerCase().startsWith('en')) return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`
  return `${String(hour).padStart(2, '0')}:${minute}`
}

function quietTimeOptions(locale, isAllowed = () => true) {
  const options = []
  for (let minutes = 0; minutes < DAY_MINUTES; minutes += QUIET_STEP) {
    if (isAllowed(minutes)) options.push({ value: String(minutes), label: clockLabel(minutes, locale) })
  }
  return options
}

function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

const CHANNEL_ROWS = [
  { id: 'release', title: 'version.release', hint: 'set.channelReleaseHint' },
  { id: 'beta', title: 'version.beta', hint: 'set.channelBetaHint' },
  { id: 'alpha', title: 'version.alpha', hint: 'set.channelAlphaHint' },
]

export function NotificationSettings({ telegram, discord, trackDownloads: initialTrack, updateChannels: initialChannels, mutedCount }) {
  const t = useT()
  const router = useRouter()
  const { busy, setBusy, error, setError, errorFor, save } = useAccountSave()
  const discordError = errorFor === 'discord' ? error : ''
  const discordBlocked = Boolean(discordError) && discordError === t('dcdm.dmFailed')
  const toggleDiscord = (next) =>
    save(
      'discord',
      { discord: next },
      () => setDiscordNotify(next),
      () => setDiscordNotify(!next),
      { discord_blocked: 'dcdm.dmFailed', discord_failed: 'dcdm.dmNoAnswer' },
    )
  const [notify, setNotify] = useState(telegram.notify)
  const [discordNotify, setDiscordNotify] = useState(discord.notify)
  const [trackDownloads, setTrackDownloads] = useState(initialTrack)
  const [channels, setChannels] = useState(initialChannels)
  const toggleChannel = (id) => {
    const previous = channels
    const next = CHANNEL_ROWS.map((row) => row.id).filter((type) => (type === id) !== previous.includes(type))
    if (next.length === 0) return
    save('channels', { updateChannels: next }, () => setChannels(next), () => setChannels(previous)).then(
      (ok) => ok && router.refresh(),
    )
  }
  const [quiet, setQuiet] = useState(telegram.quiet)
  const [timezone, setTimezone] = useState(telegram.timezone || '')
  const [savedWindow, setSavedWindow] = useState(() => normalizeQuietWindow(telegram.quietFrom, telegram.quietTo))
  const [draftWindow, setDraftWindow] = useState(null)
  const quietWindow = draftWindow || savedWindow
  const [, setClockTick] = useState(0)
  const { locale } = useI18n()
  const [mounted, setMounted] = useState(false)
  const [deviceZone, setDeviceZone] = useState('')
  const [zoneCities, setZoneCities] = useState(null)
  const zones = useMemo(() => {
    if (!mounted || !zoneCities) return []
    const list = timeZoneOptions(intlLocale(locale), zoneCities)
    if (!timezone || list.some((option) => option.value === timezone)) return list
    return [timeZoneOption(timezone, intlLocale(locale), zoneCities), ...list]
  }, [mounted, locale, timezone, zoneCities])

  useEffect(() => {
    let alive = true
    loadTimeZoneCities(intlLocale(locale))
      .then((cities) => alive && setZoneCities(cities))
      .catch(() => alive && setZoneCities({}))
    return () => {
      alive = false
    }
  }, [locale])

  useEffect(() => {
    setMounted(true)
    setDeviceZone(browserTimeZone())
    if (!telegram.timezone) setTimezone(browserTimeZone())
  }, [telegram.timezone])

  useEffect(() => {
    const timer = window.setInterval(() => setClockTick((value) => value + 1), 30 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  const appLocale = intlLocale(locale)
  const fromOptions = useMemo(() => quietTimeOptions(appLocale), [appLocale])
  const toOptions = useMemo(
    () => quietTimeOptions(appLocale, (minutes) => isValidQuietWindow(quietWindow.from, minutes)),
    [appLocale, quietWindow.from],
  )

  const saveQuietWindow = (next) => {
    const previous = savedWindow
    save('quietWindow', { quietFrom: next.from, quietTo: next.to }, () => setSavedWindow(next), () => setSavedWindow(previous))
  }

  const pickQuietFrom = (value) => {
    const from = Number(value)
    const to = isValidQuietWindow(from, quietWindow.to) ? quietWindow.to : (from + 7 * 60) % DAY_MINUTES
    saveQuietWindow({ from, to })
  }

  const pickQuietTo = (value) => saveQuietWindow({ from: quietWindow.from, to: Number(value) })

  const commitQuietWindow = (next) => {
    setDraftWindow(null)
    if (next.from !== savedWindow.from || next.to !== savedWindow.to) saveQuietWindow(next)
  }

  let quietStatus = ''
  if (mounted && quiet && timezone) {
    try {
      const left = msUntilQuietEnd(timezone, quietWindow.from, quietWindow.to)
      quietStatus = left > 0
        ? t('tg.quietNowOn', { t: clockLabel(quietWindow.to, appLocale) })
        : t('tg.quietNowOff', { t: clockLabel(quietWindow.from, appLocale) })
    } catch {}
  }
  const quietHours = new Intl.NumberFormat(appLocale, { maximumFractionDigits: 1 }).format(
    quietLength(quietWindow.from, quietWindow.to) / 60,
  )

  const toggleQuiet = () =>
    save(
      'quiet',
      quiet ? { quietNights: false } : { quietNights: true, ...(timezone ? { timezone } : {}) },
      () => setQuiet(!quiet),
      () => setQuiet(quiet),
    )

  const pickTimezone = (next) => {
    if (!next) return
    const previous = timezone
    save('timezone', { timezone: next }, () => setTimezone(next), () => setTimezone(previous))
  }

  const linkTelegram = async () => {
    if (busy) return
    setBusy('link')
    setError('')
    const outcome = await signInWithTelegram(telegram.botId, null)
    setBusy(null)
    if (outcome.result === 'linked' || outcome.result === 'session') router.refresh()
    else if (outcome.result === 'error') {
      setError(t(outcome.error === 'taken' ? 'account.telegramTaken' : 'account.errTelegram'))
    }
  }

  return (
    <>
      {telegram.botId ? (
        <SettingsCard title="Telegram">
          <Setting title={t('tg.notifyTitle')} hint={t(telegram.linked ? 'tg.notifyHint' : 'tg.notifyNeedLink')}>
            {telegram.linked ? (
              <Switch
                checked={notify}
                label={t('tg.notifyTitle')}
                disabled={Boolean(busy)}
                onChange={() => save('notify', { telegram: !notify }, () => setNotify(!notify), () => setNotify(notify))}
              />
            ) : (
              <button type="button" onClick={linkTelegram} disabled={Boolean(busy)} className={LINK_BUTTON}>
                {t('account.telegramLink')}
              </button>
            )}
          </Setting>
        </SettingsCard>
      ) : null}

      {discord.enabled ? (
        <SettingsCard title="Discord">
          <Setting title={t('dcdm.notifyTitle')} hint={t(discord.linked ? 'dcdm.notifyHint' : 'dcdm.notifyNeedLink')}>
            {discord.linked ? (
              <Switch
                checked={discordNotify}
                label={t('dcdm.notifyTitle')}
                disabled={Boolean(busy)}
                onChange={() => toggleDiscord(!discordNotify)}
              />
            ) : (
              <a href="/api/auth/discord" className={LINK_BUTTON}>
                {t('dcdm.link')}
              </a>
            )}
          </Setting>
          {discordBlocked ? (
            <div className="pb-3">
              <div
                role="alert"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
              >
                <div className="text-sm font-bold text-white">{t('dcdm.dmBlockedTitle')}</div>
                <p className="mt-0.5">{t('dcdm.dmBlockedLead')}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-4">
                  {discord.member ? null : (
                    <li>
                      <a href="/discord" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                        {t('dcdm.dmStepJoin')}
                      </a>
                    </li>
                  )}
                  <li>{t('dcdm.dmStepServer')}</li>
                  <li>{t('dcdm.dmStepPrivacy')}</li>
                </ol>
                <button
                  type="button"
                  onClick={() => toggleDiscord(true)}
                  disabled={Boolean(busy)}
                  className={`${LINK_BUTTON} mt-3`}
                >
                  {t('dcdm.dmRetry')}
                </button>
              </div>
            </div>
          ) : discordError ? (
            <div className="pb-3">
              <ErrorLine error={discordError} />
            </div>
          ) : null}
          {discord.member ? (
            <Setting title={t('dcdm.serverTitle')} hint={t('dcdm.serverInHint')}>
              <span className="shrink-0 text-xs font-semibold text-modrinth-green">{t('dcdm.serverIn')}</span>
            </Setting>
          ) : (
            <Setting title={t('dcdm.serverTitle')} hint={t('dcdm.serverHint')}>
              <a href="/discord" target="_blank" rel="noopener noreferrer" className={GHOST_BUTTON}>
                {t('dcdm.serverJoin')}
              </a>
            </Setting>
          )}
        </SettingsCard>
      ) : null}

      {(telegram.botId && telegram.linked && notify) || (discord.enabled && discord.linked && discordNotify) ? (
        <SettingsCard title={t('tg.quietCard')}>
          <Setting title={t('tg.quietTitle')} hint={t('tg.quietHint')}>
            <Switch checked={quiet} label={t('tg.quietTitle')} disabled={Boolean(busy) || !timezone} onChange={toggleQuiet} />
          </Setting>
          <Setting wide title={t('tg.quietWindowTitle')} hint={t('tg.quietWindowHint')}>
            <div className={`w-full shrink-0 transition-opacity sm:w-72 ${quiet ? '' : 'opacity-60'}`}>
              <div className="grid grid-cols-2 gap-2">
                <GamePicker
                  label={t('tg.quietFrom')}
                  value={String(quietWindow.from)}
                  disabled={Boolean(busy)}
                  options={fromOptions}
                  onChange={pickQuietFrom}
                />
                <GamePicker
                  label={t('tg.quietTo')}
                  value={String(quietWindow.to)}
                  disabled={Boolean(busy)}
                  options={toOptions}
                  onChange={pickQuietTo}
                />
              </div>
              <QuietDayBar
                from={quietWindow.from}
                to={quietWindow.to}
                active={quiet}
                disabled={Boolean(busy)}
                labels={{ from: t('tg.quietFrom'), to: t('tg.quietTo') }}
                formatTime={(minutes) => clockLabel(minutes, appLocale)}
                onChange={setDraftWindow}
                onCommit={commitQuietWindow}
              />
              <p className="mt-1.5 text-xs leading-snug text-gray-600 dark:text-gray-500">
                {t('tg.quietLength', { h: quietHours })}
                {quietStatus ? <span className="block text-modrinth-green/90">{quietStatus}</span> : null}
              </p>
            </div>
          </Setting>
          <Setting wide title={t('tg.timezoneTitle')} hint={t('tg.timezoneHint')}>
            <div className="w-full shrink-0 sm:w-72">
              <GamePicker
                compact
                wideMenu
                label={t('tg.timezoneTitle')}
                value={timezone}
                disabled={Boolean(busy)}
                searchPlaceholder={t('tg.timezoneSearch')}
                emptyText={t('set.nothingFound')}
                options={zones.some((option) => option.value === timezone) ? zones : [{ value: timezone, label: '…' }, ...zones]}
                onChange={pickTimezone}
              />
              <ZoneClock timeZone={timezone} locale={appLocale} />
              {deviceZone && zoneCities && deviceZone !== timezone ? (
                <StyledTooltip label={t('tg.timezoneDeviceTip')}>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => pickTimezone(deviceZone)}
                    className={`${GHOST_BUTTON} mt-2`}
                  >
                    {t('tg.timezoneDevice', { zone: timeZoneOption(deviceZone, appLocale, zoneCities).label })}
                  </button>
                </StyledTooltip>
              ) : null}
            </div>
          </Setting>
        </SettingsCard>
      ) : null}

      <SettingsCard title={t('account.updates')}>
        <Setting title={t('set.trackDownloads')} hint={t('set.trackDownloadsHint')}>
          <Switch
            checked={trackDownloads}
            label={t('set.trackDownloads')}
            disabled={Boolean(busy)}
            onChange={() =>
              save(
                'track',
                { trackDownloads: !trackDownloads },
                () => setTrackDownloads(!trackDownloads),
                () => setTrackDownloads(trackDownloads),
              ).then((ok) => ok && router.refresh())
            }
          />
        </Setting>
        <Setting title={t('set.channelsTitle')} hint={t('set.channelsHint')} />
        <div className="mb-3 ml-1 space-y-1 border-l-2 border-modrinth-green/30 pl-4">
          {CHANNEL_ROWS.map((row) => {
            const on = channels.includes(row.id)
            return (
              <Setting key={row.id} nested title={t(row.title)} hint={t(row.hint)}>
                <Switch
                  checked={on}
                  label={t(row.title)}
                  disabled={Boolean(busy) || (on && channels.length === 1)}
                  onChange={() => toggleChannel(row.id)}
                />
              </Setting>
            )
          })}
        </div>
        {mutedCount > 0 ? (
          <Setting title={t('set.mutedTitle', { n: mutedCount })} hint={t('set.mutedHint')}>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => save('unmute', { unmuteAll: true }, () => {}, () => {}).then((ok) => ok && router.refresh())}
              className={GHOST_BUTTON}
            >
              {t('set.unmuteAll')}
            </button>
          </Setting>
        ) : null}
      </SettingsCard>
      <ErrorLine error={discordError ? '' : error} />
    </>
  )
}

export function ExtrasSettings({ newsBadge: initialNewsBadge, festive: initialFestive, calm: initialCalm }) {
  const t = useT()
  const { busy, error, save } = useAccountSave()
  const [newsBadge, setNewsBadge] = useState(initialNewsBadge)
  const [festive, setFestive] = useState(initialFestive)
  const [kittenSounds, setKittenSounds] = useState(true)
  const [calm, setCalm] = useState(initialCalm)
  const [halloween, setHalloween] = useState(false)
  const [ghostTurbo, setGhostTurboState] = useState(false)
  const [newYear, setNewYear] = useState(false)
  const [snowTurbo, setSnowTurboState] = useState(false)

  useEffect(() => {
    setKittenSounds(!soundsMuted())
    return onSoundsMutedChange((muted) => setKittenSounds(!muted))
  }, [])

  useEffect(() => {
    setHalloween(isHalloweenSeason())
    setGhostTurboState(readGhostTurbo())
    return onGhostTurboChange(setGhostTurboState)
  }, [])

  useEffect(() => {
    setNewYear(isNewYearSeason())
    setSnowTurboState(readSnowTurbo())
    return onSnowTurboChange(setSnowTurboState)
  }, [])

  useEffect(
    () =>
      onFestiveChange(() => {
        setHalloween(isHalloweenSeason())
        setNewYear(isNewYearSeason())
      }),
    [],
  )

  return (
    <SettingsCard title={t('sn.extras')}>
      <div>
        <Setting title={t('set.festive')} hint={t('set.festiveHint')}>
          <Switch
            checked={festive}
            label={t('set.festive')}
            disabled={Boolean(busy)}
            onChange={() =>
              save(
                'festive',
                { festive: !festive },
                () => setFestive(!festive),
                () => setFestive(festive),
              ).then((ok) => ok && announceFestiveChange())
            }
          />
        </Setting>
        {halloween || newYear ? (
          <div className="mb-3 ml-1 space-y-1 border-l-2 border-modrinth-green/30 pl-4">
            {halloween ? (
              <Setting nested title={t('set.ghostTurbo')} hint={t('set.ghostTurboHint')}>
                <Switch
                  checked={ghostTurbo}
                  label={t('set.ghostTurbo')}
                  onChange={() => {
                    setGhostTurbo(!ghostTurbo)
                    if (!ghostTurbo) playPoof()
                  }}
                />
              </Setting>
            ) : null}
            {newYear ? (
              <Setting nested title={t('set.snowTurbo')} hint={t('set.snowTurboHint')}>
                <Switch
                  checked={snowTurbo}
                  label={t('set.snowTurbo')}
                  onChange={() => {
                    setSnowTurbo(!snowTurbo)
                    if (!snowTurbo) playChime()
                  }}
                />
              </Setting>
            ) : null}
          </div>
        ) : null}
      </div>
      <Setting title={t('set.kittenSounds')} hint={t('set.kittenSoundsHint')}>
        <Switch
          checked={kittenSounds}
          label={t('set.kittenSounds')}
          onChange={() => {
            setSoundsMuted(kittenSounds)
            if (!kittenSounds) playChime()
          }}
        />
      </Setting>
      <Setting title={t('set.calmMode')} hint={t('set.calmModeHint')}>
        <Switch
          checked={calm}
          label={t('set.calmMode')}
          disabled={Boolean(busy)}
          onChange={() =>
            save(
              'calm',
              { calm: !calm },
              () => setCalm(!calm),
              () => setCalm(calm),
            )
          }
        />
      </Setting>
      <Setting title={t('set.newsBadge')} hint={t('set.newsBadgeHint')}>
        <Switch
          checked={newsBadge}
          label={t('set.newsBadge')}
          disabled={Boolean(busy)}
          onChange={() =>
            save(
              'news',
              { newsBadge: !newsBadge },
              () => setNewsBadge(!newsBadge),
              () => setNewsBadge(newsBadge),
            ).then(() => window.dispatchEvent(new Event(NEWS_BADGE_EVENT)))
          }
        />
      </Setting>
      <ErrorLine error={error} />
    </SettingsCard>
  )
}

export function DataSettings({ recordHistory: initialRecord, counts }) {
  const t = useT()
  const { busy, error, save } = useAccountSave()
  const [recordHistory, setRecordHistory] = useState(initialRecord)

  return (
    <>
      <SettingsCard title={t('account.downloads')}>
        <Setting title={t('set.recordHistory')} hint={t('set.recordHistoryHint')}>
          <Switch
            checked={recordHistory}
            label={t('set.recordHistory')}
            disabled={Boolean(busy)}
            onChange={() =>
              save(
                'record',
                { recordHistory: !recordHistory },
                () => setRecordHistory(!recordHistory),
                () => setRecordHistory(recordHistory),
              )
            }
          />
        </Setting>
        <ErrorLine error={error} />
      </SettingsCard>

      {counts.favorites > 0 || counts.downloads > 0 ? (
        <SettingsCard title={t('set.cleanupTitle')}>
          {counts.favorites > 0 ? (
            <Setting title={t('account.favorites')} hint={t('set.clearFavoritesHint', { n: counts.favorites })}>
              <ClearFavoritesButton count={counts.favorites} />
            </Setting>
          ) : null}
          {counts.downloads > 0 ? (
            <Setting title={t('account.downloads')} hint={t('set.clearHistoryHint', { n: counts.downloads })}>
              <ClearHistoryButton count={counts.downloads} />
            </Setting>
          ) : null}
        </SettingsCard>
      ) : null}
    </>
  )
}
