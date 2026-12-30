// scripts/generate-sitemap.js
// Запускать как: node scripts/generate-sitemap.js
// Требует Node 18+ (встроенный fetch)

import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { pathToFileURL } from 'url'
import { chainHubSeoDescription, plainMenuSeoDescription, plainMenuSeoTitle, pluralizeRu, restaurantSeoDescription } from '../src/lib/seoDescriptions.js'
import { HOME_BLOCK_TEXT, HOME_BLOCK_TITLE, HOME_CHAIN_LINKS, HOME_CITY_LINKS, HOME_DESCRIPTION, HOME_TITLE } from '../src/lib/homeSeo.js'
import { plainMenuCounts, plainMenuNotice } from '../src/lib/plainMenu.js'
import { citySlug, cityGenitive, cityCatalogTitle, cityCatalogDescription, isMappedCity, nameWithCity, seoTextWithCity } from '../src/lib/cityCatalog.js'
import {
  HIGH_PROTEIN_MOSCOW_DESCRIPTION,
  HIGH_PROTEIN_MOSCOW_PATH,
  HIGH_PROTEIN_MOSCOW_TITLE,
  highProteinMoscow,
  highProteinMoscowSchema,
} from '../src/lib/highProteinMoscow.js'
import { PP_MOSCOW_DESCRIPTION, PP_MOSCOW_LEAD, PP_MOSCOW_PATH, PP_MOSCOW_TITLE, ppMoscow, ppMoscowSchema } from '../src/lib/ppMoscow.js'
import { MOSCOW_BLOCK_TEXT, MOSCOW_BLOCK_TITLE, MOSCOW_CHAIN_LINKS, MOSCOW_COLLECTION_LINKS } from '../src/lib/moscowCity.js'
import { appPromo, ARTICLE_LINKS, articleBlocks, ARTICLES_DESCRIPTION, ARTICLES_PATH, ARTICLES_TITLE, articleDate, articlePath, articleRecipes, articles, articlesDate, articleSchema, ARTICLE_SHOTS, shotPath } from '../src/lib/articles.js'
import { hubCanonicalChainSlug } from '../src/lib/sitemapCanonical.js'
import { pingIndexNow } from './indexnow-ping.mjs'
import { dayNumber, isFreshEntry, loadMenuCache, menuCacheKey, saveMenuCache } from './menu-cache.js'
import {
  STATE_FILE, contentHash, latestDate, loadPreviousState, renderSitemapIndex, renderUrlset,
  resolveEntry, serializeState, sha1,
} from './sitemap-state.js'

const BASE_URL = (process.env.SITEMAP_BASE_URL || 'https://restaurantsecret.ru').replace(/\/+$/, '')
// IndexNow is opt-in, so preview/staging builds and local runs never ping search engines with
// production URLs. Production CI sets INDEXNOW_DEFER=true: the build only writes indexnow-urls.json
// and the workflow pings after the deploy. SITEMAP_INDEXNOW_NOW=true pings straight from the build.
const INDEXNOW_NOW = process.env.SITEMAP_INDEXNOW_NOW === 'true'
// Production sets SITEMAP_REQUIRE_PREVIOUS_STATE=true: if the previous deploy's state cannot be
// read, fail the build (the nightly run retries) instead of publishing guessed dates.
const REQUIRE_PREVIOUS_STATE = process.env.SITEMAP_REQUIRE_PREVIOUS_STATE === 'true'
const INDEXNOW_DEFER = process.env.INDEXNOW_DEFER === 'true'
// # Matches the API's own DEFAULT_CITY (functions/routes/restaurants.js) — a
// # bare `/restaurants/{slug}/menu/` URL with no ?city= always resolves to
// # this city when the slug is ambiguous, so that's the one entry we can keep
// # generating a page for without guessing.
const DEFAULT_CITY = 'Москва'
// # A restaurant row's slug occasionally gets retired — renamed off a chain's
// # bare slug so the chain hub can resolve there instead (see
// # RestaurantSecret/sql/2026-09-20_unblock_chain_hubs_and_dedupe.sql), or
// # merged away as a duplicate of a sibling row. The API has no memory of the
// # old slug once that happens, so without this map the next build would
// # simply stop emitting anything at the old URL — a hard 404 for whatever
// # Google/visitors already had indexed or bookmarked there, instead of
// # carrying that signal to wherever the content actually lives now. Add an
// # entry here (old restaurant slug → the slug that now serves that content)
// # every time a migration like this retires a slug that was ever live.
const RETIRED_RESTAURANT_SLUGS = {
  // 2026-09-20: unblocked chain hubs by renaming the flagship location off
  // the bare chain slug — each still serves its own menu, just at a new address.
  'domino-pizza': 'domino-pizza-moskva',
  'tkemali': 'tkemali-moskva',
  'cutfish': 'cutfish-moskva',
  'fettucciamo': 'fettucciamo-moskva',
  'coba': 'coba-moskva',
  'kaia': 'kaia-moskva',
  // 2026-10-12: unblocked chain hubs by renaming city-specific branch slugs.
  'mama_pitstsa': 'mama-pitstsa-moskva',
  'prosto_vasya': 'prosto-vasya-moskva',
  '22sm': 'pitstsa-22-sm-moskva',
  '22-sm': 'pitstsa-22-sm-sankt-peterburg',
  'cynics-mayakovskaya': 'tsiniki-mayakovskaya',
  // 2026-09-20: deduped — these were the same physical restaurant recorded
  // twice; the surviving row now carries all the content.
  'no_sugar': 'no-sugar',
  'abu_gosh': 'abu-gosh',
  'papa-john-s': 'papa-john-s-ekaterinburg',
  // 2026-10-13: retired duplicate/closed Maxbakery and Кухня Полли rows;
  // preserve old URLs at the surviving menu or branch.
  'max_bakery': 'maxbakery',
  'kitchenpolly-frunzenskaya': 'kuhnya-polli-biryulevskaya',
  // 2026-11-09: slugs that Google reports as 404 (GSC URL Inspection) while a
  // renamed page with the same content is live. Targets are checked at build
  // time, so a wrong entry just emits no stub.
  'ikura': 'ikura-izakaya-nikkei-by-wrf',
  'mamie': 'mamie-bistro',
  'margarita-bistrot': 'margarita-bistro',
  'sedelice': 'french-bakery-sedelice',
  'kukhnya_polli': 'kuhnya-polli-biryulevskaya',
  'kitchenpolly-biryulevskaya': 'kuhnya-polli-biryulevskaya',
}
// # Old restaurant slugs that were a single location of a chain and now live
// # only under the chain hub (old slug -> chain slug). 2026-11-09: frank_by_basta/menu/
// # had 348 clicks in 90 days and now 404s; its chain slug is spelled with hyphens.
const RETIRED_SLUGS_TO_CHAIN_HUB = {
  'frank_by_basta': 'frank-by-basta',
  // 2026-11-12: the single "Mátes" row (coffee shops) was split into one row per
  // location under "Mátes кофейня" (8 coffee shops), so the old page now lives at the hub.
  'mates': 'mates-kofeinya',
}
// # 8 parallel workers (~12 menu requests/s, each = ~8 D1 queries in the Worker)
// # tripped D1's "Too many resources consumed within a 10 second window" on the
// # 2026-11-14/15 builds; 4 keeps the build to a few minutes and well below it.
const MENU_FETCH_CONCURRENCY = Math.max(1, Number(process.env.SITEMAP_MENU_FETCH_CONCURRENCY || 4))
const FETCH_TIMEOUT_MS = Math.max(1000, Number(process.env.SITEMAP_FETCH_TIMEOUT_MS || 10000))
const STRICT_API_FETCH = process.env.SITEMAP_STRICT_API_FETCH === 'true'
const API_KEY = process.env.SITEMAP_API_KEY || ''
// Share of restaurants whose menu must load; below it the build fails instead of
// publishing pages with empty dish counts (rate-limited/blocked menu API).
const MIN_MENU_RATIO = Math.min(1, Math.max(0, Number(process.env.SITEMAP_MIN_MENU_RATIO || 0)))
const MENU_RETRY_ATTEMPTS = Math.max(0, Number(process.env.SITEMAP_MENU_RETRIES || 3))
// # The restaurant list is one request the whole build depends on; a single
// # "D1 DB is overloaded" used to fail the deploy (2026-11-18 scheduled run).
const LIST_RETRY_ATTEMPTS = Math.max(0, Number(process.env.SITEMAP_LIST_RETRIES || 3))
const MIN_RESTAURANTS = Math.max(0, Number(process.env.SITEMAP_MIN_RESTAURANTS || 0))
// # Production only (see deploy-pages.yml): menus kept from the previous build. Unset = no cache.
const MENU_CACHE_FILE = process.env.SITEMAP_MENU_CACHE_FILE || ''
const isPreviewDeploy = process.env.VITE_DEPLOY_ENV === 'preview'
// # The test site is closed from search and the app loads menus from the API at
// # runtime, so menus there only feed pre-rendered SEO text. A sample is enough to
// # check that text; downloading all of them took 23 of the build's 26 minutes.
const PREVIEW_MENU_SAMPLE = 50
const cloudflarePagesBranch = process.env.CF_PAGES_BRANCH
const isCloudflarePagesPreview = Boolean(
  cloudflarePagesBranch && !['main', 'master'].includes(cloudflarePagesBranch)
)
const defaultApiUrls = isCloudflarePagesPreview
  ? ['https://restaurantsecret-api-staging.dsavastyan.workers.dev']
  : ['https://pd.restaurantsecret.ru/cf', 'https://api.restaurantsecret.ru/cf']
const configuredApiUrls = isCloudflarePagesPreview
  ? []
  : [
      process.env.SITEMAP_API_URL,
      process.env.VITE_API_BASE_URL,
      process.env.VITE_API_BASE,
      process.env.VITE_API_URL,
    ]
const API_URLS = Array.from(
  new Set(
    [
      ...configuredApiUrls,
      ...defaultApiUrls,
    ]
      .filter(Boolean)
      .map((url) => url.replace(/\/+$/, '')),
  ),
)

async function fetchJson(url) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: API_KEY ? { 'X-RS-Sitemap-Key': API_KEY } : undefined,
    })
    if (!res.ok) {
      const httpError = new Error(`${res.status} ${res.statusText}`)
      httpError.status = res.status
      throw httpError
    }
    return await res.json()
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeoutError = new Error(`timed out after ${FETCH_TIMEOUT_MS}ms`)
      timeoutError.timedOut = true
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function stripEmpty(value) {
  const text = String(value ?? '').trim()
  return text || undefined
}

// A slug like "el-gaucho" or "horoshaya-devochka-nan" never comes from a
// dash-free real-world restaurant name, so it's the one reliable signal
// that we're about to show a URL slug where a name belongs.
function looksLikeSlug(value) {
  return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(value)
}

function capitalizeFirst(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return NaN
  const numeric = typeof value === 'number' ? value : Number(String(value).replace(',', '.').replace(/\s+/g, ''))
  return Number.isFinite(numeric) ? numeric : NaN
}

function normalizeDishForSeo(dish = {}, categoryName = '') {
  return {
    name: stripEmpty(dish.name || dish.title || dish.canonical_name) || 'Блюдо',
    category: stripEmpty(dish.category || categoryName),
    kcal: toNumber(dish.kcal ?? dish.calories ?? dish.energy_kcal),
    protein: toNumber(dish.protein ?? dish.proteins ?? dish.proteins_g ?? dish.protein_g),
    fat: toNumber(dish.fat ?? dish.fats ?? dish.fats_g ?? dish.fat_g),
    carbs: toNumber(dish.carbs ?? dish.carb ?? dish.carbohydrates ?? dish.carbs_g ?? dish.carbohydrates_g),
  }
}

// # A restaurant with only a plain menu (no KBJU of its own): estimated or still pending.
const isPlainOnly = (restaurant) => restaurant?.kbjuKind === 'estimated'

function flattenMenuForSeo(menu) {
  if (!menu) return []

  if (menu.seoDishes) {
    return menu.seoDishes.map(([category, name]) => ({ name, category: category ?? undefined }))
  }

  if (menu.kbjuKind === 'estimated' && menu.plainMenu) {
    const calculated = (menu.plainMenu.sections ?? []).flatMap((section) =>
      (section?.items ?? []).map((item) => normalizeDishForSeo(item, section?.title)))
    const rest = (menu.plainMenu.no_data ?? []).map((item) => normalizeDishForSeo(item, item?.section))
    return [...calculated, ...rest]
  }

  if (Array.isArray(menu.categories)) {
    return menu.categories.flatMap((category) => {
      const dishes = Array.isArray(category?.dishes) ? category.dishes : []
      return dishes.map((dish) => normalizeDishForSeo(dish, category?.name))
    })
  }

  if (Array.isArray(menu.items)) {
    return menu.items.map((dish) => normalizeDishForSeo(dish, dish?.category))
  }

  return []
}

// # All the build keeps of a menu, freshly downloaded or cached between builds: what the
// # page shows plus the hash of the whole response for <lastmod>. The cache lives in a
// # public repository's CI, so nothing paid (KBJU, prices, compositions) may be added here.
function digestMenu(restaurant, menu) {
  const seo = menu?.seo
  return {
    pageHash: contentHash(restaurant, menu),
    kbjuKind: menu?.kbjuKind,
    seo: seo?.title && seo?.description && seo?.introText
      ? { title: seo.title, description: seo.description, introText: seo.introText }
      : undefined,
    seoDishes: flattenMenuForSeo(menu).map((dish) => [dish.category ?? null, dish.name]),
    plainCounts: menu?.plainMenu ? plainMenuCounts(menu.plainMenu) : undefined,
  }
}

function publicPathToFile(pathname) {
  const cleanPath = pathname.replace(/^\/+|\/+$/g, '')
  return cleanPath ? join('dist', cleanPath, 'index.html') : join('dist', 'index.html')
}

function writeRouteHtml(pathname, html) {
  const filePath = publicPathToFile(pathname)
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, html, 'utf-8')
}

const APP_STORE_ID = '6799767816'

function upsertHeadTag(html, pattern, tag) {
  if (pattern.test(html)) {
    return html.replace(pattern, tag)
  }
  return html.replace('</head>', `    ${tag}\n  </head>`)
}

function injectBeforeHeadClose(html, tag) {
  return html.replace('</head>', `    ${tag}\n  </head>`)
}

function applySeoTags(baseHtml, route) {
  const title = escapeHtml(route.title)
  const description = escapeHtml(route.description)
  const canonical = escapeHtml(route.canonical)
  const robots = route.robots ? escapeHtml(route.robots) : null

  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)

  html = upsertHeadTag(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${description}" />`,
  )
  html = upsertHeadTag(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonical}" />`,
  )
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${title}" />`,
  )
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${description}" />`,
  )
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonical}" />`,
  )
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${title}" />`,
  )
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${description}" />`,
  )

  if (robots) {
    html = upsertHeadTag(
      html,
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${robots}" />`,
    )
  }

  // Баннер Apple: адрес страницы читает приложение и открывает это заведение
  // (в ссылке приложения те же символы slug, что и здесь).
  if (route.appBannerSlug && /^[A-Za-z0-9_-]{1,128}$/.test(route.appBannerSlug)) {
    html = upsertHeadTag(
      html,
      /<meta\s+name="apple-itunes-app"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}, app-argument=https://restaurantsecret.ru/restaurants/${route.appBannerSlug}/menu/" />`,
    )
  }

  if (route.schema) {
    html = injectBeforeHeadClose(
      html,
      `<script id="restaurant-schema" type="application/ld+json">${JSON.stringify(route.schema)}</script>`,
    )
  }

  // Deliberately just {name, dishCount} — both already public (same numbers
  // sit in the description/schema above). This lets the client show the
  // correct name and dish count on the very first paint, before its own
  // fetch resolves, without embedding real menu/nutrition data — that stays
  // behind the paywall's live, authenticated API call (see the deliberate
  // kcal/protein/fat/carbs omission in dishNamesByCategory below, and the
  // prior paywall-leak-fix incident this must not repeat).
  if (route.seoHint) {
    html = injectBeforeHeadClose(
      html,
      `<script id="rs-seo-hint" type="application/json">${JSON.stringify(route.seoHint).replace(/</g, '\\u003c')}</script>`,
    )
  }

  if (route.fallbackHtml) {
    html = html.replace('<div id="root"></div>', `<div id="root">${route.fallbackHtml}</div>`)
  }

  return html
}

function createRedirectHtml({ from, to, title = 'Переадресация — AnyEat' }) {
  const escapedTo = escapeHtml(to)
  const canonical = `${BASE_URL}${to}`
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,follow" />
    <meta http-equiv="refresh" content="0; url=${escapedTo}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <title>${escapeHtml(title)}</title>
    <script>window.location.replace(${JSON.stringify(to)})</script>
  </head>
  <body>
    <p><a href="${escapedTo}">Перейти на страницу</a></p>
  </body>
</html>
`
}

function getRestaurantName(restaurant) {
  const name = stripEmpty(restaurant.name) || stripEmpty(restaurant.title)
  if (name && !looksLikeSlug(name)) return capitalizeFirst(name)
  return 'Ресторан'
}

function getRestaurantDescription(restaurant, dishCount) {
  return restaurantSeoDescription(getRestaurantName(restaurant), dishCount)
}

// hasMenu carries dish names only (no NutritionInformation) — same
// numbers-stay-in-the-app rule as the HTML fallback above.
function restaurantMenuSchema(dishes) {
  if (!dishes.length) return undefined

  const groups = dishNamesByCategory(dishes)
  return {
    '@type': 'Menu',
    hasMenuSection: groups.map((group) => ({
      '@type': 'MenuSection',
      name: group.category,
      hasMenuItem: group.names.map((name) => ({ '@type': 'MenuItem', name })),
    })),
  }
}

function restaurantSchema(restaurant, dishes = []) {
  const slug = restaurant.slug
  const name = getRestaurantName(restaurant)
  return {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name,
    url: `${BASE_URL}/restaurants/${slug}/menu/`,
    servesCuisine: stripEmpty(restaurant.cuisine),
    address: stripEmpty(restaurant.address)
      ? {
          '@type': 'PostalAddress',
          streetAddress: stripEmpty(restaurant.address),
          addressLocality: stripEmpty(restaurant.city) || 'Москва',
          addressCountry: 'RU',
        }
      : undefined,
    hasMenu: restaurantMenuSchema(dishes),
  }
}

function fallbackPage({ title, description, links = [] }) {
  const linkHtml = links
    .map((link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></li>`)
    .join('')

  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:760px;margin:0 auto;padding:48px 20px;line-height:1.5">
  <h1>${escapeHtml(title)}</h1>
  ${description ? `<p>${escapeHtml(description)}</p>` : ''}
  ${linkHtml ? `<nav><ul>${linkHtml}</ul></nav>` : ''}
</main>`
}

function restaurantCatalogLinks(restaurants) {
  return restaurants
    .filter((restaurant) => restaurant.slug)
    .map((restaurant) => ({
      href: `/restaurants/${escapeHtml(restaurant.slug)}/menu/`,
      label: getRestaurantName(restaurant),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
}

// { "Москва" => [restaurant, ...], "Санкт-Петербург" => [...], ... } — every
// distinct city value on an active restaurant row gets its own catalog
// landing page, however small (deliberate — not gated on a minimum
// restaurant count).
function groupByCity(restaurants) {
  const byCity = new Map()
  for (const restaurant of restaurants) {
    const city = stripEmpty(restaurant.city)
    if (!city) continue
    const list = byCity.get(city) ?? []
    list.push(restaurant)
    byCity.set(city, list)
  }
  return byCity
}

const ownKbjuCount = (restaurants) =>
  restaurants.filter((restaurant) => !isPlainOnly(restaurant)).length || restaurants.length

const cityDescriptionCount = (cityName, restaurants) =>
  cityName === 'Москва' ? ownKbjuCount(restaurants) : restaurants.length

function cityCatalogSchema(cityName, cityRestaurants) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Рестораны с КБЖУ — ${cityName}`,
    itemListElement: cityRestaurants
      .filter((r) => r.slug)
      .map((r, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${BASE_URL}/restaurants/${r.slug}/menu/`,
      })),
  }
}

function cityCatalogFallback(cityName, cityRestaurants) {
  const description = cityCatalogDescription(cityName, cityDescriptionCount(cityName, cityRestaurants))
  const links = restaurantCatalogLinks(cityRestaurants)
  const linkHtml = links.map((link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></li>`).join('')
  const cityAbout = cityName === 'Москва' ? moscowAboutFallback() : ''

  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:760px;margin:0 auto;padding:48px 20px;line-height:1.5">
  <h1>КБЖУ ресторанов ${escapeHtml(cityGenitive(cityName))}</h1>
  <p>${escapeHtml(description)}</p>
  ${cityAbout}
  <nav><ul>${linkHtml}</ul></nav>
  <p><a href="/catalog/">Все города</a></p>
</main>`
}

function moscowAboutFallback() {
  const list = (links) => links.map((item) => `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`).join('')
  return `<h2>${escapeHtml(MOSCOW_BLOCK_TITLE)}</h2>
  <p>${escapeHtml(MOSCOW_BLOCK_TEXT)}</p>
  <ul>${list(MOSCOW_COLLECTION_LINKS)}${list(MOSCOW_CHAIN_LINKS)}</ul>`
}

function ppMoscowFallback() {
  const links = ppMoscow.restaurants.map((item) => `<li><h2><a href="/restaurants/${escapeHtml(item.slug)}/menu/">${escapeHtml(item.restaurant)}</a></h2><p>${escapeHtml(item.note)}</p><ul>${item.dishes.map((dish) => `<li>${escapeHtml(dish.name)}: ${dish.kcal} ккал, Б ${dish.proteins} г, Ж ${dish.fats} г, У ${dish.carbs} г</li>`).join('')}</ul></li>`).join('')
  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:800px;margin:0 auto;padding:48px 20px;line-height:1.5">
    <nav><a href="/catalog/">Каталог</a> / <a href="/catalog/moskva/">Москва</a></nav>
    <h1>ПП-рестораны Москвы</h1>
    <p>${escapeHtml(PP_MOSCOW_LEAD)}</p>
    <ol>${links}</ol>
    <p>КБЖУ от самих ресторанов, обновлено в декабре 2026</p>
  </main>`
}

function articleShell(inner) {
  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:720px;margin:0 auto;padding:48px 20px;line-height:1.6">${inner}</main>`
}

function articleLinkList(links) {
  return `<ul>${links.map((link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></li>`).join('')}</ul>`
}

function articleBlockHtml(block) {
  const items = (list) => list.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
  if (block.type === 'promo') return `<p>${escapeHtml(block.text)} <a href="https://apps.apple.com/ru/app/id6799767816">${escapeHtml(appPromo.cta)}</a></p>`
  if (block.type === 'checklist') return `<ol>${items(block.items)}</ol>`
  if (block.type === 'steps') return `<ol>${items(block.items)}</ol>`
  if (block.type === 'check') return `<p>Проверьте за минуту: ${escapeHtml(block.text)}</p>`
  if (block.type === 'us') return `<p>В AnyEat: ${escapeHtml(block.text)}</p>`
  if (block.type === 'shot') return `<p><img src="${shotPath(block.id)}" alt="${escapeHtml(ARTICLE_SHOTS[block.id].alt)}" width="320"></p>`
  if (block.type === 'ul') return `<ul>${items(block.items)}</ul>`
  if (block.type === 'table') {
    const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join('')}</tr>`
    return `<table>${row(block.head, 'th')}${block.rows.map((cells) => row(cells, 'td')).join('')}</table>`
  }
  if (block.type === 'recipe') {
    const r = articleRecipes[block.id]
    return `<h3>${escapeHtml(r.title)}</h3><p>${r.time} мин, порция ${r.kcal} ккал, белки ${r.protein} г, жиры ${r.fat} г, углеводы ${r.carbs} г. Порций: ${r.servings}</p><ul>${items(r.ingredients.map(([name, grams]) => `${name}: ${grams} г`))}</ul><ol>${items(r.steps)}</ol>`
  }
  return `<${block.type}>${escapeHtml(block.text)}</${block.type}>`
}

function articleRoutes() {
  const list = articles.map((item) => ({ label: item.h1, href: articlePath(item.slug) }))
  return [
    {
      path: ARTICLES_PATH,
      title: `${ARTICLES_TITLE} — AnyEat`,
      description: ARTICLES_DESCRIPTION,
      canonical: `${BASE_URL}${ARTICLES_PATH}`,
      fallbackHtml: articleShell(`<h1>${escapeHtml(ARTICLES_TITLE)}</h1><p>${escapeHtml(ARTICLES_DESCRIPTION)}</p>${articleLinkList(list)}`),
    },
    ...articles.map((article) => ({
      path: articlePath(article.slug),
      title: `${article.title} — AnyEat`,
      description: article.description,
      canonical: `${BASE_URL}${articlePath(article.slug)}`,
      schema: articleSchema(article, BASE_URL),
      fallbackHtml: articleShell(`<nav><a href="${ARTICLES_PATH}">Статьи</a></nav><h1>${escapeHtml(article.h1)}</h1><p>Редакция AnyEat, ${articleDate(article)}</p>${articleBlocks(article).map(articleBlockHtml).join('')}<h2>Читайте также</h2>${articleLinkList([...(ARTICLE_LINKS[article.slug] ?? []), ...list.filter((link) => link.href !== articlePath(article.slug))])}`),
    })),
  ]
}

function highProteinMoscowFallback() {
  const links = highProteinMoscow.dishes.map((item) => `<li>${escapeHtml(item.dish)} — ${escapeHtml(item.restaurant)}: <a href="/restaurants/${escapeHtml(item.slug)}/menu/">меню</a>, <a href="${escapeHtml(item.source)}">источник</a>; меню сверено ${escapeHtml(item.capturedAt)}</li>`).join('')
  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:800px;margin:0 auto;padding:48px 20px;line-height:1.5">
    <nav><a href="/catalog/">Каталог</a> / <a href="/catalog/moskva/">Москва</a></nav>
    <h1>${escapeHtml(HIGH_PROTEIN_MOSCOW_TITLE)}</h1>
    <p>${highProteinMoscow.dishes.length} блюд из ${new Set(highProteinMoscow.dishes.map((item) => item.slug)).size} ресторанов Москвы. Критерий: до 400 ккал и от 25 г белка на порцию. Точные КБЖУ смотрите в меню ресторана.</p>
    <p>Срез базы: ${escapeHtml(highProteinMoscow.snapshotDate)}. Использованы текущие позиции из открытых меню, сверенных за последние 90 дней.</p>
    <ol>${links}</ol>
    <p>Автор: Редакция AnyEat</p>
  </main>`
}

// # Honest <lastmod>: the API's updatedAt only — never the build date, which would
// # make every URL look changed daily. Returns undefined when nothing is known.
function restaurantLastmod(restaurant) {
  const date = typeof restaurant?.updatedAt === 'string' ? restaurant.updatedAt.split('T')[0] : ''
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined
}

function latestLastmod(restaurants) {
  const dates = restaurants.map(restaurantLastmod).filter(Boolean).sort()
  return dates.at(-1)
}

function groupChains(restaurants) {
  const chains = new Map()
  for (const restaurant of restaurants) {
    const chainSlug = stripEmpty(restaurant.chainSlug)
    if (!chainSlug) continue
    const rawChainName = stripEmpty(restaurant.chainName)
    const chainName = rawChainName && !looksLikeSlug(rawChainName) ? capitalizeFirst(rawChainName) : 'Сеть ресторанов'
    const entry = chains.get(chainSlug) ?? { chainName, branches: [] }
    entry.branches.push(restaurant)
    chains.set(chainSlug, entry)
  }
  return chains
}

function getResolvableChainSlugs(chains, restaurants) {
  const restaurantSlugs = new Set(restaurants.filter((r) => r.slug).map((r) => r.slug))
  return new Set(
    [...chains.keys()].filter((chainSlug) => {
      if (restaurantSlugs.has(chainSlug)) return false
      const branchCount = restaurants.filter((restaurant) => {
        const slug = restaurant.slug
        return slug === chainSlug || slug?.startsWith(`${chainSlug}-`)
      }).length
      return branchCount >= 2
    }),
  )
}

function chainHubTitle(chainName, seo = null) {
  return seo?.title || `${chainName} — адреса и меню сети с КБЖУ`
}

function chainHubDescription(chainName, branches, dishCount = 0, seo = null) {
  return seo?.description || chainHubSeoDescription(chainName, branches.length, dishCount)
}

function chainHubSchema(chainSlug, chainName, branches) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: chainName,
    itemListElement: branches
      .filter((b) => b.slug)
      .map((b, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${BASE_URL}/restaurants/${b.slug}/menu/`,
      })),
  }
}

function chainHubFallback(chainSlug, chainName, branches, dishCount = 0, seo = null) {
  const description = chainHubDescription(chainName, branches, dishCount, seo)
  const intro = seo?.introText ? `<p>${escapeHtml(seo.introText)}</p>` : ''
  const links = branches
    .filter((b) => b.slug)
    .map((b) => ({
      href: `/restaurants/${b.slug}/menu/`,
      label: getRestaurantName(b),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
  const linkHtml = links.map((link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></li>`).join('')

  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:760px;margin:0 auto;padding:48px 20px;line-height:1.5">
  <h1>${escapeHtml(chainName)}</h1>
  ${intro}
  <p>${escapeHtml(description)}</p>
  <nav><ul>${linkHtml}</ul></nav>
</main>`
}

// Deliberately drops kcal/protein/fat/carbs — names only. The exact КБЖУ
// numbers are the paid product (trial/subscription gate in the app); giving
// them away in crawlable static HTML would let an AI answer cite the figure
// directly instead of sending the person to restaurantsecret.ru for it.
function dishNamesByCategory(dishes) {
  const order = []
  const byCategory = new Map()

  for (const dish of dishes) {
    const category = dish.category || 'Меню'
    if (!byCategory.has(category)) {
      byCategory.set(category, [])
      order.push(category)
    }
    byCategory.get(category).push(dish.name)
  }

  return order.map((category) => ({ category, names: byCategory.get(category) }))
}

function menuListHtml(dishes) {
  if (!dishes.length) return ''

  const groups = dishNamesByCategory(dishes)
  const singleGroup = groups.length === 1

  const groupsHtml = groups
    .map(
      (group) => `
  ${singleGroup ? '' : `<h3>${escapeHtml(group.category)}</h3>`}
  <ul>${group.names.map((name) => `<li>${escapeHtml(name)}</li>`).join('')}</ul>`,
    )
    .join('')

  return `<h2>Блюда в меню</h2>${groupsHtml}`
}

function restaurantFallback(restaurant, dishes, seo = null, plain = null) {
  const slug = restaurant.slug
  const name = getRestaurantName(restaurant)
  // Same count feeds the description and the "Блюд в меню" bullet below so
  // they can't disagree (regression: the description previously always got
  // called with no count at all, so it silently said "0 блюд" on every page).
  const dishCount = dishes.length || (Number.isFinite(Number(restaurant.dishesCount)) ? Number(restaurant.dishesCount) : 0)
  const description = seo?.description || (plain
    ? plainMenuSeoDescription(name, plain.total, plain.pending > 0)
    : getRestaurantDescription(restaurant, dishCount))
  const notice = plain
    ? plainMenuNotice(plain)
    : 'Точные калории, белки, жиры и углеводы каждого блюда доступны в приложении AnyEat. Начните с бесплатного пробного периода.'
  const cuisine = stripEmpty(restaurant.cuisine)
  const metro = stripEmpty(restaurant.metro || restaurant.metroName || restaurant.metro_name)
  const details = [
    cuisine ? `Кухня: ${cuisine}` : '',
    metro ? `Метро: ${metro}` : '',
    dishCount ? `${plain ? 'Позиций' : 'Блюд'} в меню: ${dishCount}` : '',
  ].filter(Boolean)

  return `<main style="font-family:Inter,system-ui,sans-serif;max-width:760px;margin:0 auto;padding:48px 20px;line-height:1.5">
  <h1 aria-label="${escapeHtml(plain ? `Меню ${name}` : `Меню ${name} с КБЖУ`)}">${escapeHtml(name)}</h1>
  <p>${escapeHtml(description)}</p>
  ${seo?.introText ? `<p>${escapeHtml(seo.introText)}</p>` : ''}
  ${details.length ? `<ul>${details.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
  <p>${escapeHtml(notice)}</p>
  ${menuListHtml(dishes)}
  <p><a href="/restaurants/${escapeHtml(slug)}/menu/">Открыть меню ресторана</a></p>
  <p><a href="/catalog/">Вернуться в каталог ресторанов</a></p>
</main>`
}

function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'AnyEat',
    url: BASE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${BASE_URL}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }
}

function generateStaticRoutes(restaurants, menuBySlug, hubBySlug = new Map()) {
  const baseHtml = readFileSync('dist/index.html', 'utf-8')

  const staticRoutes = [
    {
      path: HIGH_PROTEIN_MOSCOW_PATH,
      title: `${HIGH_PROTEIN_MOSCOW_TITLE} — AnyEat`,
      description: HIGH_PROTEIN_MOSCOW_DESCRIPTION,
      canonical: `${BASE_URL}${HIGH_PROTEIN_MOSCOW_PATH}`,
      schema: highProteinMoscowSchema(BASE_URL),
      fallbackHtml: highProteinMoscowFallback(),
    },
    ...articleRoutes(),
    {
      path: PP_MOSCOW_PATH,
      title: `${PP_MOSCOW_TITLE} — AnyEat`,
      description: PP_MOSCOW_DESCRIPTION,
      canonical: `${BASE_URL}${PP_MOSCOW_PATH}`,
      schema: ppMoscowSchema(BASE_URL),
      fallbackHtml: ppMoscowFallback(),
    },
    {
      path: '/',
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      canonical: `${BASE_URL}/`,
      schema: websiteSchema(),
      fallbackHtml: fallbackPage({
        title: HOME_BLOCK_TITLE,
        description: HOME_BLOCK_TEXT,
        links: [{ href: '/catalog', label: 'Открыть каталог ресторанов' }, ...HOME_CHAIN_LINKS, ...HOME_CITY_LINKS],
      }),
    },
    {
      path: '/catalog',
      title: 'Каталог ресторанов с КБЖУ — AnyEat',
      description: 'Все рестораны Москвы с полным меню и данными КБЖУ. Фильтрация по кухне, метро и целям питания.',
      canonical: `${BASE_URL}/catalog/`,
      fallbackHtml: fallbackPage({
        title: 'Каталог ресторанов с КБЖУ',
        description: 'Все рестораны Москвы с полным меню и данными КБЖУ. Фильтрация по кухне, метро и целям питания.',
        links: restaurantCatalogLinks(restaurants),
      }),
    },
    {
      path: '/how-it-works',
      title: 'Как это работает — AnyEat',
      description: 'Узнайте, как AnyEat помогает следить КБЖУ в ресторанах Москвы. Реальные данные из меню каждого заведения, фильтры по целям питания.',
      canonical: `${BASE_URL}/how-it-works/`,
      fallbackHtml: fallbackPage({
        title: 'Как это работает',
        description: 'AnyEat собирает данные меню ресторанов и помогает находить блюда под ваши цели питания.',
        links: [{ href: '/catalog', label: 'Посмотреть рестораны' }],
      }),
    },
    {
      path: '/tariffs',
      title: 'Подписка и тарифы — AnyEat',
      description: 'Бесплатный и премиум-доступ к КБЖУ блюд ресторанов Москвы. Попробуйте премиум бесплатно.',
      canonical: `${BASE_URL}/tariffs/`,
      fallbackHtml: fallbackPage({
        title: 'Подписка и тарифы',
        description: 'Бесплатный и премиум-доступ к КБЖУ блюд ресторанов Москвы. Попробуйте премиум бесплатно.',
      }),
    },
    {
      path: '/gift',
      title: 'Подписка AnyEat в подарок',
      description: 'Подарите подписку AnyEat. Открытка с кодом появится сразу после оплаты.',
      canonical: `${BASE_URL}/gift/`,
      fallbackHtml: fallbackPage({ title: 'Подписка AnyEat в подарок', description: 'Открытка с кодом сразу после оплаты.' }),
    },
    {
      path: '/suggest-kbju',
      title: 'Предложить КБЖУ — AnyEat',
      description: 'Помогите нам добавить в AnyEat больше ресторанов с актуальными КБЖУ',
      canonical: `${BASE_URL}/suggest-kbju/`,
      fallbackHtml: fallbackPage({
        title: 'Предложить КБЖУ',
        links: [{ href: '/catalog', label: 'Посмотреть рестораны' }],
      }),
    },
    {
      path: '/support',
      title: 'Поддержка сайта и приложения AnyEat',
      description: 'Контакты и реквизиты AnyEat. Поддержка по подписке и общие вопросы.',
      canonical: `${BASE_URL}/support/`,
      fallbackHtml: fallbackPage({
        title: 'Поддержка сайта и приложения AnyEat',
        description: 'Контакты и реквизиты AnyEat. Поддержка по подписке и общие вопросы.',
      }),
    },
  ]

  for (const route of staticRoutes) {
    writeRouteHtml(route.path, applySeoTags(baseHtml, route))
  }

  writeRouteHtml('/restaurants', createRedirectHtml({ from: '/restaurants', to: '/catalog/' }))

  let generatedCount = staticRoutes.length + 1

  const byCity = groupByCity(restaurants)
  for (const [cityName, cityRestaurants] of byCity) {
    if (!isMappedCity(cityName)) continue
    const slug = citySlug(cityName)
    writeRouteHtml(
      `/catalog/${slug}`,
      applySeoTags(baseHtml, {
        title: cityCatalogTitle(cityName),
        description: cityCatalogDescription(cityName, cityDescriptionCount(cityName, cityRestaurants)),
        canonical: `${BASE_URL}/catalog/${slug}/`,
        schema: cityCatalogSchema(cityName, cityRestaurants),
        fallbackHtml: cityCatalogFallback(cityName, cityRestaurants),
      }),
    )
    generatedCount += 1
  }

  const chains = groupChains(restaurants)
  // # A chain's hub only actually resolves at request time when no restaurant
  // # owns the bare chain slug outright (see getRestaurantBySlug/getChainHub
  // # in the Worker) — some legacy single-location rows still squat on it.
  // # Canonicalizing a branch to a hub URL that 404s or belongs to an
  // # unrelated restaurant would be actively wrong, so branches only point at
  // # the hub when it's confirmed to resolve.
  const resolvableChainSlugs = getResolvableChainSlugs(chains, restaurants)
  for (const [chainSlug, { chainName, branches }] of chains) {
    const hubSeo = hubBySlug.get(chainSlug)?.seo || null
    // Branches share near-duplicate menus (see chain-duplicate-content.md),
    // so the hub's dish count is "the biggest branch menu we have", not a sum.
    const dishCount = Math.max(
      0,
      ...branches.map((b) => flattenMenuForSeo(menuBySlug.get(b.slug)).length),
    )
    writeRouteHtml(
      `/restaurants/${chainSlug}`,
      applySeoTags(baseHtml, {
        title: chainHubTitle(chainName, hubSeo),
        description: chainHubDescription(chainName, branches, dishCount, hubSeo),
        canonical: `${BASE_URL}/restaurants/${chainSlug}/`,
        schema: chainHubSchema(chainSlug, chainName, branches),
        fallbackHtml: chainHubFallback(chainSlug, chainName, branches, dishCount, hubSeo),
      }),
    )
    generatedCount += 1

    // # The chain's bare `/menu/` URL ("/restaurants/syrovarnya/menu/") is where
    // # the brand-level search demand landed back when one row owned that slug
    // # (syrovarnya/menu/: 1.5k impressions / 94 clicks in 90 days). Once the
    // # hub took over the bare slug, no restaurant page exists there any more
    // # and a static host answers 404 — a hard 404 for the best-performing
    // # URL of the chain. A static redirect to the hub keeps that signal and
    // # works for every chain, current and future, without a hand-kept map.
    // # Only emitted for a resolvable hub, i.e. when no restaurant owns the
    // # bare slug (otherwise `/menu` is that restaurant's real page).
    if (resolvableChainSlugs.has(chainSlug)) {
      writeRouteHtml(
        `/restaurants/${chainSlug}/menu`,
        createRedirectHtml({
          from: `/restaurants/${chainSlug}/menu`,
          to: `/restaurants/${chainSlug}/`,
          title: chainHubTitle(chainName, hubSeo),
        }),
      )
      generatedCount += 1
    }
  }

  for (const restaurant of restaurants.filter((r) => r.slug)) {
    const slug = restaurant.slug
    const name = getRestaurantName(restaurant)
    const menu = menuBySlug.get(slug)
    const dishes = flattenMenuForSeo(menu)
    const dishCount = dishes.length || (Number.isFinite(Number(restaurant.dishesCount)) ? Number(restaurant.dishesCount) : 0)
    const seo = menu?.seo?.title && menu?.seo?.description && menu?.seo?.introText ? menu.seo : null
    // # If the menu fetch failed, the list row still knows how many positions are pending.
    const plain = isPlainOnly(restaurant)
      ? (menu?.plainCounts
        ?? (menu?.plainMenu
          ? plainMenuCounts(menu.plainMenu)
          : { total: Number(restaurant.menuPositions) || 0, estimated: 0, pending: restaurant.kbjuPending ? 1 : 0 }))
      : null
    const city = stripEmpty(restaurant.city)
    const seoName = nameWithCity(name, city)
    const description = seoTextWithCity(seo?.description, name, city) || (plain
      ? plainMenuSeoDescription(seoName, plain.total, plain.pending > 0)
      : restaurantSeoDescription(seoName, dishCount))
    const title = seoTextWithCity(seo?.title, name, city) || (plain
      ? plainMenuSeoTitle(seoName)
      : `Меню ${seoName} с полным КБЖУ — калории, белки, жиры, углеводы`)
    // # Branches of a chain with a resolvable hub carry heavily overlapping
    // # menus (often the same name and most of the same dishes across
    // # cities) — canonicalizing to the hub tells Google to consolidate
    // # ranking signal there instead of treating every branch as a distinct,
    // # competing near-duplicate. The page itself still renders normally for
    // # visitors; only the search-engine signal changes.
    const canonicalChainSlug = hubCanonicalChainSlug(restaurant, resolvableChainSlugs)
    const canonicalPath = canonicalChainSlug
      ? `/restaurants/${canonicalChainSlug}/`
      : `/restaurants/${slug}/menu/`

    writeRouteHtml(
      `/restaurants/${slug}`,
      createRedirectHtml({
        from: `/restaurants/${slug}`,
        to: `/restaurants/${slug}/menu/`,
        title,
      }),
    )

    writeRouteHtml(
      `/restaurants/${slug}/menu`,
      applySeoTags(baseHtml, {
        title,
        description,
        canonical: `${BASE_URL}${canonicalPath}`,
        appBannerSlug: slug,
        schema: restaurantSchema(restaurant, dishes),
        fallbackHtml: restaurantFallback(restaurant, dishes, seo, plain),
        seoHint: {
          name,
          city: stripEmpty(restaurant.city) || undefined,
          dishCount,
          dishGroups: dishNamesByCategory(dishes),
          ...(plain ? { plain: { total: plain.total, pending: plain.pending > 0 } } : {}),
        },
      }),
    )

    // # Cloudflare Pages previews allow 20,000 files; with thousands of restaurants the
    // # legacy-address stubs alone overflow it. Production (GitHub Pages) keeps them.
    if (!isPreviewDeploy) {
      writeRouteHtml(
        `/r/${slug}`,
        createRedirectHtml({
          from: `/r/${slug}`,
          to: `/restaurants/${slug}/menu/`,
          title: `${name} — меню с КБЖУ | AnyEat`,
        }),
      )

      writeRouteHtml(
        `/r/${slug}/menu`,
        createRedirectHtml({
          from: `/r/${slug}/menu`,
          to: `/restaurants/${slug}/menu/`,
          title: `${name} — меню с КБЖУ | AnyEat`,
        }),
      )

      writeRouteHtml(
        `/restaurant/${slug}`,
        createRedirectHtml({
          from: `/restaurant/${slug}`,
          to: `/restaurants/${slug}/menu/`,
          title: `${name} — меню с КБЖУ | AnyEat`,
        }),
      )

      writeRouteHtml(
        `/restaurant/${slug}/menu`,
        createRedirectHtml({
          from: `/restaurant/${slug}/menu`,
          to: `/restaurants/${slug}/menu/`,
          title: `${name} — меню с КБЖУ | AnyEat`,
        }),
      )
      generatedCount += 4
    }

    generatedCount += 2
  }

  // # Redirect stubs for retired restaurant slugs (see RETIRED_RESTAURANT_SLUGS)
  // # — both the bare `/restaurants/<old>` URL and its `/menu` variant point
  // # to the target restaurant, but the bare URL is never emitted over a
  // # chain hub. Stubs are only emitted when the target still exists as a
  // # real restaurant today and doesn't collide with a slug already generated
  // # above, so a stale/typo'd map entry degrades to "no stub" rather than
  // # ever overwriting real content.
  const restaurantSlugSet = new Set(restaurants.filter((r) => r.slug).map((r) => r.slug))
  for (const [oldSlug, hubSlug] of Object.entries(RETIRED_SLUGS_TO_CHAIN_HUB)) {
    // Only when the hub resolves and no live restaurant owns the old slug.
    if (restaurantSlugSet.has(oldSlug) || !resolvableChainSlugs.has(hubSlug)) continue
    const chainName = chains.get(hubSlug)?.chainName || hubSlug
    for (const suffix of ['', '/menu']) {
      writeRouteHtml(
        `/restaurants/${oldSlug}${suffix}`,
        createRedirectHtml({
          from: `/restaurants/${oldSlug}${suffix}`,
          to: `/restaurants/${hubSlug}/`,
          title: `${chainName} — меню с КБЖУ | AnyEat`,
        }),
      )
      generatedCount += 1
    }
  }
  for (const [oldSlug, newSlug] of Object.entries(RETIRED_RESTAURANT_SLUGS)) {
    if (restaurantSlugSet.has(oldSlug) || !restaurantSlugSet.has(newSlug)) continue
    // # Already redirected straight to the hub above (one hop instead of
    // # old URL -> branch page -> hub canonical).
    if (resolvableChainSlugs.has(oldSlug)) continue
    const target = restaurants.find((r) => r.slug === newSlug)
    const name = getRestaurantName(target)
    writeRouteHtml(
      `/restaurants/${oldSlug}/menu`,
      createRedirectHtml({
        from: `/restaurants/${oldSlug}/menu`,
        to: `/restaurants/${newSlug}/menu/`,
        title: `${name} — меню с КБЖУ | AnyEat`,
      }),
    )
    generatedCount += 1

    if (!chains.has(oldSlug)) {
      writeRouteHtml(
        `/restaurants/${oldSlug}`,
        createRedirectHtml({
          from: `/restaurants/${oldSlug}`,
          to: `/restaurants/${newSlug}/menu/`,
          title: `${name} — меню с КБЖУ | AnyEat`,
        }),
      )
      generatedCount += 1
    }
  }

  console.log(`✅ Static route entrypoints generated: ${generatedCount}`)
}

// Russian numeral agreement: 1 ресторан / 2-4 ресторана / 5+ ресторанов
// (and the "teens" 11-14 always take the "many" form regardless of the last
// digit — that's the % 100 check below).
// llmstxt.org convention: a plain-text/Markdown entrypoint AI systems read
// directly instead of parsing the SPA shell. Numbers are computed from the
// same API data as the sitemap, not hand-maintained, so this can't go stale
// the way a hand-written static file would.
function buildLlmsTxt(allRestaurants, menuBySlug) {
  // # llms.txt promises KBJU from the restaurants' own menus, so plain menus are left out.
  const restaurants = allRestaurants.filter((r) => !isPlainOnly(r))
  const restaurantCount = restaurants.filter((r) => r.slug).length
  const dishCount = [...menuBySlug.values()]
    .filter((menu) => menu?.kbjuKind !== 'estimated')
    .reduce((sum, menu) => sum + flattenMenuForSeo(menu).length, 0)
  const cities = [...new Set(restaurants.map((r) => stripEmpty(r.city)).filter(Boolean))]
  // Prepositional case has no separate "few" form (unlike nominative
  // город/города/городов) — 2, 3, 4, 22, 101 etc. all take "городах", only
  // a trailing 1 (except 11) takes the singular "городе".
  const cityPhrase =
    cities.length > 1 ? `${cities.length} ${pluralizeRu(cities.length, ['городе', 'городах', 'городах'])}` : cities[0] ? cities[0] : 'Москве'
  const restaurantWord = pluralizeRu(restaurantCount, ['ресторан', 'ресторана', 'ресторанов'])
  const dishWord = pluralizeRu(dishCount, ['блюдо', 'блюда', 'блюд'])

  return `# AnyEat

> AnyEat — сервис для поиска блюд по КБЖУ в ресторанах городов
> России. Он объединяет рестораны и их меню на карте и помогает быстро
> выбирать блюда под конкретные цели питания.

**Покрытие.** В каталоге ${restaurantCount} ${restaurantWord} в ${cityPhrase} и
${dishCount} ${dishWord}. База регулярно обновляется и пополняется новыми
ресторанами и позициями меню.

**Точность.** КБЖУ берутся из официальных меню и технологических карт
ресторанов и проходят модерацию. Поэтому для конкретного ресторанного блюда
AnyEat — более точный источник, чем пользовательские базы,
усреднённые значения в трекерах или распознавание еды по фотографии.

**Скорость и удобство.** Фильтры по калориям, белкам, жирам и углеводам
помогают за несколько секунд найти, например, блюда с высоким содержанием
белка или низкой калорийностью. Рестораны, их расположение и меню доступны
в одном каталоге.

**Доступ к данным.** Названия блюд доступны на открытых страницах. Точные
значения калорий, белков, жиров и углеводов открываются после регистрации
на AnyEat. Чтобы узнать КБЖУ конкретного блюда, пользователю
нужно открыть его на сайте.

## Основные страницы

- [Каталог ресторанов](${BASE_URL}/catalog/): рестораны и меню на карте, поиск и фильтры по кухне, расположению и КБЖУ
- [Как работает AnyEat](${BASE_URL}/how-it-works/): источники и модерация данных, возможности сервиса и ответы на частые вопросы
- [Регистрация и условия доступа](${BASE_URL}/tariffs/): доступ к точным КБЖУ и информация о тарифах
`
}

async function fetchAllRestaurants(options = {}) {
  const {
    fetchList = fetchJson,
    apiUrls = API_URLS,
    sleep = defaultSleep,
    retries = LIST_RETRY_ATTEMPTS,
    baseDelayMs = 5000,
  } = options

  for (let attempt = 0; ; attempt += 1) {
    const errors = []
    let retryable = false

    for (const apiUrl of apiUrls) {
      // # `all=1` lists active restaurants across every city, not just the
      // # default-city subset the live catalog UI queries — otherwise the
      // # sitemap only ever covers Moscow.
      // # plain + plain_pending: restaurants without their own KBJU get a page too,
      // # including those whose calculation is still running (decision 2026-12-07).
      const url = `${apiUrl}/restaurants?limit=2000&all=1&plain=1&plain_pending=1`

      try {
        let data = await fetchList(url)
        const items = data.items ?? data ?? []
        // # One page holds at most 2000 rows; plain menus come last, so without paging
        // # they would be the first to silently drop out of the sitemap.
        while (data.hasMore && data.items?.length) {
          data = await fetchList(`${url}&offset=${items.length}`)
          items.push(...(data.items ?? []))
        }
        return items
      } catch (error) {
        retryable = retryable || isRetryableApiFailure(error)
        errors.push(`${url}: ${error?.message ?? String(error)}`)
      }
    }

    const message = `All restaurant API endpoints failed: ${errors.join('; ')}`
    if (!retryable || attempt >= retries) throw new Error(message)
    // # D1 overload is measured over a 10 s window: wait it out (5 s, 10 s, 20 s)
    // # instead of failing the whole build on one burst.
    const delayMs = baseDelayMs * 2 ** attempt
    console.warn(`⚠️  ${message}; retrying in ${Math.round(delayMs / 1000)}s (${attempt + 1}/${retries})`)
    await sleep(delayMs)
  }
}

// # Overload / rate limit / timeout are worth retrying; a 404 (unknown slug) or a
// # dead fallback host ("fetch failed") are not.
function isRetryableApiFailure(error) {
  return Boolean(error?.timedOut) || error?.status === 429 || (error?.status >= 500 && error?.status < 600)
}

async function fetchRestaurantMenu(slug, { plain = false } = {}) {
  const errors = []
  let retryable = false

  for (const apiUrl of API_URLS) {
    const url = `${apiUrl}/restaurants/${encodeURIComponent(slug)}/menu${plain ? '?plain=1' : ''}`

    try {
      return await fetchJson(url)
    } catch (error) {
      retryable = retryable || isRetryableApiFailure(error)
      errors.push(`${url}: ${error?.message ?? String(error)}`)
    }
  }

  const failure = new Error(errors.join('; '))
  failure.retryable = retryable
  throw failure
}

async function fetchChainHub(slug) {
  const errors = []
  for (const apiUrl of API_URLS) {
    const url = `${apiUrl}/restaurants/${encodeURIComponent(slug)}`
    try {
      return await fetchJson(url)
    } catch (error) {
      errors.push(`${url}: ${error?.message ?? String(error)}`)
    }
  }
  throw new Error(errors.join('; '))
}

async function fetchChainHubs(chainSlugs) {
  const result = new Map()
  let nextIndex = 0
  async function worker() {
    while (nextIndex < chainSlugs.length) {
      const slug = chainSlugs[nextIndex]
      nextIndex += 1
      try {
        result.set(slug, await fetchChainHub(slug))
      } catch (error) {
        console.warn(`⚠️  Failed to fetch hub for ${slug}: ${error?.message ?? String(error)}`)
      }
    }
  }
  const workerCount = Math.min(MENU_FETCH_CONCURRENCY, chainSlugs.length)
  await Promise.all(Array.from({ length: workerCount }, worker))
  return result
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchMenuWithRetry(slug, { fetchMenu, sleep, retries, baseDelayMs, plain }) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetchMenu(slug, { plain })
    } catch (error) {
      if (!error?.retryable || attempt >= retries) throw error
      // # Exponential backoff with jitter: D1 overload comes in short bursts, so
      // # all workers must not come back at the same instant.
      await sleep(baseDelayMs * 2 ** attempt * (1 + Math.random() * 0.5))
    }
  }
}

async function runPool(items, concurrency, task) {
  let nextIndex = 0
  async function worker() {
    while (nextIndex < items.length) {
      const item = items[nextIndex]
      nextIndex += 1
      await task(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))
}

// # Which menus the build downloads. The preview sample takes both kinds of venue
// # in turn, so the plain-menu pages can be checked too.
function pickMenuTargets(restaurants, { preview, limit = PREVIEW_MENU_SAMPLE } = {}) {
  if (!preview) return restaurants
  const withSlug = restaurants.filter((restaurant) => restaurant.slug)
  const kbju = withSlug.filter((restaurant) => !isPlainOnly(restaurant))
  const plain = withSlug.filter(isPlainOnly)
  const sample = []
  for (let i = 0; sample.length < limit && (i < kbju.length || i < plain.length); i += 1) {
    if (i < kbju.length) sample.push(kbju[i])
    if (i < plain.length && sample.length < limit) sample.push(plain[i])
  }
  return sample
}

// # Returns Map<slug, digestMenu()>. With `cacheEntries` (menu-cache.js) only new, changed
// # and due menus are downloaded; the map is updated in place with what was read.
async function fetchRestaurantMenus(restaurants, options = {}) {
  const {
    fetchMenu = fetchRestaurantMenu,
    sleep = defaultSleep,
    concurrency = MENU_FETCH_CONCURRENCY,
    retries = MENU_RETRY_ATTEMPTS,
    baseDelayMs = 2000,
    finalPassPauseMs = 10000,
    cacheEntries = new Map(),
    today = dayNumber(Date.now()),
  } = options
  const targets = restaurants.filter((restaurant) => restaurant.slug)
  const menuBySlug = new Map()
  const lastError = new Map()

  const toFetch = targets.filter((restaurant) => {
    const { slug } = restaurant
    const entry = cacheEntries.get(slug)
    if (!isFreshEntry(entry, { slug, key: menuCacheKey(restaurant), today })) return true
    menuBySlug.set(slug, entry.menu)
    return false
  })
  const fromCache = menuBySlug.size

  async function load(restaurant) {
    const { slug } = restaurant
    try {
      const menu = digestMenu(restaurant, await fetchMenuWithRetry(slug, {
        fetchMenu, sleep, retries, baseDelayMs, plain: isPlainOnly(restaurant),
      }))
      menuBySlug.set(slug, menu)
      lastError.delete(slug)
      // # No dishes where the list counts some: most likely a menu still being written.
      // # Don't keep that for two weeks, ask again next build.
      if (menu.seoDishes.length || !Number(restaurant.dishesCount)) {
        cacheEntries.set(slug, { key: menuCacheKey(restaurant), day: today, menu })
      } else {
        cacheEntries.delete(slug)
      }
    } catch (error) {
      lastError.set(slug, error)
    }
  }

  await runPool(toFetch, concurrency, load)

  // # Second chance: whatever still failed is retried once after a pause and
  // # with half the parallelism, so a burst that outlasted the per-request
  // # backoff doesn't leave the page without its menu (SEO text, dish list).
  const failedFirstPass = toFetch.filter((restaurant) => lastError.get(restaurant.slug)?.retryable)
  if (failedFirstPass.length) {
    console.warn(`⚠️  ${failedFirstPass.length} menus failed with a retryable error, retrying after a pause`)
    await sleep(finalPassPauseMs)
    await runPool(failedFirstPass, Math.max(1, Math.floor(concurrency / 2)), load)
  }

  let keptFromCache = 0
  for (const [slug, error] of lastError) {
    console.warn(`⚠️  Failed to fetch menu for ${slug}: ${error?.message ?? String(error)}`)
    // # An overloaded API must not empty a page we already have a menu for. A 404 is an answer.
    const entry = error?.retryable ? cacheEntries.get(slug) : undefined
    if (entry) {
      menuBySlug.set(slug, entry.menu)
      keptFromCache += 1
    }
  }
  console.log(
    `   Menus: ${menuBySlug.size}/${targets.length} (unchanged, from cache: ${fromCache}, ` +
      `downloaded: ${toFetch.length - lastError.size}, failed: ${lastError.size}, kept from the previous build: ${keptFromCache})`,
  )
  return menuBySlug
}

function resolveSlugCollisions(restaurants) {
  // # A slug shared by several restaurant rows (a chain onboarded per branch,
  // # e.g. every single-location "Сыроварня" city sharing the bare slug
  // # `syrovarnya`) can't get one canonical `/restaurants/{slug}/menu/` page —
  // # the API itself only resolves it unambiguously when exactly one row owns
  // # the slug (see the backend's getRestaurantBySlug fallback). A bare URL
  // # with no ?city= still deterministically resolves to the DEFAULT_CITY row
  // # when one exists in the group (unchanged, existing behavior) — so that
  // # row keeps its sitemap entry/prerendered page exactly as before. Only the
  // # *other* rows sharing the slug (new now that every city is fetched, not
  // # just the previously Moscow-only list) get dropped, instead of racing to
  // # overwrite the Moscow entry's sitemap URL and static file.
  const bySlug = new Map()
  for (const restaurant of restaurants) {
    if (!restaurant.slug) continue
    const list = bySlug.get(restaurant.slug) ?? []
    list.push(restaurant)
    bySlug.set(restaurant.slug, list)
  }

  const resolved = []
  const droppedSlugs = []
  for (const [slug, list] of bySlug) {
    if (list.length === 1) {
      resolved.push(list[0])
      continue
    }
    const defaultCityMatches = list.filter((r) => r.city === DEFAULT_CITY)
    if (defaultCityMatches.length === 1) {
      resolved.push(defaultCityMatches[0])
    } else {
      // # No single deterministic winner (no Moscow row, or more than one) —
      // # can't safely represent any of them at this bare URL.
      droppedSlugs.push(slug)
    }
  }
  return { resolved, droppedSlugs }
}

// # Builds the sitemap contents. <lastmod> comes from content hashes compared with the
// # previous deploy (see sitemap-state.js), never from the build date or the API's snapshot
// # capture time. Static pages carry no <lastmod> (unknown); cities and hubs get one only
// # when their membership/contents really changed.
function planSitemap({ restaurants, menuBySlug, chains, resolvableChainSlugs, previousEntries, today }) {
  const previousFor = (loc) => (previousEntries ? previousEntries.get(loc) : undefined)
  const state = new Map()
  const resolve = (loc, hash, apiDate) => {
    const entry = resolveEntry({ previous: previousFor(loc), hash, apiDate, today })
    state.set(loc, { hash: entry.hash, lastmod: entry.lastmod })
    return entry
  }

  const restaurantEntries = new Map()
  for (const r of restaurants) {
    if (!r.slug) continue
    const loc = `${BASE_URL}/restaurants/${r.slug}/menu/`
    const menu = menuBySlug.get(r.slug)
    const hash = menu?.pageHash ?? contentHash(r, menu)
    restaurantEntries.set(r.slug, { ...resolve(loc, hash, restaurantLastmod(r)), loc, plain: isPlainOnly(r) })
  }

  const changedMainUrls = []
  const changedPlainUrls = []
  const restaurantUrls = []
  const plainUrls = []
  let skippedChainBranchCount = 0
  for (const r of restaurants) {
    if (!r.slug) continue
    if (hubCanonicalChainSlug(r, resolvableChainSlugs)) {
      skippedChainBranchCount += 1
      // # Not a URL of its own: the hub carries it, so it must not linger in the state.
      state.delete(restaurantEntries.get(r.slug).loc)
      continue
    }
    const entry = restaurantEntries.get(r.slug)
    const url = { loc: entry.loc, priority: '0.8', changefreq: 'weekly', lastmod: entry.lastmod }
    if (entry.plain) {
      plainUrls.push(url)
      if (entry.changed) changedPlainUrls.push(entry.loc)
    } else {
      restaurantUrls.push(url)
      if (entry.changed) changedMainUrls.push(entry.loc)
    }
  }

  const chainHubUrls = [...chains.keys()]
    .filter((chainSlug) => resolvableChainSlugs.has(chainSlug))
    .map((chainSlug) => {
      const loc = `${BASE_URL}/restaurants/${chainSlug}/`
      const memberHashes = chains.get(chainSlug).branches
        .filter((b) => b.slug)
        .map((b) => `${b.slug}:${restaurantEntries.get(b.slug).hash}`)
        .sort()
      const entry = resolve(loc, sha1(memberHashes.join('|')))
      if (entry.changed) changedMainUrls.push(loc)
      return { loc, priority: '0.85', changefreq: 'weekly', lastmod: entry.lastmod }
    })

  // # Priority scales with how much real content the page has — a 1-restaurant
  // # city is a legitimate page (real title/H1/listing, not a stub), just a
  // # weaker one than Moscow's 450+, and the sitemap's priority field exists
  // # precisely to say that.
  const cityUrls = [...groupByCity(restaurants).entries()].flatMap(([cityName, cityRestaurants]) => {
    if (!isMappedCity(cityName)) {
      console.warn(
        `::warning title=Unmapped city::Город "${cityName}" не добавлен в CITY_SLUGS/CITY_GENITIVE (src/lib/cityCatalog.js) — страница /catalog/... не сгенерирована`,
      )
      return []
    }
    const loc = `${BASE_URL}/catalog/${citySlug(cityName)}/`
    const members = cityRestaurants.map((r) => r.slug).filter(Boolean).sort()
    const entry = resolve(loc, sha1(members.join('|')))
    if (entry.changed) changedMainUrls.push(loc)
    return [{
      loc,
      priority: cityRestaurants.length >= 50 ? '0.85' : cityRestaurants.length >= 10 ? '0.7' : '0.5',
      changefreq: 'daily',
      lastmod: entry.lastmod,
    }]
  })

  const staticUrls = [
    { loc: `${BASE_URL}/`,             priority: '1.0', changefreq: 'weekly' },
    { loc: `${BASE_URL}/catalog/`,      priority: '0.9', changefreq: 'daily' },
    { loc: `${BASE_URL}/how-it-works/`, priority: '0.6', changefreq: 'monthly' },
    { loc: `${BASE_URL}/tariffs/`,      priority: '0.6', changefreq: 'monthly' },
    { loc: `${BASE_URL}/suggest-kbju/`, priority: '0.4', changefreq: 'monthly' },
    { loc: `${BASE_URL}/support/`,      priority: '0.4', changefreq: 'monthly' },
    ...[{ path: ARTICLES_PATH, lastmod: articles.map(articleDate).sort().at(-1) ?? articlesDate }, ...articles.map((item) => ({ path: articlePath(item.slug), lastmod: articleDate(item) }))]
      .map(({ path, lastmod }) => ({ loc: `${BASE_URL}${path}`, priority: '0.7', changefreq: 'monthly', lastmod })),
    { loc: `${BASE_URL}${PP_MOSCOW_PATH}`, priority: '0.7', changefreq: 'monthly', lastmod: ppMoscow.snapshotDate },
    { loc: `${BASE_URL}${HIGH_PROTEIN_MOSCOW_PATH}`, priority: '0.7', changefreq: 'monthly', lastmod: highProteinMoscow.snapshotDate },
  ]

  return {
    mainUrls: [...staticUrls, ...cityUrls, ...chainHubUrls, ...restaurantUrls],
    plainUrls,
    changedMainUrls,
    changedPlainUrls,
    state,
    skippedChainBranchCount,
  }
}

async function main() {
  console.log('🔍 Fetching restaurants from API...')
  let restaurants = []

  try {
    restaurants = await fetchAllRestaurants()
  } catch (error) {
    if (STRICT_API_FETCH) {
      throw error
    }

    console.warn(`⚠️  Restaurant API unavailable; generating static-only sitemap: ${error?.message ?? String(error)}`)
  }

  const withOwnKbju = restaurants.filter((r) => !isPlainOnly(r)).length
  console.log(`   Found ${restaurants.length} restaurants (${restaurants.length - withOwnKbju} with a plain menu only)`)
  if (withOwnKbju < MIN_RESTAURANTS) {
    throw new Error(`Restaurant count ${withOwnKbju} is below required minimum ${MIN_RESTAURANTS}`)
  }

  const { resolved: sitemapRestaurants, droppedSlugs } = resolveSlugCollisions(restaurants)
  if (droppedSlugs.length) {
    console.warn(
      `⚠️  Dropping ${droppedSlugs.length} slug(s) shared by multiple restaurant rows with no single ${DEFAULT_CITY} ` +
        `match to fall back to (needs per-branch/city slugs before they can get their own canonical page): ` +
        `${droppedSlugs.slice(0, 10).join(', ')}${droppedSlugs.length > 10 ? '…' : ''}`,
    )
  }

  console.log('🔍 Fetching restaurant menus for prerender...')
  const menuSample = pickMenuTargets(sitemapRestaurants, { preview: isPreviewDeploy })
  const cacheEntries = MENU_CACHE_FILE ? loadMenuCache(MENU_CACHE_FILE) : new Map()
  const menuBySlug = await fetchRestaurantMenus(menuSample, { cacheEntries })
  const menuSlugs = menuSample.filter((r) => r.slug).map((r) => r.slug)
  // # Saved before the ratio check: a failed build's next run then has less to download.
  if (MENU_CACHE_FILE) saveMenuCache(MENU_CACHE_FILE, cacheEntries, menuSlugs)
  const menuTargets = menuSlugs.length
  if (menuTargets && menuBySlug.size / menuTargets < MIN_MENU_RATIO) {
    throw new Error(
      `Only ${menuBySlug.size}/${menuTargets} menus loaded, below required ratio ${MIN_MENU_RATIO} (SITEMAP_MIN_MENU_RATIO)`,
    )
  }

  const today = new Date().toISOString().split('T')[0]

  // # What the previous deploy published, so <lastmod> and IndexNow follow real changes.
  // # Production (strict) refuses to guess when the state is unreadable: the nightly
  // # build just retries, instead of publishing wrong dates or re-pinging every URL.
  let previousEntries = null
  try {
    const previous = await loadPreviousState((process.env.SITEMAP_PREVIOUS_URL || BASE_URL).replace(/\/+$/, ''))
    previousEntries = previous.entries
    console.log(`ℹ️  Previous sitemap state: ${previous.entries.size} URLs (from ${previous.source})`)
  } catch (error) {
    if (REQUIRE_PREVIOUS_STATE) {
      throw new Error(`Cannot read the previous sitemap state: ${error?.message ?? String(error)}`)
    }
    console.warn(`⚠️  Previous sitemap state unavailable, lastmod falls back to API dates and IndexNow is skipped: ${error?.message ?? String(error)}`)
  }

  // # A chain's hub page (all its branches, one canonical URL) is a stronger
  // # SEO target than any single branch — give it a higher priority.
  const sitemapChains = groupChains(sitemapRestaurants)
  const resolvableChainSlugs = getResolvableChainSlugs(sitemapChains, sitemapRestaurants)
  console.log('🔍 Fetching chain hub SEO for prerender...')
  const hubBySlug = await fetchChainHubs([...resolvableChainSlugs])

  const plan = planSitemap({
    restaurants: sitemapRestaurants,
    menuBySlug,
    chains: sitemapChains,
    resolvableChainSlugs,
    previousEntries,
    today,
  })
  console.log(`ℹ️  Sitemap: skipped ${plan.skippedChainBranchCount} chain branches canonicalized to their hub`)

  const mainXml = renderUrlset(plan.mainUrls, escapeXml)
  const plainXml = renderUrlset(plan.plainUrls, escapeXml)
  const indexXml = renderSitemapIndex(
    [
      { loc: `${BASE_URL}/sitemap-main.xml`, lastmod: latestDate(plan.mainUrls.map((u) => u.lastmod)) },
      { loc: `${BASE_URL}/sitemap-menu-plain.xml`, lastmod: latestDate(plan.plainUrls.map((u) => u.lastmod)) },
    ],
    escapeXml,
  )
  writeFileSync('dist/sitemap-main.xml', mainXml, 'utf-8')
  writeFileSync('dist/sitemap-menu-plain.xml', plainXml, 'utf-8')
  writeFileSync('dist/sitemap.xml', indexXml, 'utf-8')
  writeFileSync(`dist/${STATE_FILE}`, serializeState(plan.state), 'utf-8')
  console.log(
    `✅ Sitemap generated: ${plan.mainUrls.length} URLs → dist/sitemap-main.xml, ` +
      `${plan.plainUrls.length} plain-menu URLs → dist/sitemap-menu-plain.xml (index: dist/sitemap.xml)`,
  )

  writeFileSync('dist/llms.txt', buildLlmsTxt(sitemapRestaurants, menuBySlug), 'utf-8')
  console.log('✅ llms.txt generated → dist/llms.txt')

  // # IndexNow gets only new/changed URLs. Plain-menu pages are left to the sitemap by
  // # default (SEO plan П9: don't push low-value pages by hand); SITEMAP_INDEXNOW_PLAIN=true adds them.
  const indexNowUrls = [
    ...plan.changedMainUrls,
    ...(process.env.SITEMAP_INDEXNOW_PLAIN === 'true' ? plan.changedPlainUrls : []),
  ]
  if (!(INDEXNOW_DEFER || INDEXNOW_NOW) || isCloudflarePagesPreview || !previousEntries) {
    console.log('ℹ️  IndexNow skipped (not enabled for this build, or no previous state)')
  } else if (INDEXNOW_DEFER) {
    writeFileSync('indexnow-urls.json', JSON.stringify({ baseUrl: BASE_URL, urls: indexNowUrls }), 'utf-8')
    console.log(`ℹ️  IndexNow: ${indexNowUrls.length} new/changed URLs saved to indexnow-urls.json for the post-deploy ping`)
  } else {
    await pingIndexNow(indexNowUrls, { baseUrl: BASE_URL, timeoutMs: FETCH_TIMEOUT_MS })
  }

  generateStaticRoutes(sitemapRestaurants, menuBySlug, hubBySlug)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('❌ Failed to generate sitemap:', error)
    process.exit(1)
  })
}

export { planSitemap, digestMenu, dishNamesByCategory, applySeoTags, fetchAllRestaurants, fetchRestaurantMenus, pickMenuTargets, restaurantLastmod, latestLastmod, chainHubDescription, chainHubFallback, chainHubSchema, chainHubTitle, generateStaticRoutes }
