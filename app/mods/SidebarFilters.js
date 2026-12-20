'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useMinecraftVersions } from '@/app/hooks/useMinecraftVersions'
import { MOD_LOADERS } from '@/lib/loaders'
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

const MOD_CATEGORIES = CATEGORIES.filter(cat =>
  ['adventure', 'cursed', 'decoration', 'economy', 'equipment', 'food', 'game-mechanics', 'library', 'magic', 'management', 'minigame', 'mobs', 'optimization', 'social', 'storage', 'technology', 'transportation', 'utility', 'worldgen'].includes(cat.id)
)

export default function SidebarFilters({ onFilterChange, isMobile = false, initialVersions = null }) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const searchParams = useSearchParams()
  const hookVersions = useMinecraftVersions()
  const MC_VERSIONS_RELEASE = initialVersions?.release || hookVersions.release
  const MC_VERSIONS_FULL = initialVersions?.full || hookVersions.full
  
  const parseFacets = () => {
    const loaders = parseFacetList(searchParams.getAll('g'))
    const categories = parseFacetList(searchParams.getAll('f'))
    return {
      loaders: loaders.included,
      excludedLoaders: loaders.excluded,
      categories: categories.included,
      excludedCategories: categories.excluded,
      versions: parseVersionParams(searchParams),
    }
  }
  
  const { loaders: initialLoaders, excludedLoaders: initialExcludedLoaders, categories: initialCategories, excludedCategories: initialExcludedCategories, versions: initialVersionsSelected } = parseFacets()
  
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '')
  const [selectedVersions, setSelectedVersions] = useState(initialVersionsSelected)
  const [selectedLoaders, setSelectedLoaders] = useState(initialLoaders)
  const [excludedLoaders, setExcludedLoaders] = useState(initialExcludedLoaders)
  const [selectedCategories, setSelectedCategories] = useState(initialCategories)
  const [excludedCategories, setExcludedCategories] = useState(initialExcludedCategories)
  const [selectedEnvironment, setSelectedEnvironment] = useState(searchParams.get('e') || '')
  const [showAllVersions, setShowAllVersions] = useState(false)

  useEffect(() => {
    const parsedFilters = parseFacets()
    const urlQuery = searchParams.get('q') || ''
    const urlEnvironment = searchParams.get('e') || ''
    
    setSearchQuery(urlQuery)
    setSelectedVersions(parsedFilters.versions)
    setSelectedLoaders(parsedFilters.loaders)
    setExcludedLoaders(parsedFilters.excludedLoaders)
    setSelectedCategories(parsedFilters.categories)
    setExcludedCategories(parsedFilters.excludedCategories)
    setSelectedEnvironment(urlEnvironment)
  }, [searchParams])

  const updateFilters = (updates) => {
    const params = new URLSearchParams()
    
    if (updates.q !== undefined) {
      if (updates.q) params.set('q', updates.q)
    } else {
      const q = searchParams.get('q')
      if (q) params.set('q', q)
    }
    
    if (updates.v !== undefined) {
      appendVersionParams(params, updates.v)
    } else {
      appendVersionParams(params, parseVersionParams(searchParams))
    }
    
    const currentLoaders = updates.l !== undefined ? updates.l : selectedLoaders
    const currentExcludedLoaders = updates.xl !== undefined ? updates.xl : excludedLoaders
    const currentCategories = updates.c !== undefined ? updates.c : selectedCategories
    const currentExcludedCategories = updates.xc !== undefined ? updates.xc : excludedCategories
    
    appendFacetParams(params, 'g', currentLoaders, currentExcludedLoaders)
    appendFacetParams(params, 'f', currentCategories, currentExcludedCategories)
    
    if (updates.e !== undefined) {
      if (updates.e) params.set('e', updates.e)
    } else {
      const e = searchParams.get('e')
      if (e) params.set('e', e)
    }
    
    const sort = searchParams.get('sort')
    if (sort) params.set('sort', sort)
    copyOpenSourceParams(params, searchParams)
    copyDependentParams(params, searchParams)
    appendDisclosureExclusionParams(params, searchParams, '/mods')
    
    router.push(`/mods?${params.toString()}`)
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

  const sortedCategories = MOD_CATEGORIES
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
              items={MOD_LOADERS}
              limit={3}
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

          <FilterGroup title={t('filter.environment')}>
            <EnvironmentChips
              value={selectedEnvironment}
              onChange={(newEnv) => {
                setSelectedEnvironment(newEnv)
                updateFilters({ e: newEnv })
              }}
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

        {(selectedVersions.length > 0 || selectedLoaders.length > 0 || excludedLoaders.length > 0 || selectedCategories.length > 0 || excludedCategories.length > 0 || selectedEnvironment || parseOpenSourceFilter(searchParams) !== 'none' || searchQuery) && (
          <div className="bg-modrinth-dark card-glass rounded-xl p-3">
          <button
            onClick={() => {
              setSearchQuery('')
              setSelectedVersions([])
              setSelectedLoaders([])
              setSelectedCategories([])
              setSelectedEnvironment('')
              const sort = searchParams.get('sort')
              saveVisibleDisclosureExclusions([], '/mods')
              saveStoredOpenSource('none')
              router.push(catalogResetUrl('/mods', { sort }))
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
