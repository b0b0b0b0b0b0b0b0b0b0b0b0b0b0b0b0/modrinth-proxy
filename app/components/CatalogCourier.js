'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ResourceCardSkeleton from './ResourceCardSkeleton'

const ATTEMPTS_KEY = 'catalog-courier-attempts'
const ATTEMPT_WINDOW_MS = 2 * 60 * 1000
const MAX_ATTEMPTS = 2
const FETCH_TIMEOUT_MS = 12000
const REFRESH_WAIT_MS = 10000

function claimAttempt(url) {
  try {
    const now = Date.now()
    const all = JSON.parse(sessionStorage.getItem(ATTEMPTS_KEY) || '{}')
    for (const key of Object.keys(all)) {
      if (now - all[key].at > ATTEMPT_WINDOW_MS) delete all[key]
    }
    const entry = all[url] ?? { n: 0, at: now }
    if (entry.n >= MAX_ATTEMPTS) return false
    all[url] = { n: entry.n + 1, at: entry.at }
    sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify(all))
    return true
  } catch {
    return true
  }
}

const GRID_BY_DEFAULT = new Set(['resourcepacks', 'shaders'])

function savedLayout(catalog) {
  try {
    return JSON.parse(localStorage.getItem('project-list-layouts') || '{}')[catalog] || null
  } catch {
    return null
  }
}

function CatalogSkeleton({ catalog }) {
  const [layout, setLayout] = useState(GRID_BY_DEFAULT.has(catalog) ? 'grid' : 'rows')

  useEffect(() => {
    const saved = savedLayout(catalog)
    if (saved) setLayout(saved)
  }, [catalog])

  const isGrid = layout === 'grid'
  return (
    <div className={isGrid ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : 'space-y-3'} aria-busy="true">
      {Array.from({ length: isGrid ? 4 : 5 }, (_, index) => (
        <ResourceCardSkeleton key={index} variant={isGrid ? 'resourcepack' : 'default'} />
      ))}
    </div>
  )
}

export default function CatalogCourier({ url, catalog, children }) {
  const router = useRouter()
  const [state, setState] = useState(url ? 'loading' : 'failed')

  useEffect(() => {
    if (!url || !claimAttempt(url)) {
      setState('failed')
      return
    }
    setState('loading')
    let cancelled = false
    let timer = null
    ;(async () => {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
        if (!response.ok) throw new Error(String(response.status))
        const data = await response.json()
        const sent = await fetch('/api/courier/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, data }),
        })
        if (!sent.ok) throw new Error(String(sent.status))
        if (cancelled) return
        router.refresh()
        timer = setTimeout(() => {
          if (!cancelled) setState('failed')
        }, REFRESH_WAIT_MS)
      } catch {
        if (!cancelled) setState('failed')
      }
    })()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [url, router])

  return state === 'loading' ? <CatalogSkeleton catalog={catalog} /> : children
}
