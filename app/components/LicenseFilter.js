'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  appendOpenSourceParams,
  fileTypesForCatalog,
  parseFileTypes,
  parseOpenSourceFilter,
  replaceFileTypeParams,
  saveStoredOpenSource,
} from '@/lib/openSourceFilter'
import { useT } from './I18nProvider'
import { useCatalogFilterOpen } from './CatalogFilterSection'
import { DropdownChip, FilterChip } from './FilterChips'

function Chevron({ open }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className={`filter-section-chevron h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m19 9-7 7-7-7" />
    </svg>
  )
}

function BanIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4">
      <circle cx="12" cy="12" r="10" />
      <path d="m4.9 4.9 14.2 14.2" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function useOpenSourceState() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const state = parseOpenSourceFilter(searchParams)

  useEffect(() => {
    if (state !== 'none') saveStoredOpenSource(state)
  }, [state])

  const applyState = (next) => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('l')
    params.delete('page')
    appendOpenSourceParams(params, next, pathname)
    replaceFileTypeParams(params, parseFileTypes(searchParams))
    saveStoredOpenSource(next)
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  return [state, applyState]
}

function FilePlusIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4">
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4M9 15h6M12 18v-6" />
    </svg>
  )
}

export function AdditionalFilesChip() {
  const t = useT()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const available = fileTypesForCatalog(pathname)
  if (!available.length) return null
  const selected = parseFileTypes(searchParams).filter((id) => available.includes(id))
  const all = selected.length === available.length

  const apply = (ids) => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('page')
    replaceFileTypeParams(params, ids)
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  return (
    <DropdownChip
      include
      icon={<FilePlusIcon />}
      label={t('filter.additionalFiles')}
      active={all}
      onToggle={() => apply(all ? [] : available)}
      options={available.map((id) => ({
        id,
        label: t(`filter.fileType.${id}`),
        active: selected.includes(id),
        onToggle: () => apply(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]),
      }))}
    />
  )
}

function ScaleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" className="h-4 w-4">
      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1ZM2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1ZM7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </svg>
  )
}

export function LicenseChip() {
  const t = useT()
  const [state, applyState] = useOpenSourceState()
  return (
    <FilterChip
      icon={<ScaleIcon />}
      label={t('filter.osiLicense')}
      selected={state === 'selected'}
      excluded={state === 'excluded'}
      onInclude={() => applyState(state === 'selected' ? 'none' : 'selected')}
      onExclude={() => applyState(state === 'excluded' ? 'none' : 'excluded')}
    />
  )
}

export default function LicenseFilter() {
  const t = useT()
  const [open, toggleOpen] = useCatalogFilterOpen('license')
  const [state, applyState] = useOpenSourceState()

  return (
    <div data-filter-section="license" className="overflow-hidden rounded-xl card-glass bg-modrinth-dark">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggleOpen}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <h3 className="m-0 flex-1 text-sm font-semibold text-gray-300">{t('filter.license')}</h3>
        <Chevron open={open} />
      </button>
      {open && (
        <div className="filter-section-body px-3 pb-3">
          <div className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => applyState(state === 'selected' ? 'none' : 'selected')}
              className={`flex min-w-0 flex-1 items-center gap-2 truncate rounded-xl px-2 py-1.5 text-left text-sm font-semibold transition-all ${
                state === 'selected'
                  ? 'bg-modrinth-green/25 text-white hover:brightness-125'
                  : state === 'excluded'
                    ? 'bg-red-500/15 text-red-400'
                    : 'bg-transparent text-gray-400 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{t('filter.openSource')}</span>
              {state === 'selected' && <CheckIcon />}
              {state === 'excluded' && <BanIcon />}
            </button>
            <button
              type="button"
              aria-label={t('filter.exclude')}
              onClick={() => applyState(state === 'excluded' ? 'none' : 'excluded')}
              className={`rounded-xl px-2 py-1 text-gray-500 transition-all hover:bg-gray-800 hover:text-red-400 ${
                state === 'excluded' ? 'text-red-400' : ''
              }`}
            >
              <BanIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
