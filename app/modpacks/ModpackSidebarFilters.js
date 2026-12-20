'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useMinecraftVersions } from '@/app/hooks/useMinecraftVersions'
import { MODPACK_LOADERS } from '@/lib/loaders'
import { CATEGORIES } from '@/lib/categories'
import { parseVersionParams, appendVersionParams } from '@/lib/catalogVersionParams'
import { appendFacetParams, parseFacetList, toggleExcluded, toggleIncluded } from '@/lib/catalogFacetParams'
import { appendDisclosureExclusionParams, catalogResetUrl, saveVisibleDisclosureExclusions } from '@/lib/disclosureExclusions'
import { copyOpenSourceParams, parseOpenSourceFilter, saveStoredOpenSource } from '@/lib/openSourceFilter'
import { copyDependentParams } from '@/lib/dependentsFilter'
import AdvancedExclusionsFilter from '@/app/components/AdvancedExclusionsFilter'
import DependencyFilter from '@/app/components/DependencyFilter'
import { ChipList, EnvironmentChips, FilterCard, FilterChip, FilterGroup, VersionChips } from '@/app/components/FilterChips'
import { useI18n } from '@/app/components/I18nProvider'
import { categoryLabel } from '@/lib/i18n/label'

const MODPACK_CATEGORIES = CATEGORIES.filter(cat => 
  ['adventure', 'challenging', 'combat', 'kitchen-sink', 'lightweight', 'magic', 'multiplayer', 'optimization', 'quests', 'technology'].includes(cat.id)
)

export default function ModpackSidebarFilters({ isMobile = false, onFilterChange, initialVersions = null }) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const searchParams = useSearchParams()
  const hookVersions = useMinecraftVersions()
  const MC_VERSIONS_RELEASE = initialVersions?.release || hookVersions.release
  const MC_VERSIONS_FULL = initialVersions?.full || hookVersions.full
  
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '')
  const [selectedVersions, setSelectedVersions] = useState(parseVersionParams(searchParams))
  const [selectedLoaders, setSelectedLoaders] = useState([])
  const [excludedLoaders, setExcludedLoaders] = useState([])
  const [selectedCategories, setSelectedCategories] = useState([])
  const [excludedCategories, setExcludedCategories] = useState([])
  const [environment, setEnvironment] = useState(searchParams.get('e') || '')
  const [showAllVersions, setShowAllVersions] = useState(false)

  useEffect(() => {
    const parsedFilters = parseFacets()
    const urlQuery = searchParams.get('q') || ''
    const urlEnvironment = searchParams.get('e') || ''
    
    setSearchQuery(urlQuery)
    setSelectedVersions(parseVersionParams(searchParams))
    setSelectedLoaders(parsedFilters.loaders)
    setExcludedLoaders(parsedFilters.excludedLoaders)
    setSelectedCategories(parsedFilters.categories)
    setExcludedCategories(parsedFilters.excludedCategories)
    setEnvironment(urlEnvironment)
  }, [searchParams])

  const parseFacets = () => {
    const g = parseFacetList(searchParams.getAll('g'))
    const f = parseFacetList(searchParams.getAll('f'))
    return {
      loaders: g.included,
      excludedLoaders: g.excluded,
      categories: f.included,
      excludedCategories: f.excluded,
    }
  }

  const updateFilters = (updates) => {
    const params = new URLSearchParams()
    
    if (updates.q !== undefined) {
      if (updates.q) params.set('q', updates.q)
    } else if (searchQuery) {
      params.set('q', searchQuery)
    }
    
    if (updates.v !== undefined) {
      appendVersionParams(params, updates.v)
    } else {
      appendVersionParams(params, parseVersionParams(searchParams))
    }

    const finalLoaders = updates.l !== undefined ? updates.l : selectedLoaders
    const finalExcludedLoaders = updates.xl !== undefined ? updates.xl : excludedLoaders
    const finalCategories = updates.c !== undefined ? updates.c : selectedCategories
    const finalExcludedCategories = updates.xc !== undefined ? updates.xc : excludedCategories
    appendFacetParams(params, 'g', finalLoaders, finalExcludedLoaders)
    appendFacetParams(params, 'f', finalCategories, finalExcludedCategories)

    const finalEnv = updates.e !== undefined ? updates.e : environment
    if (finalEnv) {
      params.set('e', finalEnv)
    }

    const sort = searchParams.get('sort')
    if (sort) params.set('sort', sort)
    copyOpenSourceParams(params, searchParams)
    copyDependentParams(params, searchParams)
    appendDisclosureExclusionParams(params, searchParams, '/modpacks')
    
    router.push(`/modpacks?${params.toString()}`)
    onFilterChange?.()
  }

  const toggleVersion = (version) => {
    const next = selectedVersions.includes(version)
      ? selectedVersions.filter((v) => v !== version)
      : [...selectedVersions, version]
    setSelectedVersions(next)
    updateFilters({ v: next })
  }

  const toggleLoader = (loaderId) => {
    const next = toggleIncluded(loaderId, selectedLoaders, excludedLoaders)
    setSelectedLoaders(next.included)
    setExcludedLoaders(next.excluded)
    updateFilters({ l: next.included, xl: next.excluded })
  }

  const excludeLoader = (loaderId) => {
    const next = toggleExcluded(loaderId, selectedLoaders, excludedLoaders)
    setSelectedLoaders(next.included)
    setExcludedLoaders(next.excluded)
    updateFilters({ l: next.included, xl: next.excluded })
  }

  const toggleCategory = (categoryId) => {
    const next = toggleIncluded(categoryId, selectedCategories, excludedCategories)
    setSelectedCategories(next.included)
    setExcludedCategories(next.excluded)
    updateFilters({ c: next.included, xc: next.excluded })
  }

  const excludeCategory = (categoryId) => {
    const next = toggleExcluded(categoryId, selectedCategories, excludedCategories)
    setSelectedCategories(next.included)
    setExcludedCategories(next.excluded)
    updateFilters({ c: next.included, xc: next.excluded })
  }

  const handleSearch = (e) => {
    e.preventDefault()
    updateFilters({ q: searchQuery })
  }

  const sortedCategories = MODPACK_CATEGORIES
    .map((cat) => ({ ...cat, label: categoryLabel(t, cat.id, cat.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale))

  return (
    <div className={isMobile ? "w-full" : "hidden lg:block w-80 shrink-0"}>
      <div className="space-y-4">
        <FilterCard>
          <FilterGroup title={t('filter.gameVersion')}>
            <VersionChips
              release={MC_VERSIONS_RELEASE}
              full={MC_VERSIONS_FULL}
              selected={selectedVersions}
              onToggle={toggleVersion}
              showAll={showAllVersions}
              onShowAll={() => setShowAllVersions(!showAllVersions)}
            />
          </FilterGroup>

          <FilterGroup title={t('filter.loader')}>
            <ChipList
              items={MODPACK_LOADERS}
              renderItem={(loader) => (
                <FilterChip
                  key={loader.id}
                  icon={loader.icon}
                  label={loader.name}
                  selected={selectedLoaders.includes(loader.id)}
                  excluded={excludedLoaders.includes(loader.id)}
                  onInclude={() => toggleLoader(loader.id)}
                  onExclude={() => excludeLoader(loader.id)}
                />
              )}
            />
          </FilterGroup>

          <FilterGroup title={t('filter.environment')}>
            <EnvironmentChips
              value={environment}
              onChange={(newEnv) => {
                setEnvironment(newEnv)
                updateFilters({ e: newEnv })
              }}
            />
          </FilterGroup>
        </FilterCard>

        <FilterCard>
          <FilterGroup title={t('filter.categories')}>
            <ChipList
              items={sortedCategories}
              renderItem={(cat) => (
                <FilterChip
                  key={cat.id}
                  label={cat.label}
                  selected={selectedCategories.includes(cat.id)}
                  excluded={excludedCategories.includes(cat.id)}
                  onInclude={() => toggleCategory(cat.id)}
                  onExclude={() => excludeCategory(cat.id)}
                />
              )}
            />
          </FilterGroup>

          <DependencyFilter bare />
        </FilterCard>

        <AdvancedExclusionsFilter chips />

        {(selectedVersions.length > 0 || selectedLoaders.length > 0 || excludedLoaders.length > 0 || selectedCategories.length > 0 || excludedCategories.length > 0 || environment || parseOpenSourceFilter(searchParams) !== 'none' || searchQuery) && (
          <div className="bg-modrinth-dark card-glass rounded-xl p-3">
            <button
              onClick={() => {
                setSearchQuery('')
                setSelectedVersions([])
                setSelectedLoaders([])
                setExcludedLoaders([])
                setSelectedCategories([])
                setExcludedCategories([])
                setEnvironment('')
                const sort = searchParams.get('sort')
                saveVisibleDisclosureExclusions([], '/modpacks')
                saveStoredOpenSource('none')
                router.push(catalogResetUrl('/modpacks', { sort }))
              }}
              className="w-full bg-red-600/20 hover:bg-red-600/30 text-red-400 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border border-red-600/30 flex items-center justify-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              {t('filter.reset')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
