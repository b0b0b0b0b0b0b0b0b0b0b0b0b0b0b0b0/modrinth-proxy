'use client'

import { useEffect, useState } from 'react'
import StyledTooltip from './StyledTooltip'
import { useT } from './I18nProvider'

const STORAGE_KEY = 'project-list-layouts'
const EVENT = 'layout-settings-changed'
const GRID_BY_DEFAULT = new Set(['shaders', 'resourcepacks'])

function readLayout(catalog) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    if (saved?.[catalog] === 'grid' || saved?.[catalog] === 'rows') return saved[catalog]
  } catch {}
  return GRID_BY_DEFAULT.has(catalog) ? 'grid' : 'rows'
}

function writeLayout(catalog, mode) {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
  } catch {}
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, [catalog]: mode }))
  window.dispatchEvent(new Event(EVENT))
}

function RowsIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-5 w-5">
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
      <path d="M14 4h7M14 9h7M14 15h7M14 20h7" />
    </svg>
  )
}

function GridIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-5 w-5">
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </svg>
  )
}

export default function LayoutToggle({ catalog }) {
  const t = useT()
  const [mode, setMode] = useState(GRID_BY_DEFAULT.has(catalog) ? 'grid' : 'rows')

  useEffect(() => {
    const sync = () => setMode(readLayout(catalog))
    sync()
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [catalog])

  const isGrid = mode === 'grid'
  const label = isGrid ? t('settings.grid') : t('settings.list')

  return (
    <StyledTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          const next = isGrid ? 'rows' : 'grid'
          setMode(next)
          writeLayout(catalog, next)
        }}
        className="glass-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
      >
        {isGrid ? <GridIcon /> : <RowsIcon />}
      </button>
    </StyledTooltip>
  )
}
