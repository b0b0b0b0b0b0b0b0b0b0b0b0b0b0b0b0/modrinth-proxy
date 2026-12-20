'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useMinecraftVersions } from '@/app/hooks/useMinecraftVersions'
import { SHADER_STYLES, SHADER_FEATURES, SHADER_PERFORMANCE } from '@/lib/shaderCategories'
import { SHADER_LOADERS } from '@/lib/loaders'
import { parseVersionParams, appendVersionParams } from '@/lib/catalogVersionParams'
import { appendFacetParams, parseFacetList, pickIds, toggleExcluded, toggleIncluded } from '@/lib/catalogFacetParams'
import { appendDisclosureExclusionParams, catalogResetUrl, saveVisibleDisclosureExclusions } from '@/lib/disclosureExclusions'
import { copyOpenSourceParams, parseOpenSourceFilter, saveStoredOpenSource } from '@/lib/openSourceFilter'
import { copyDependentParams } from '@/lib/dependentsFilter'
import AdvancedExclusionsFilter from '@/app/components/AdvancedExclusionsFilter'
import DependencyFilter from '@/app/components/DependencyFilter'
import { ChipList, FilterCard, FilterChip, FilterGroup, VersionChips } from '@/app/components/FilterChips'
import { useI18n } from '@/app/components/I18nProvider'
import { categoryLabel } from '@/lib/i18n/label'

const PERFORMANCE_ORDER = ['potato', 'low', 'medium', 'high', 'screenshot']

export default function ShaderSidebarFilters({ onFilterChange, isMobile = false, initialVersions = null }) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const searchParams = useSearchParams()
  const hookVersions = useMinecraftVersions()
  const MC_VERSIONS_RELEASE = initialVersions?.release || hookVersions.release
  const MC_VERSIONS_FULL = initialVersions?.full || hookVersions.full
  
  const parseFacets = () => {
    const styleIds = SHADER_STYLES.map(s => s.id)
    const featureIds = SHADER_FEATURES.map(f => f.id)
    const performanceIds = SHADER_PERFORMANCE.map(p => p.id)
    const f = parseFacetList(searchParams.getAll('f'))
    const g = parseFacetList(searchParams.getAll('g'))
    return {
      styles: pickIds(f.included, styleIds),
      excludedStyles: pickIds(f.excluded, styleIds),
      features: pickIds(f.included, featureIds),
      excludedFeatures: pickIds(f.excluded, featureIds),
      performance: pickIds(f.included, performanceIds),
      excludedPerformance: pickIds(f.excluded, performanceIds),
      loaders: g.included,
      excludedLoaders: g.excluded,
    }
  }
  
  const { styles: initialStyles, excludedStyles: initialExcludedStyles, features: initialFeatures, excludedFeatures: initialExcludedFeatures, performance: initialPerformance, excludedPerformance: initialExcludedPerformance, loaders: initialLoaders, excludedLoaders: initialExcludedLoaders } = parseFacets()
  
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '')
  const [selectedVersions, setSelectedVersions] = useState(parseVersionParams(searchParams))
  const [selectedStyles, setSelectedStyles] = useState(initialStyles)
  const [excludedStyles, setExcludedStyles] = useState(initialExcludedStyles)
  const [selectedFeatures, setSelectedFeatures] = useState(initialFeatures)
  const [excludedFeatures, setExcludedFeatures] = useState(initialExcludedFeatures)
  const [selectedPerformance, setSelectedPerformance] = useState(initialPerformance)
  const [excludedPerformance, setExcludedPerformance] = useState(initialExcludedPerformance)
  const [selectedLoaders, setSelectedLoaders] = useState(initialLoaders)
  const [excludedLoaders, setExcludedLoaders] = useState(initialExcludedLoaders)
  const [showAllVersions, setShowAllVersions] = useState(false)

  useEffect(() => {
    const parsedFilters = parseFacets()
    const urlQuery = searchParams.get('q') || ''
    
    setSearchQuery(urlQuery)
    setSelectedVersions(parseVersionParams(searchParams))
    setSelectedStyles(parsedFilters.styles)
    setExcludedStyles(parsedFilters.excludedStyles)
    setSelectedFeatures(parsedFilters.features)
    setExcludedFeatures(parsedFilters.excludedFeatures)
    setSelectedPerformance(parsedFilters.performance)
    setExcludedPerformance(parsedFilters.excludedPerformance)
    setSelectedLoaders(parsedFilters.loaders)
    setExcludedLoaders(parsedFilters.excludedLoaders)
  }, [searchParams])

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
    
    const currentStyles = updates.s !== undefined ? updates.s : selectedStyles
    const currentExcludedStyles = updates.xs !== undefined ? updates.xs : excludedStyles
    const currentFeatures = updates.feat !== undefined ? updates.feat : selectedFeatures
    const currentExcludedFeatures = updates.xf !== undefined ? updates.xf : excludedFeatures
    const currentPerformance = updates.p !== undefined ? updates.p : selectedPerformance
    const currentExcludedPerformance = updates.xp !== undefined ? updates.xp : excludedPerformance
    const currentLoaders = updates.l !== undefined ? updates.l : selectedLoaders
    const currentExcludedLoaders = updates.xl !== undefined ? updates.xl : excludedLoaders

    appendFacetParams(
      params,
      'f',
      [...currentStyles, ...currentFeatures, ...currentPerformance],
      [...currentExcludedStyles, ...currentExcludedFeatures, ...currentExcludedPerformance],
    )
    appendFacetParams(params, 'g', currentLoaders, currentExcludedLoaders)
    
    const sort = searchParams.get('sort')
    if (sort) params.set('sort', sort)
    copyOpenSourceParams(params, searchParams)
    copyDependentParams(params, searchParams)
    appendDisclosureExclusionParams(params, searchParams, '/shaders')
    
    router.push(`/shaders?${params.toString()}`)
    onFilterChange?.()
  }

  const toggleVersion = (version) => {
    const next = selectedVersions.includes(version)
      ? selectedVersions.filter((v) => v !== version)
      : [...selectedVersions, version]
    setSelectedVersions(next)
    updateFilters({ v: next })
  }

  const toggleStyle = (styleId) => {
    const next = toggleIncluded(styleId, selectedStyles, excludedStyles)
    setSelectedStyles(next.included)
    setExcludedStyles(next.excluded)
    updateFilters({ s: next.included, xs: next.excluded })
  }

  const excludeStyle = (styleId) => {
    const next = toggleExcluded(styleId, selectedStyles, excludedStyles)
    setSelectedStyles(next.included)
    setExcludedStyles(next.excluded)
    updateFilters({ s: next.included, xs: next.excluded })
  }

  const toggleFeature = (featureId) => {
    const next = toggleIncluded(featureId, selectedFeatures, excludedFeatures)
    setSelectedFeatures(next.included)
    setExcludedFeatures(next.excluded)
    updateFilters({ feat: next.included, xf: next.excluded })
  }

  const excludeFeature = (featureId) => {
    const next = toggleExcluded(featureId, selectedFeatures, excludedFeatures)
    setSelectedFeatures(next.included)
    setExcludedFeatures(next.excluded)
    updateFilters({ feat: next.included, xf: next.excluded })
  }

  const togglePerformance = (performanceId) => {
    const next = toggleIncluded(performanceId, selectedPerformance, excludedPerformance)
    setSelectedPerformance(next.included)
    setExcludedPerformance(next.excluded)
    updateFilters({ p: next.included, xp: next.excluded })
  }

  const excludePerformance = (performanceId) => {
    const next = toggleExcluded(performanceId, selectedPerformance, excludedPerformance)
    setSelectedPerformance(next.included)
    setExcludedPerformance(next.excluded)
    updateFilters({ p: next.included, xp: next.excluded })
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

  const byLabel = (list) => list
    .map((item) => ({ ...item, label: categoryLabel(t, item.id, item.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale))
  const sortedStyles = byLabel(SHADER_STYLES)
  const sortedFeatures = byLabel(SHADER_FEATURES)
  const orderedPerformance = PERFORMANCE_ORDER
    .map((id) => SHADER_PERFORMANCE.find((perf) => perf.id === id))
    .filter(Boolean)
    .map((perf) => ({ ...perf, label: categoryLabel(t, perf.id, perf.name) }))

  const chip = (selected, excluded, onInclude, onExclude, withIcon = false) => (item) => (
    <FilterChip
      key={item.id}
      icon={withIcon ? item.icon : null}
      label={item.label ?? item.name}
      selected={selected.includes(item.id)}
      excluded={excluded.includes(item.id)}
      onInclude={() => onInclude(item.id)}
      onExclude={() => onExclude(item.id)}
    />
  )

  return (
    <div className={isMobile ? "w-full" : "hidden lg:block w-80 shrink-0"}>
      <div className="space-y-4">
        <FilterCard>
          <FilterGroup title={t('filter.gameVersion')}>
            <VersionChips
              hint={t('filter.shaderVersionHint')}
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
              items={[...SHADER_LOADERS].sort((a, b) => a.name.localeCompare(b.name, locale))}
              renderItem={chip(selectedLoaders, excludedLoaders, toggleLoader, excludeLoader, true)}
            />
          </FilterGroup>
        </FilterCard>

        <FilterCard>
          <FilterGroup title={t('filter.categories')}>
            <ChipList items={sortedStyles} renderItem={chip(selectedStyles, excludedStyles, toggleStyle, excludeStyle)} />
          </FilterGroup>

          <FilterGroup title={t('filter.features')}>
            <ChipList items={sortedFeatures} renderItem={chip(selectedFeatures, excludedFeatures, toggleFeature, excludeFeature)} />
          </FilterGroup>

          <FilterGroup title={t('filter.performance')}>
            <ChipList items={orderedPerformance} renderItem={chip(selectedPerformance, excludedPerformance, togglePerformance, excludePerformance)} />
          </FilterGroup>

          <DependencyFilter bare />
        </FilterCard>

        <AdvancedExclusionsFilter chips />

        {(selectedVersions.length > 0 || selectedStyles.length > 0 || excludedStyles.length > 0 || selectedFeatures.length > 0 || excludedFeatures.length > 0 || selectedPerformance.length > 0 || excludedPerformance.length > 0 || selectedLoaders.length > 0 || excludedLoaders.length > 0 || parseOpenSourceFilter(searchParams) !== 'none' || searchQuery) && (
          <div className="bg-modrinth-dark card-glass rounded-xl p-3">
          <button
            onClick={() => {
              setSearchQuery('')
              setSelectedVersions([])
              setSelectedStyles([])
              setExcludedStyles([])
              setSelectedFeatures([])
              setExcludedFeatures([])
              setSelectedPerformance([])
              setExcludedPerformance([])
              setSelectedLoaders([])
              setExcludedLoaders([])
              const sort = searchParams.get('sort')
              saveVisibleDisclosureExclusions([], '/shaders')
              saveStoredOpenSource('none')
              router.push(catalogResetUrl('/shaders', { sort }))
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
