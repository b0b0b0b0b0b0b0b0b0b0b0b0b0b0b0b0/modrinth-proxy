import { redirect } from 'next/navigation'
import { catalogUi } from '@/lib/i18n/catalogListing'
import { buildCatalogSearchMetadata } from '@/lib/catalogSearchSeo'
import { getMinecraftVersions, getDependentFilterProjects } from '@/lib/modrinth'
import { catalogSearchBatch } from '@/lib/favoritesRanking'
import { filterModsList } from '@/lib/contentFilter'
import { loadCatalogPage } from '@/lib/loadCatalogPage'
import ModpackSidebarFilters from '@/app/modpacks/ModpackSidebarFilters'
import MobileMenu from '@/app/modpacks/MobileMenu'
import SortDropdown from '@/app/components/SortDropdown'
import ActiveFilters from '@/app/components/ActiveFilters'
import CatalogPagination from '@/app/components/CatalogPagination'
import LayoutToggle from '@/app/components/LayoutToggle'
import ResourceList from '@/app/components/ResourceList'
import ReloadButton from '@/app/components/ReloadButton'
import CatalogCourier from '@/app/components/CatalogCourier'
import SearchInput from '@/app/components/SearchInput'
import CatalogSearchBlockedNote from '@/app/components/CatalogSearchBlockedNote'
import SearchLayoutCorrectionNote from '@/app/components/SearchLayoutCorrectionNote'
import CatalogEmptyResults from '@/app/components/CatalogEmptyResults'
import CatalogSearchAlternatives from '@/app/components/CatalogSearchAlternatives'
import { findCatalogSearchAlternatives } from '@/lib/catalogCrossSearch'
import { parseVersionParams, appendVersionParams, versionFacets } from '@/lib/catalogVersionParams'
import { appendNegatedFacets } from '@/lib/catalogFacetParams'
import { appendDisclosureExclusionFacets, appendDisclosureExclusionParams } from '@/lib/disclosureExclusions'
import { appendOpenSourceFacets, copyOpenSourceParams } from '@/lib/openSourceFilter'
import { appendDependentFacets, copyDependentParams } from '@/lib/dependentsFilter'

export async function generateMetadata(props) {
  const searchParams = await props.searchParams
  return await buildCatalogSearchMetadata('modpacks', searchParams, { basePath: 'discover/modpacks' })
}

export default async function ModpacksPage(props) {
  const searchParams = await props.searchParams
  const query = searchParams.q || '';
  const versions = parseVersionParams(searchParams);
  const sortBy = searchParams.sort || 'relevance';
  const environment = searchParams.e || '';
  const page = parseInt(searchParams.page || '1');
  const limit = 20;

  let mcVersions = { release: [], full: [] };
  try {
    const apiVersions = await getMinecraftVersions();
    const releaseVersions = apiVersions.filter(v => v.version_type === 'release').map(v => v.version);
    const allVersions = apiVersions.map(v => v.version);
    mcVersions = {
      release: releaseVersions,
      full: allVersions
    };
  } catch (error) {
    console.error('Failed to load Minecraft versions:', error);
  }

  const loaders = []
  const excludedLoaders = []
  const categories = []
  const excludedCategories = []

  const gParams = Array.isArray(searchParams.g) ? searchParams.g : (searchParams.g ? [searchParams.g] : [])
  gParams.forEach(param => {
    const decoded = decodeURIComponent(param)
    if (decoded.startsWith('categories!=')) {
      const loaderId = decoded.substring(12)
      if (!excludedLoaders.includes(loaderId)) {
        excludedLoaders.push(loaderId)
      }
    } else if (decoded.startsWith('categories:')) {
      const loaderId = decoded.substring(11)
      if (!loaders.includes(loaderId)) {
        loaders.push(loaderId)
      }
    }
  })

  const fParams = Array.isArray(searchParams.f) ? searchParams.f : (searchParams.f ? [searchParams.f] : [])
  fParams.forEach(param => {
    const decoded = decodeURIComponent(param)
    if (decoded.startsWith('categories!=')) {
      const catId = decoded.substring(12)
      if (!excludedCategories.includes(catId)) {
        excludedCategories.push(catId)
      }
    } else if (decoded.startsWith('categories:')) {
      const catId = decoded.substring(11)
      if (!categories.includes(catId)) {
        categories.push(catId)
      }
    }
  })

  const facets = [['project_type:modpack']];

  const versionsFacet = versionFacets(versions);
  if (versionsFacet) facets.push(versionsFacet);

  if (loaders.length > 0) {
    facets.push(loaders.map(l => `categories:${l}`));
  }

  if (categories.length > 0) {
    facets.push(categories.map(c => `categories:${c}`));
  }

  if (environment === 'client') {
    facets.push(['client_side:required']);
  } else if (environment === 'server') {
    facets.push(['server_side:required']);
  }

  appendDisclosureExclusionFacets(facets, searchParams, 'modpacks')
  appendOpenSourceFacets(facets, searchParams)
  appendDependentFacets(facets, searchParams, 'modpacks')
  const dependencies = await getDependentFilterProjects(searchParams)
  appendNegatedFacets(facets, excludedLoaders)
  appendNegatedFacets(facets, excludedCategories)

  const buildPageUrl = (newPage) => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    appendVersionParams(params, versions);
    if (environment) params.set('e', environment);
    
    loaders.forEach(loader => {
      params.append('g', `categories:${loader}`)
    })
    excludedLoaders.forEach(loader => {
      params.append('g', `categories!=${loader}`)
    })
    
    categories.forEach(cat => {
      params.append('f', `categories:${cat}`)
    })
    excludedCategories.forEach(cat => {
      params.append('f', `categories!=${cat}`)
    })

    if (sortBy !== 'relevance') params.set('sort', sortBy);
    
    copyOpenSourceParams(params, searchParams)
    copyDependentParams(params, searchParams)
    appendDisclosureExclusionParams(params, searchParams)
    params.set('page', newPage.toString());
    return `/discover/modpacks?${params.toString()}`;
  };

  let searchAlternatives = []

  const {
    data,
    effectivePage,
    totalPages,
    layoutCorrection,
    blockedCount,
    blockedByProject,
    blockedByOrganization,
    error,
  } = await loadCatalogPage({
    searchBatch: catalogSearchBatch({ query, facets, index: sortBy }),
    page,
    limit,
    filterList: filterModsList,
    logLabel: 'modpacks',
  })

  if (!error && effectivePage !== page) {
    redirect(buildPageUrl(effectivePage))
  }

  if (!error && query.trim() && data?.hits?.length === 0 && blockedCount === 0) {
    try {
      searchAlternatives = await findCatalogSearchAlternatives('modpacks', query, { version: versions })
    } catch (err) {
      console.error('Failed to load search alternatives:', err)
    }
  }

  const ui = await catalogUi('modpacks', data?.total_hits);
  return (
    <>
      <MobileMenu initialVersions={mcVersions} />
      <div className="flex gap-6">
        <ModpackSidebarFilters initialVersions={mcVersions} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-col gap-4 mb-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold mb-2">{ui.title}</h1>
                <p className="text-gray-400 text-sm md:text-base">
                  {data ? (
                    <>
                      {ui.found}
                      <CatalogSearchBlockedNote count={blockedCount} />
                    </>
                  ) : (
                    ui.loading
                  )}
                </p>
              </div>
              <SearchInput 
                defaultValue={query}
                placeholder={ui.search}
                categoryPath="discover/modpacks"
              />
            </div>

            <SearchLayoutCorrectionNote correction={layoutCorrection} />
            
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SortDropdown 
                  currentSort={sortBy} 
                  query={query} 
                  version={versions} 
                  categoryPath="discover/modpacks"
                  searchParams={searchParams}
                />
                <LayoutToggle catalog="modpacks" />
                {!error && data?.hits?.length > 0 && (
                  <CatalogPagination
                    compact
                    page={page}
                    totalPages={totalPages}
                    pathname="/discover/modpacks"
                    searchParams={searchParams}
                    className="ml-auto"
                  />
                )}
              </div>
              <ActiveFilters categoryPath="discover/modpacks" dependencies={dependencies} />
            </div>
          </div>

      {error ? (
        <CatalogCourier url={error?.modrinthUrl} catalog="modpacks">
          <div className="text-center py-16">
            <div className="max-w-md mx-auto">
              <svg className="w-16 h-16 mx-auto text-orange-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h2 className="text-xl font-bold text-white mb-2">{ui.fail}</h2>
              <p className="text-gray-400 mb-6">{ui.retry}</p>
              <ReloadButton />
            </div>
          </div>
        </CatalogCourier>
      ) : data && data.hits.length === 0 ? (
        <>
          <CatalogSearchAlternatives
            query={query}
            categoryPath="discover/modpacks"
            version={versions}
            catalogKey="modpacks"
            alternatives={searchAlternatives}
          />
          <div className={searchAlternatives.length > 0 ? 'pb-8' : 'text-center py-16'}>
            <CatalogEmptyResults
              data={data}
              blockedCount={blockedCount}
              blockedByProject={blockedByProject}
              blockedByOrganization={blockedByOrganization}
              foundLabel={ui.foundLabel}
              blockedTitle={ui.blocked}
              emptyTitle={ui.empty}
              hideEmptyMessage={searchAlternatives.length > 0}
            />
          </div>
        </>
      ) : (
        <>
          <ResourceList resources={data.hits} type="modpack" />

          <CatalogPagination
            page={page}
            totalPages={totalPages}
            pathname="/discover/modpacks"
            searchParams={searchParams}
            compact
            className="mt-6 justify-end"
          />
        </>
      )}
        </div>
      </div>
    </>
  )
}
