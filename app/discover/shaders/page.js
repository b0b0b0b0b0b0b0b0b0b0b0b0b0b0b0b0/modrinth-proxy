import { redirect } from 'next/navigation'
import { catalogUi } from '@/lib/i18n/catalogListing'
import { buildCatalogSearchMetadata } from '@/lib/catalogSearchSeo'
import { getMinecraftVersions, getDependentFilterProjects } from '@/lib/modrinth'
import { catalogSearchBatch } from '@/lib/favoritesRanking'
import { filterModsList } from '@/lib/contentFilter'
import { loadCatalogPage } from '@/lib/loadCatalogPage'
import ShaderSidebarFilters from '@/app/shaders/ShaderSidebarFilters'
import MobileMenu from '@/app/shaders/MobileMenu'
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
  return await buildCatalogSearchMetadata('shaders', searchParams, { basePath: 'discover/shaders' })
}

export default async function ShadersPage(props) {
  const searchParams = await props.searchParams
  const query = searchParams.q || '';
  const versions = parseVersionParams(searchParams);
  const sortBy = searchParams.sort || 'relevance';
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

  const fParams = Array.isArray(searchParams.f) ? searchParams.f : (searchParams.f ? [searchParams.f] : []);
  const gParams = Array.isArray(searchParams.g) ? searchParams.g : (searchParams.g ? [searchParams.g] : []);

  let styles = [];
  let excludedStyles = [];
  let features = [];
  let excludedFeatures = [];
  let performance = [];
  let excludedPerformance = [];
  let loaders = [];
  let excludedLoaders = [];

  const STYLE_IDS = ['cartoon', 'cursed', 'fantasy', 'realistic', 'semi-realistic', 'vanilla-like'];
  const FEATURE_IDS = ['atmosphere', 'bloom', 'colored-lighting', 'foliage', 'path-tracing', 'pbr', 'reflections', 'shadows'];
  const PERFORMANCE_IDS = ['high', 'low', 'medium', 'potato', 'screenshot'];

  fParams.forEach(param => {
    const decoded = decodeURIComponent(param);
    if (decoded.includes('categories:') || decoded.includes('categories!=')) {
      const isExcluded = decoded.includes('categories!=');
      const value = decoded.replace('categories:', '').replace('categories!=', '');
      
      if (STYLE_IDS.includes(value)) {
        if (isExcluded) excludedStyles.push(value);
        else styles.push(value);
      } else if (FEATURE_IDS.includes(value)) {
        if (isExcluded) excludedFeatures.push(value);
        else features.push(value);
      } else if (PERFORMANCE_IDS.includes(value)) {
        if (isExcluded) excludedPerformance.push(value);
        else performance.push(value);
      }
    }
  });

  gParams.forEach(param => {
    const decoded = decodeURIComponent(param);
    if (decoded.includes('categories:')) {
      const value = decoded.replace('categories:', '');
      loaders.push(value);
    } else if (decoded.includes('categories!=')) {
      const value = decoded.replace('categories!=', '');
      excludedLoaders.push(value);
    }
  });

  const facets = [['project_type:shader']];

  const versionsFacet = versionFacets(versions);
  if (versionsFacet) facets.push(versionsFacet);

  if (styles.length > 0) {
    styles.forEach(s => facets.push([`categories:${s}`]));
  }

  if (features.length > 0) {
    features.forEach(f => facets.push([`categories:${f}`]));
  }

  if (performance.length > 0) {
    performance.forEach(p => facets.push([`categories:${p}`]));
  }

  if (loaders.length > 0) {
    loaders.forEach(l => facets.push([`categories:${l}`]));
  }

  appendDisclosureExclusionFacets(facets, searchParams, 'shaders');
  appendOpenSourceFacets(facets, searchParams);
  appendDependentFacets(facets, searchParams, 'shaders');
  const dependencies = await getDependentFilterProjects(searchParams);
  appendNegatedFacets(facets, excludedStyles)
  appendNegatedFacets(facets, excludedFeatures)
  appendNegatedFacets(facets, excludedPerformance)
  appendNegatedFacets(facets, excludedLoaders)

  const buildPageUrl = (newPage) => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    appendVersionParams(params, versions);
    styles.forEach(s => params.append('f', `categories:${s}`));
    excludedStyles.forEach(s => params.append('f', `categories!=${s}`));
    features.forEach(f => params.append('f', `categories:${f}`));
    excludedFeatures.forEach(f => params.append('f', `categories!=${f}`));
    performance.forEach(p => params.append('f', `categories:${p}`));
    excludedPerformance.forEach(p => params.append('f', `categories!=${p}`));
    loaders.forEach(l => params.append('g', `categories:${l}`));
    excludedLoaders.forEach(l => params.append('g', `categories!=${l}`));
    if (sortBy !== 'relevance') params.set('sort', sortBy);
    copyOpenSourceParams(params, searchParams);
    copyDependentParams(params, searchParams);
    appendDisclosureExclusionParams(params, searchParams);
    params.set('page', newPage.toString());
    return `/discover/shaders?${params.toString()}`;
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
    logLabel: 'shaders',
  })

  if (!error && effectivePage !== page) {
    redirect(buildPageUrl(effectivePage))
  }

  if (!error && query.trim() && data?.hits?.length === 0 && blockedCount === 0) {
    try {
      searchAlternatives = await findCatalogSearchAlternatives('shaders', query, { version: versions })
    } catch (err) {
      console.error('Failed to load search alternatives:', err)
    }
  }

  const ui = await catalogUi('shaders', data?.total_hits);
  return (
    <>
      <MobileMenu initialVersions={mcVersions} />
      <div className="flex gap-6">
        <ShaderSidebarFilters initialVersions={mcVersions} />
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
                categoryPath="discover/shaders"
              />
            </div>

            <SearchLayoutCorrectionNote correction={layoutCorrection} />
            
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SortDropdown 
                  currentSort={sortBy} 
                  query={query} 
                  version={versions} 
                  categoryPath="discover/shaders"
                  searchParams={searchParams}
                />
                <LayoutToggle catalog="shaders" />
                {!error && data?.hits?.length > 0 && (
                  <CatalogPagination
                    compact
                    page={page}
                    totalPages={totalPages}
                    pathname="/discover/shaders"
                    searchParams={searchParams}
                    className="ml-auto"
                  />
                )}
              </div>
              <ActiveFilters categoryPath="discover/shaders" dependencies={dependencies} />
            </div>
          </div>

      {error ? (
        <CatalogCourier url={error?.modrinthUrl} catalog="shaders">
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
            categoryPath="discover/shaders"
            version={versions}
            catalogKey="shaders"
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
          <ResourceList resources={data.hits} type="shader" />

          <CatalogPagination
            page={page}
            totalPages={totalPages}
            pathname="/discover/shaders"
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
