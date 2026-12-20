import './globals.css'
import { Nunito } from "next/font/google"
import Script from 'next/script'
import { Suspense } from 'react'
import { cookies, headers } from 'next/headers'
import { ThemeProvider } from 'next-themes'
import MobileNav from './components/MobileNav'
import Navigation from './components/Navigation'
import TopNav from "./components/TopNav"
import { userAvatarUrl } from '@/lib/minecraftAvatar'
import { isAdmin } from '@/lib/admins'
import { pixelBadgeOf } from '@/lib/kittenPets'
import { SITE_ORIGIN } from '@/lib/site'
import DownloadHistoryTracker from "./components/DownloadHistoryTracker"
import ClickCounter from "./components/ClickCounter"
import GameProfileSync from './components/GameProfileSync'
import FestiveScoreSync from './components/FestiveScoreSync'
import Footer from './components/Footer'
import PeekKitten from './components/PeekKitten'
import OiiaParty from './components/OiiaParty'
import FooterSnow from './components/FooterSnow'
import KittenSnowball from './components/KittenSnowball'
import Logo from './components/Logo'
import VersionsPreloader from './components/VersionsPreloader'
import AppTooltipProvider from './components/AppTooltipProvider'
import ExtensionBanner from './components/ExtensionBanner'
import CookieNotice from './components/CookieNotice'
import FeedbackThoughtBanner from './components/FeedbackThoughtBanner'
import HalloweenEffects from './components/HalloweenEffects'
import NewYearEffects from './components/NewYearEffects'
import { NEW_YEAR_FORCE } from '@/lib/newYear'
import BirthdayEffects from './components/BirthdayEffects'
import MinecraftBirthdayEffects from './components/MinecraftBirthdayEffects'
import FestiveGate from './components/FestiveGate'
import AppSettingsSync from './components/AppSettingsSync'
import SessionWatcher from './components/SessionWatcher'
import CatalogReturnLifecycle from './components/CatalogReturnLifecycle'
import YandexMetrika from './components/YandexMetrika'
import { METRIKA_ID, isMetrikaPrivatePath } from '@/lib/metrika'
import { I18nProvider } from './components/I18nProvider'
import DisclaimerBadge from './components/DisclaimerBadge'
import { PALETTES } from '../lib/paletteManager'
import { getSessionUser } from '@/lib/auth'
import { isGrumpyKitten } from '@/lib/kittenPets'
import { discordEmbedJson } from '@/lib/discordEmbed'
import { CHUNK_LOAD_RECOVERY_INLINE } from '../lib/chunkLoadRecoveryInline'
import { LOCALE_COOKIE } from '../lib/i18n/config'
import { resolveLocale } from '../lib/i18n/resolveLocale'
import { getRequestT } from '../lib/i18n/server'

const nunito = Nunito({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-nunito',
  display: 'swap',
  preload: false,
  adjustFontFallback: true,
  fallback: ['system-ui', 'arial'],
})

export async function generateMetadata() {
  const { t } = await getRequestT()
  return {
    metadataBase: new URL(SITE_ORIGIN),
    alternates: { canonical: './' },
    title: 'ModrinthProxy',
    description: t('home.metaDesc'),
    icons: {
      icon: '/icon.png?v=2',
      apple: '/icon.png?v=2',
    },
    verification: { yandex: '1aa754d45a46b967' },
  }
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#ec7fab',
}

const POSTERITY_COMMENT_BODY = ` _    _ 
    (o)--(o)      
   /.______.\\
   \\________/     
  ./        \\.    
 ( .        , )
  \\ \\_\\\\ //_/ /
   ~~  ~~  ~~`

const POSTERITY_COMMENT_JS = JSON.stringify(POSTERITY_COMMENT_BODY).replace(
  /[<>/]/g,
  (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
)

export default async function RootLayout({ children }) {
  const locale = resolveLocale(
    (await cookies()).get(LOCALE_COOKIE)?.value,
    (await headers()).get('accept-language'),
  )
  const { t } = await getRequestT()
  const sessionUser = await getSessionUser()
  const grumpy = Boolean(sessionUser && isGrumpyKitten(sessionUser.id))
  const requestPath = (await headers()).get('x-modrinth-pathname')
  const discordEmbed = await discordEmbedJson(requestPath)
  const metrikaHidden = isMetrikaPrivatePath(requestPath)
  const consoleStop = t('console.stop')
  const consoleWarn = t('console.warn')
  const consoleReport = t('console.report')
  const activeColorPalettesStoreDisclaimerUpdate = {}
  for (const key of Object.keys(PALETTES)) {
    activeColorPalettesStoreDisclaimerUpdate[key] = PALETTES[key].variables
  }

  return (
    <html lang={locale} className={`scroll-smooth ${nunito.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          id="discord:component-embed"
          type="application/json"
          dangerouslySetInnerHTML={{ __html: discordEmbed }}
        />
        <Script
          id="chunk-load-recovery"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: CHUNK_LOAD_RECOVERY_INLINE }}
        />
        <script
          id="early-preferences"
          dangerouslySetInnerHTML={{
            __html: `
              try {
                try {
                  var shared = {};
                  document.cookie.split(';').forEach(function(part) {
                    var at = part.indexOf('=');
                    if (at > 0) shared[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1));
                  });
                  var palettes = ${JSON.stringify(activeColorPalettesStoreDisclaimerUpdate)};
                  if (shared['site-palette'] && palettes[shared['site-palette']]) localStorage.setItem('color-palette', shared['site-palette']);
                  if (/^(dark|light|system)$/.test(shared['site-theme'] || '')) localStorage.setItem('modrinth-theme', shared['site-theme']);
                  if (/^(on|off)$/.test(shared['site-kitten-sounds'] || '')) localStorage.setItem('kitten-sounds', shared['site-kitten-sounds']);
                } catch (sharedError) {}
                if (localStorage.getItem('advanced-rendering') === 'false') {
                  document.documentElement.classList.add('no-advanced-rendering');
                }
                if (localStorage.getItem('search-sidebar-right') === 'true') {
                  document.documentElement.classList.add('search-sidebar-right');
                }
                if (localStorage.getItem('project-sidebar-left') === 'true') {
                  document.documentElement.classList.add('project-sidebar-left');
                }
                if (localStorage.getItem('show-disclaimer-badge') === 'false') {
                  document.documentElement.classList.add('hide-disclaimer-badge');
                }
                ${grumpy ? '' : `try {
                  var nyNow = new Date();
                  var nyMonth = nyNow.getMonth() + 1;
                  var nyDay = nyNow.getDate();
                  var nySeason = ${NEW_YEAR_FORCE ? 'true' : '(nyMonth === 12 && nyDay >= 1) || (nyMonth === 1 && nyDay <= 15)'};
                  var nyOff = document.cookie.split('; ').indexOf('mp_festive_off=1') !== -1;
                  var nyCalm = ${NEW_YEAR_FORCE ? 'false' : "!!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)"};
                  if (nySeason && !nyOff && !nyCalm) document.documentElement.classList.add('ny-garland');
                } catch (nyError) {}`}
                try {
                  var filterSections = localStorage.getItem('catalog-filter-sections');
                  if (filterSections) {
                    var filterIds = JSON.parse(filterSections);
                    var filterCss = '';
                    if (Array.isArray(filterIds)) {
                      for (var fi = 0; fi < filterIds.length; fi++) {
                        var filterId = String(filterIds[fi]).replace(/[^a-zA-Z0-9_-]/g, '');
                        if (!filterId) continue;
                        filterCss += '[data-filter-section="' + filterId + '"]>.filter-section-body{display:none}';
                        filterCss += '[data-filter-section="' + filterId + '"] .filter-section-chevron{transform:none}';
                      }
                    }
                    if (filterCss) {
                      var filterStyle = document.createElement('style');
                      filterStyle.id = 'filter-section-collapsed';
                      filterStyle.textContent = filterCss;
                      document.head.appendChild(filterStyle);
                    }
                  }
                } catch (filterError) {}
                try {
                  var expandedKeys = JSON.parse(localStorage.getItem('catalog-filter-expanded') || '[]');
                  var expandedCss = '';
                  if (Array.isArray(expandedKeys)) {
                    for (var ei = 0; ei < expandedKeys.length; ei++) {
                      var expandKey = String(expandedKeys[ei]).replace(/[^a-zA-Z0-9_-]/g, '');
                      if (!expandKey) continue;
                      var expandScope = '[data-expand="' + expandKey + '"]';
                      expandedCss += expandScope + ' .chip-extra{display:contents}' + expandScope + ' .chip-more{display:none}' + expandScope + ' .chip-less{display:inline-flex}' + expandScope + ' .chip-less-row{display:flex}' + expandScope + ' .chip-scroll{max-height:14rem;overflow-y:auto;padding-right:.25rem}';
                    }
                  }
                  if (expandedCss) {
                    var expandedStyle = document.createElement('style');
                    expandedStyle.id = 'filter-expanded';
                    expandedStyle.textContent = expandedCss;
                    document.head.appendChild(expandedStyle);
                  }
                } catch (expandedError) {}
                (function() {
                  var p = localStorage.getItem('color-palette') || 'pink';
                  var m = ${JSON.stringify(activeColorPalettesStoreDisclaimerUpdate)};
                  var v = m[p] || m.pink;
                  for (var k in v) {
                    document.documentElement.style.setProperty(k, v[k]);
                  }
                })();
              } catch (e) {}
            `
          }}
        />
        <Script id="__posterity" strategy="beforeInteractive">
          {`(function(){var h=document.documentElement,t=${POSTERITY_COMMENT_JS},c=document.createComment(t),f=h.firstChild;if(f)h.insertBefore(c,f);else h.appendChild(c);var s=document.currentScript||document.getElementById("__posterity");if(s&&s.parentNode)s.parentNode.removeChild(s);})();`}
        </Script>
        <link rel="manifest" href="/manifest.json" crossOrigin="use-credentials" />
        <link rel="apple-touch-icon" href="/icon.png?v=2" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <Script id="console-devtools-hint" strategy="afterInteractive">
          {`(function(){
  function warn(){
    console.log("%c🐉","padding:50px 0px;font-size:300px;color:transparent;text-shadow:0 0 0 #22b369");
    console.log("%c"+${JSON.stringify(consoleStop)}, "color: #1a9456; font-size: 70px; font-weight: bold;");
    console.log("%c"+${JSON.stringify(consoleWarn)}, "color: #d6d6d6; font-size: 21px;");
    console.log("%c"+${JSON.stringify(consoleReport)}, "color: red; font-size: 21px;");
  }
  if (document.readyState === "complete") warn();
  else window.addEventListener("load", warn);
})();`}
        </Script>
      </head>
      <body className={`${nunito.className} m-0 flex min-h-screen flex-col`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem={true}
          disableTransitionOnChange
          storageKey="modrinth-theme"
        >
          <AppTooltipProvider>
          <I18nProvider locale={locale}>
          <AppSettingsSync />
          <SessionWatcher userId={sessionUser?.id ?? null} />
          <CatalogReturnLifecycle />
          <YandexMetrika />
          {!metrikaHidden && (
            <noscript dangerouslySetInnerHTML={{ __html: `<div><img src="https://mc.yandex.ru/watch/${METRIKA_ID}" style="position:absolute; left:-9999px;" alt="" /></div>` }} />
          )}
          <VersionsPreloader />
          <DownloadHistoryTracker />
          <ClickCounter />
          <GameProfileSync />
          <FestiveScoreSync />
          <TopNav account={sessionUser ? { username: sessionUser.username, avatar: userAvatarUrl(sessionUser), admin: isAdmin(sessionUser), badge: pixelBadgeOf(sessionUser) } : null} />
          <nav className="relative z-10 hidden lg:block">
            <div className="container mx-auto px-4 py-3 md:py-4!">
              <div className="flex min-w-0 items-center gap-4 md:gap-6">
                <Suspense fallback={<div className="w-9 h-9 shrink-0"></div>}>
                  <Logo />
                </Suspense>
                <Suspense fallback={null}>
                  <Navigation />
                </Suspense>
              </div>
            </div>
          </nav>
          <DisclaimerBadge />
          <main className="container flex-1">
            {children}
          </main>
          <Suspense fallback={null}>
            <MobileNav />
          </Suspense>
          <PeekKitten />
          <OiiaParty />
          <FestiveGate>
            <FooterSnow />
          </FestiveGate>
          <Footer />
          <ExtensionBanner />
          <CookieNotice />
          <FeedbackThoughtBanner />
          {sessionUser && isGrumpyKitten(sessionUser.id) ? null : (
            <FestiveGate>
              <HalloweenEffects />
              <NewYearEffects />
              <KittenSnowball />
              <BirthdayEffects />
              <MinecraftBirthdayEffects />
            </FestiveGate>
          )}
          </I18nProvider>
          </AppTooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
