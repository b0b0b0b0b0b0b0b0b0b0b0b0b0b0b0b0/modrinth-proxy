'use client'

import { useEffect, useState } from 'react'
import { isNewYearSeason } from '@/lib/newYear'
import { isHalloweenSeason } from '@/lib/halloween'
import { announceFestiveChange, festiveOff, onFestiveChange } from '@/lib/festive'
import { useT } from './I18nProvider'

const COOKIE = 'mp_festive_off'
const YEAR_SECONDS = 365 * 24 * 60 * 60

function writeFestiveCookie(off) {
  const secure = window.location.protocol === 'https:' ? '; secure' : ''
  document.cookie = off
    ? `${COOKIE}=1; path=/; max-age=${YEAR_SECONDS}; samesite=lax${secure}`
    : `${COOKIE}=; path=/; max-age=0; samesite=lax${secure}`
}

export default function FestiveToggle() {
  const t = useT()
  const [shown, setShown] = useState(false)
  const [on, setOn] = useState(true)

  useEffect(() => {
    if (!isNewYearSeason() && !isHalloweenSeason()) return undefined
    setShown(true)
    setOn(!festiveOff())
    return onFestiveChange((off) => setOn(!off))
  }, [])

  if (!shown) return null

  const toggle = () => {
    const nextOff = on
    writeFestiveCookie(nextOff)
    announceFestiveChange()
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      className="mt-4 ml-2 inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-100 px-4 py-2 text-sm font-medium text-sky-800 transition-all duration-300 hover:scale-95 hover:bg-sky-200 dark:border-sky-200/30 dark:bg-sky-200/10 dark:text-sky-100 dark:hover:bg-sky-200/20"
    >
      <span
        aria-hidden
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-emerald-500' : 'bg-gray-400'}`}
      />
      {t('set.festive')}
    </button>
  )
}
