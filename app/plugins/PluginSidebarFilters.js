'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useMinecraftVersions } from '@/app/hooks/useMinecraftVersions'
import { getFilterConfig } from '@/lib/filterConfig'
import { parseVersionParams, appendVersionParams } from '@/lib/catalogVersionParams'
import { appendFacetParams, parseFacetList, pickIds, toggleExcluded, toggleIncluded } from '@/lib/catalogFacetParams'
import { appendDisclosureExclusionParams, catalogResetUrl, saveVisibleDisclosureExclusions } from '@/lib/disclosureExclusions'
import { copyOpenSourceParams, parseOpenSourceFilter, saveStoredOpenSource } from '@/lib/openSourceFilter'
import { copyDependentParams } from '@/lib/dependentsFilter'
import AdvancedExclusionsFilter from '@/app/components/AdvancedExclusionsFilter'
import DependencyFilter from '@/app/components/DependencyFilter'
import { ChipList, FilterCard, FilterChip, FilterGroup, VersionChips } from '@/app/components/FilterChips'
import { PLUGIN_PLATFORM_ID_LIST } from '@/lib/loaders'
import { useI18n } from '@/app/components/I18nProvider'
import { categoryLabel } from '@/lib/i18n/label'

const config = getFilterConfig('plugins')
const PLUGIN_LOADERS = config.loaders
const PLUGIN_PLATFORMS = config.platforms
const PLUGIN_CATEGORIES = config.categories

export default function PluginSidebarFilters({ isMobile = false, onFilterChange, initialVersions = null }) {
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
  const [selectedPlatforms, setSelectedPlatforms] = useState([])
  const [excludedPlatforms, setExcludedPlatforms] = useState([])
  const [selectedCategories, setSelectedCategories] = useState([])
  const [excludedCategories, setExcludedCategories] = useState([])
  const [showAllVersions, setShowAllVersions] = useState(false)

  useEffect(() => {
    const parsedFilters = parseFacets()
    const urlQuery = searchParams.get('q') || ''
    
    setSearchQuery(urlQuery)
    setSelectedVersions(parseVersionParams(searchParams))
    setSelectedLoaders(parsedFilters.loaders)
    setExcludedLoaders(parsedFilters.excludedLoaders)
    setSelectedPlatforms(parsedFilters.platforms)
    setExcludedPlatforms(parsedFilters.excludedPlatforms)
    setSelectedCategories(parsedFilters.categories)
    setExcludedCategories(parsedFilters.excludedCategories)
  }, [searchParams])

  const parseFacets = () => {
    const platformIds = PLUGIN_PLATFORM_ID_LIST
    const g = parseFacetList(searchParams.getAll('g'))
    const f = parseFacetList(searchParams.getAll('f'))
    return {
      loaders: g.included.filter((id) => !platformIds.includes(id)),
      excludedLoaders: g.excluded.filter((id) => !platformIds.includes(id)),
      platforms: pickIds(g.included, platformIds),
      excludedPlatforms: pickIds(g.excluded, platformIds),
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
    const finalPlatforms = updates.p !== undefined ? updates.p : selectedPlatforms
    const finalExcludedPlatforms = updates.xp !== undefined ? updates.xp : excludedPlatforms
    const finalCategories = updates.c !== undefined ? updates.c : selectedCategories
    const finalExcludedCategories = updates.xc !== undefined ? updates.xc : excludedCategories

    appendFacetParams(params, 'g', [...finalLoaders, ...finalPlatforms], [...finalExcludedLoaders, ...finalExcludedPlatforms])
    appendFacetParams(params, 'f', finalCategories, finalExcludedCategories)

    const sort = searchParams.get('sort')
    if (sort) params.set('sort', sort)
    copyOpenSourceParams(params, searchParams)
    copyDependentParams(params, searchParams)
    appendDisclosureExclusionParams(params, searchParams, '/plugins')
    
    router.push(`/plugins?${params.toString()}`)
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

  const togglePlatform = (platformId) => {
    const next = toggleIncluded(platformId, selectedPlatforms, excludedPlatforms)
    setSelectedPlatforms(next.included)
    setExcludedPlatforms(next.excluded)
    updateFilters({ p: next.included, xp: next.excluded })
  }

  const excludePlatform = (platformId) => {
    const next = toggleExcluded(platformId, selectedPlatforms, excludedPlatforms)
    setSelectedPlatforms(next.included)
    setExcludedPlatforms(next.excluded)
    updateFilters({ p: next.included, xp: next.excluded })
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

  const sortedCategories = [...PLUGIN_CATEGORIES]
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
              items={PLUGIN_LOADERS}
              limit={2}
              storageKey="loader"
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

          <FilterGroup title={t('filter.platform')}>
            <ChipList
              items={PLUGIN_PLATFORMS}
              renderItem={(platform) => (
                <FilterChip
                  key={platform.id}
                  icon={platform.icon}
                  label={platform.name}
                  selected={selectedPlatforms.includes(platform.id)}
                  excluded={excludedPlatforms.includes(platform.id)}
                  onInclude={() => togglePlatform(platform.id)}
                  onExclude={() => excludePlatform(platform.id)}
                />
              )}
            />
          </FilterGroup>
        </FilterCard>

        <FilterCard>
          <FilterGroup title={t('filter.categories')}>
            <ChipList
              items={sortedCategories}
              limit={8}
              storageKey="categories"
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

        {(selectedVersions.length > 0 || selectedLoaders.length > 0 || excludedLoaders.length > 0 || selectedPlatforms.length > 0 || excludedPlatforms.length > 0 || selectedCategories.length > 0 || excludedCategories.length > 0 || parseOpenSourceFilter(searchParams) !== 'none' || searchQuery) && (
          <div className="bg-modrinth-dark card-glass rounded-xl p-3">
            <button
              onClick={() => {
                setSearchQuery('')
                setSelectedVersions([])
                setSelectedLoaders([])
                setExcludedLoaders([])
                setSelectedPlatforms([])
                setExcludedPlatforms([])
                setSelectedCategories([])
                setExcludedCategories([])
                const sort = searchParams.get('sort')
                saveVisibleDisclosureExclusions([], '/plugins')
                saveStoredOpenSource('none')
                router.push(catalogResetUrl('/plugins', { sort }))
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
