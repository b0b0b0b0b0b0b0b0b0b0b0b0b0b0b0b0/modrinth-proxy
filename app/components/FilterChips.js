'use client'

import { useEffect, useState } from 'react'
import { useT } from './I18nProvider'

export function BanIcon({ className = 'h-4 w-4' }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className={`${className} shrink-0`}>
      <circle cx="12" cy="12" r="10" />
      <path d="m4.9 4.9 14.2 14.2" />
    </svg>
  )
}

export function ChipChevron({ open }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="m19 9-7 7-7-7" />
    </svg>
  )
}

function chipTone(selected, excluded) {
  if (selected) return 'bg-modrinth-green/20! text-white'
  if (excluded) return 'bg-red-500/15! text-red-400'
  return 'text-gray-300'
}

export function FilterChip({ icon, label, selected = false, excluded = false, onInclude, onExclude }) {
  const t = useT()
  return (
    <div className={`glass-chip inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-lg text-sm font-semibold ${chipTone(selected, excluded)}`}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onInclude}
        className={`flex min-w-0 items-center gap-1.5 px-2 transition-colors ${selected || excluded ? '' : 'hover:bg-white/5 hover:text-white'}`}
      >
        {icon ? <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">{icon}</span> : null}
        <span className={`truncate ${excluded ? 'line-through decoration-red-400/60' : ''}`}>{label}</span>
      </button>
      {onExclude ? (
        <button
          type="button"
          aria-label={t('filter.exclude')}
          title={t('filter.exclude')}
          aria-pressed={excluded}
          onClick={onExclude}
          className={`flex items-center px-1.5 shadow-[inset_1px_0_0_rgb(255_255_255/0.07)] transition-colors ${
            excluded ? 'text-red-400' : 'text-gray-500 hover:bg-white/5 hover:text-red-400'
          }`}
        >
          <BanIcon />
        </button>
      ) : null}
    </div>
  )
}

export function MoreToggle({ expanded, hidden, onClick, className = '' }) {
  const t = useT()
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onClick}
      className={`inline-flex h-7 items-center px-2 text-sm font-semibold text-gray-400 transition-colors hover:text-white ${className}`}
    >
      {expanded ? t('filter.less') : hidden > 0 ? t('filter.nMore', { n: hidden }) : t('filter.more')}
    </button>
  )
}

const EXPANDED_KEY = 'catalog-filter-expanded'
const EXPANDED_EVENT = 'catalog-filter-expanded'
const EXPANDED_STYLE_ID = 'filter-expanded'

function safeKey(key) {
  return String(key).replace(/[^a-zA-Z0-9_-]/g, '')
}

function readExpanded() {
  try {
    const list = JSON.parse(localStorage.getItem(EXPANDED_KEY) || '[]')
    return Array.isArray(list) ? list.map(safeKey).filter(Boolean) : []
  } catch {
    return []
  }
}

export function expandedFilterCss(keys) {
  return keys
    .map(safeKey)
    .filter(Boolean)
    .map((key) => {
      const scope = `[data-expand="${key}"]`
      return `${scope} .chip-extra{display:contents}${scope} .chip-more{display:none}${scope} .chip-less{display:inline-flex}${scope} .chip-less-row{display:flex}${scope} .chip-scroll{max-height:14rem;overflow-y:auto;padding-right:.25rem}`
    })
    .join('')
}

function writeExpanded(keys) {
  localStorage.setItem(EXPANDED_KEY, JSON.stringify(keys))
  const css = expandedFilterCss(keys)
  let style = document.getElementById(EXPANDED_STYLE_ID)
  if (!css) {
    style?.remove()
  } else {
    if (!style) {
      style = document.createElement('style')
      style.id = EXPANDED_STYLE_ID
      document.head.appendChild(style)
    }
    style.textContent = css
  }
  window.dispatchEvent(new Event(EXPANDED_EVENT))
}

export function useRememberedExpanded(key) {
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!key) return
    const sync = () => setExpanded(readExpanded().includes(safeKey(key)))
    sync()
    window.addEventListener(EXPANDED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EXPANDED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [key])

  const set = (next) => {
    setExpanded(next)
    if (!key) return
    try {
      const list = readExpanded().filter((item) => item !== safeKey(key))
      writeExpanded(next ? [...list, safeKey(key)] : list)
    } catch {}
  }

  return [expanded, set]
}

function RememberedToggle({ expanded, hidden, onToggle, className = '' }) {
  const t = useT()
  const base = `h-7 items-center px-2 text-sm font-semibold text-gray-400 transition-colors hover:text-white ${className}`
  return (
    <>
      <button type="button" aria-expanded={expanded} onClick={() => onToggle(true)} className={`chip-more inline-flex ${base}`}>
        {hidden > 0 ? t('filter.nMore', { n: hidden }) : t('filter.more')}
      </button>
      <button type="button" aria-expanded={expanded} onClick={() => onToggle(false)} className={`chip-less ${base}`}>
        {t('filter.less')}
      </button>
    </>
  )
}

export function ChipList({ items, limit, renderItem, storageKey = null }) {
  const [expanded, setExpanded] = useRememberedExpanded(storageKey)
  const collapsible = Number.isFinite(limit) && items.length > limit

  if (collapsible && storageKey) {
    return (
      <div data-expand={safeKey(storageKey)} className="flex flex-wrap items-center gap-1.5">
        {items.map((item, index) =>
          index < limit ? renderItem(item) : (
            <span key={item.id ?? index} className="chip-extra">{renderItem(item)}</span>
          ),
        )}
        <RememberedToggle expanded={expanded} hidden={items.length - limit} onToggle={setExpanded} />
      </div>
    )
  }

  const shown = collapsible && !expanded ? items.slice(0, limit) : items
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map(renderItem)}
      {collapsible ? (
        <MoreToggle expanded={expanded} hidden={items.length - limit} onClick={() => setExpanded(!expanded)} />
      ) : null}
    </div>
  )
}

export function FilterGroup({ title, children, className = '' }) {
  return (
    <section className={className}>
      <h3 className="m-0 mb-2 text-base font-bold text-white">{title}</h3>
      {children}
    </section>
  )
}

export function FilterCard({ children }) {
  return <div className="flex flex-col gap-5 rounded-xl card-glass bg-modrinth-dark p-4">{children}</div>
}

export function FilterSubheading({ children }) {
  return <h4 className="m-0 mb-1.5 text-sm font-semibold text-gray-400">{children}</h4>
}

export function SearchField({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-700 bg-gray-800 py-2 pl-9 pr-3 text-sm text-white placeholder-gray-500 transition-colors focus:outline-hidden"
      />
      <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m21 21-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0" />
      </svg>
    </div>
  )
}

export function VersionChips({ release, full, selected, onToggle, showAll, onShowAll, limit = 7, hint = null }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useRememberedExpanded('gameVersion')
  const source = showAll ? full : release
  const needle = query.trim().toLowerCase()
  const matches = needle ? source.filter((version) => version.toLowerCase().includes(needle)) : source
  const collapsible = !needle && matches.length > limit

  const versionButton = (version) => {
    const active = selected.includes(version)
    return (
      <button
        key={version}
        type="button"
        aria-pressed={active}
        onClick={() => onToggle(version)}
        className={`glass-chip h-7 truncate rounded-lg px-1 text-sm font-semibold ${active ? 'bg-modrinth-green/20! text-white' : 'text-gray-300 hover:text-white'}`}
      >
        {version}
      </button>
    )
  }

  return (
    <div data-expand="gameVersion" className="flex flex-col gap-2">
      {hint ? (
        <div className="flex gap-2 text-sm text-gray-400">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-blue-400">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
          <span>{hint}</span>
        </div>
      ) : null}
      <SearchField value={query} onChange={setQuery} placeholder={t('filter.search')} />
      <div className={`grid grid-cols-4 gap-1.5 ${collapsible ? 'chip-scroll custom-scrollbar' : 'max-h-56 overflow-y-auto custom-scrollbar pr-1'}`}>
        {matches.map((version, index) =>
          collapsible && index >= limit && !selected.includes(version) ? (
            <span key={version} className="chip-extra">{versionButton(version)}</span>
          ) : versionButton(version),
        )}
        {collapsible ? (
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(true)} className="chip-more inline-flex h-7 items-center justify-center px-2 text-sm font-semibold text-gray-400 transition-colors hover:text-white">
            {t('filter.more')}
          </button>
        ) : null}
      </div>
      {collapsible ? (
        <div className="chip-less-row items-center justify-between">
          <button type="button" onClick={onShowAll} className="group flex items-center gap-2 text-sm text-gray-400 transition-colors hover:text-white">
            <span className={`glass-check flex h-4 w-4 items-center justify-center rounded ${showAll ? 'bg-modrinth-green' : ''}`}>
              {showAll ? (
                <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : null}
            </span>
            {t('filter.showAllVersions')}
          </button>
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(false)} className="inline-flex h-7 items-center px-2 text-sm font-semibold text-gray-400 transition-colors hover:text-white">
            {t('filter.less')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function DropdownChip({ icon, label, active, onToggle, options, include = false }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const anyChild = options?.some((option) => option.active)
  const on = include ? 'bg-modrinth-green/20! text-white' : 'bg-red-500/15! text-red-400'
  const partial = include ? 'text-white' : 'text-red-300'
  const mark = include ? 'text-modrinth-green' : 'text-red-400'
  return (
    <>
      <div className={`glass-chip inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-lg text-sm font-semibold ${active ? on : anyChild ? partial : 'text-gray-300'}`}>
        <button
          type="button"
          aria-pressed={active}
          onClick={onToggle}
          className={`flex min-w-0 items-center gap-1.5 px-2 transition-colors ${active ? '' : 'hover:bg-white/5 hover:text-white'}`}
        >
          <span className={active || anyChild ? mark : 'text-gray-500'}>{icon}</span>
          <span className="truncate">{label}</span>
        </button>
        {options?.length ? (
          <button
            type="button"
            aria-label={open ? t('disc.hide') : t('disc.show')}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="flex items-center px-1.5 text-gray-500 shadow-[inset_1px_0_0_rgb(255_255_255/0.07)] transition-colors hover:bg-white/5 hover:text-white"
          >
            <ChipChevron open={open} />
          </button>
        ) : null}
      </div>
      {open && options?.length ? (
        <div className="ml-2 flex basis-full flex-wrap gap-1.5 py-0.5 pl-3 shadow-[inset_1px_0_0_rgb(255_255_255/0.12)]">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={option.active}
              onClick={option.onToggle}
              className={`glass-chip inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold ${
                option.active ? on : 'text-gray-300 hover:text-white'
              }`}
            >
              {option.active && !include ? <BanIcon /> : null}
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
}

const ENVIRONMENT_OPTIONS = [
  {
    id: 'client',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4">
        <rect width="20" height="14" x="2" y="3" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </svg>
    ),
  },
  {
    id: 'server',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4">
        <path d="M22 12H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11M6 16h.01M10 16h.01" />
      </svg>
    ),
  },
]

export function EnvironmentChips({ value, onChange }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {ENVIRONMENT_OPTIONS.map((env) => (
        <FilterChip
          key={env.id}
          icon={env.icon}
          label={t(`filter.env.${env.id}`)}
          selected={value === env.id}
          onInclude={() => onChange(value === env.id ? '' : env.id)}
        />
      ))}
    </div>
  )
}
