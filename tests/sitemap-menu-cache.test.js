import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

import { digestMenu, fetchRestaurantMenus, generateStaticRoutes, planSitemap } from '../scripts/generate-sitemap.js'
import {
  MENU_CACHE_REFRESH_DAYS, loadMenuCache, menuCacheKey, nextRefreshDay, saveMenuCache,
} from '../scripts/menu-cache.js'

const noSleep = async () => {}
const DAY = 21_000

function quiet(fn) {
  const { log, warn } = console
  console.log = () => {}
  console.warn = () => {}
  return Promise.resolve(fn()).finally(() => {
    console.log = log
    console.warn = warn
  })
}

const restaurants = [
  { id: 1, slug: 'own', name: 'Своё меню', city: 'Москва', dishesCount: 2, updatedAt: '2026-12-01T10:00:00Z', chainSlug: null },
  { id: 2, slug: 'set-arbat', name: 'Сеть, Арбат', city: 'Москва', dishesCount: 1, updatedAt: '2026-12-02T10:00:00Z', chainSlug: 'set', chainName: 'Сеть' },
  { id: 3, slug: 'set-mira', name: 'Сеть, Мира', city: 'Москва', dishesCount: 1, updatedAt: '2026-12-03T10:00:00Z', chainSlug: 'set', chainName: 'Сеть' },
  { id: 4, slug: 'plain', name: 'По составу', city: 'Москва', kbjuKind: 'estimated', kbjuPending: true, menuPositions: 2, dishesCount: 1, updatedAt: '2026-12-04T10:00:00Z' },
]

const dish = (name) => ({ name, kcal: 431.7, proteins_g: 12.34, fats_g: 5.6, carbs_g: 7.8, price_rub: 990, composition_text: 'секретный состав' })

const fullMenus = {
  own: {
    kbjuKind: 'restaurant',
    seo: { title: 'Свой заголовок', description: 'Своё описание', introText: 'Вступление', generated_at: '2026-12-01' },
    categories: [{ name: 'Супы', dishes: [dish('Борщ'), dish('Уха')] }],
  },
  'set-arbat': { categories: [{ name: 'Супы', dishes: [dish('Щи')] }] },
  'set-mira': { items: [{ ...dish('Окрошка'), category: 'Холодное' }] },
  plain: {
    kbjuKind: 'estimated',
    plainMenu: {
      sections: [{ title: 'Горячее', items: [dish('Плов')] }],
      no_data: [{ name: 'Лимонад', section: 'Напитки', price_rub: 990, kbju: { reason: 'not_estimated' } }],
      counts: { total: 2, estimated: 1, no_data: 1 },
    },
  },
}

// Fetches the menus once and counts which ones the build had to download.
async function build(list, cacheEntries, { today = DAY, menus = fullMenus, fail = {} } = {}) {
  const downloaded = []
  const menuBySlug = await fetchRestaurantMenus(list, {
    cacheEntries,
    today,
    sleep: noSleep,
    retries: 0,
    fetchMenu: async (slug) => {
      downloaded.push(slug)
      if (fail[slug]) throw fail[slug]
      return structuredClone(menus[slug])
    },
  })
  return { menuBySlug, downloaded: downloaded.sort() }
}

function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), 'rs-menu-cache-'))
  try {
    return run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function renderSite(menuBySlug) {
  return withTempDir((dir) => {
    const previous = process.cwd()
    try {
      process.chdir(dir)
      mkdirSync('dist')
      writeFileSync('dist/index.html', '<html><head><title>x</title></head><body><div id="root"></div></body></html>')
      generateStaticRoutes(restaurants, menuBySlug)
      return Object.fromEntries(
        readdirSync('dist', { recursive: true })
          .filter((file) => file.endsWith('.html'))
          .sort()
          .map((file) => [file, readFileSync(join('dist', file), 'utf-8')]),
      )
    } finally {
      process.chdir(previous)
    }
  })
}

const plan = (menuBySlug, previousEntries = null) =>
  planSitemap({
    restaurants,
    menuBySlug,
    chains: new Map([['set', { chainName: 'Сеть', branches: restaurants.slice(1, 3) }]]),
    resolvableChainSlugs: new Set(['set']),
    previousEntries,
    today: '2026-12-24',
  })

test('pages, sitemap and lastmod hashes from the cache equal those from full menus', () =>
  quiet(async () => {
    const full = new Map(Object.entries(fullMenus))
    const cacheEntries = new Map()
    await build(restaurants, cacheEntries)
    const cached = (await build(restaurants, cacheEntries)).menuBySlug

    assert.deepEqual(renderSite(cached), renderSite(full))
    assert.deepEqual(plan(cached), plan(full))
    assert.match(renderSite(cached)['restaurants/own/menu/index.html'], /Свой заголовок[\s\S]*Борщ/)
  }))

test('a rebuild with an unchanged catalog downloads no menu, also from the saved file', () =>
  quiet(async () => {
    const cacheEntries = new Map()
    assert.equal((await build(restaurants, cacheEntries)).downloaded.length, 4)
    await withTempDir(async (dir) => {
      const file = join(dir, 'nested', 'menus.json.gz')
      saveMenuCache(file, cacheEntries, restaurants.map((r) => r.slug))
      const loaded = loadMenuCache(file)
      // # Ratings change on their own and are not on the page.
      const rated = restaurants.map((r) => ({ ...r, googleRating: 4.9, priceRange: { min: 1 } }))
      const again = await build(rated, loaded)
      assert.deepEqual(again.downloaded, [])
      assert.equal(again.menuBySlug.size, 4)
    })
  }))

test('only new and changed restaurants are downloaded', () =>
  quiet(async () => {
    const cacheEntries = new Map()
    await build(restaurants.slice(0, 3), cacheEntries)
    const changed = restaurants.map((r) => (r.slug === 'own' ? { ...r, updatedAt: '2026-12-24T01:00:00Z' } : r))
    assert.deepEqual((await build(changed, cacheEntries)).downloaded, ['own', 'plain'])
    const fewerDishes = changed.map((r) => (r.slug === 'set-mira' ? { ...r, dishesCount: 2 } : r))
    assert.deepEqual((await build(fewerDishes, cacheEntries)).downloaded, ['set-mira'])
  }))

test('every menu is read again within the refresh period, spread over its days', () =>
  quiet(async () => {
    const list = Array.from({ length: 700 }, (_, i) => ({ slug: `r${i}`, dishesCount: 0 }))
    const menus = Object.fromEntries(list.map((r) => [r.slug, {}]))
    const cacheEntries = new Map()
    await build(list, cacheEntries, { menus })

    const times = new Map()
    const perDay = []
    for (let day = DAY + 1; day <= DAY + MENU_CACHE_REFRESH_DAYS; day += 1) {
      const { downloaded } = await build(list, cacheEntries, { menus, today: day })
      perDay.push(downloaded.length)
      for (const slug of downloaded) times.set(slug, (times.get(slug) ?? 0) + 1)
      // # A second build the same day has nothing left to do.
      assert.deepEqual((await build(list, cacheEntries, { menus, today: day })).downloaded, [])
    }
    assert.equal(times.size, 700)
    assert.ok([...times.values()].every((n) => n === 1))
    assert.ok(Math.max(...perDay) < (700 / MENU_CACHE_REFRESH_DAYS) * 2, perDay.join(','))
    for (const slug of ['a', 'b', 'c']) {
      const wait = nextRefreshDay(slug, DAY) - DAY
      assert.ok(wait >= 1 && wait <= MENU_CACHE_REFRESH_DAYS)
    }
  }))

test('an overloaded API keeps the previous menu on the page, a 404 does not', () =>
  quiet(async () => {
    const cacheEntries = new Map()
    await build(restaurants, cacheEntries)
    const changed = restaurants.map((r) => ({ ...r, updatedAt: '2026-12-24T01:00:00Z' }))
    const fail = {
      own: Object.assign(new Error('500'), { retryable: true }),
      plain: Object.assign(new Error('404'), { retryable: false }),
    }
    const { menuBySlug } = await build(changed, cacheEntries, { fail })
    assert.deepEqual(menuBySlug.get('own'), digestMenu(restaurants[0], fullMenus.own))
    assert.equal(menuBySlug.has('plain'), false)
    // # The old copy is not marked as read: the next build asks again.
    assert.deepEqual((await build(changed, cacheEntries)).downloaded, ['own', 'plain'])
  }))

test('a menu without dishes while the list counts some is not kept', () =>
  quiet(async () => {
    const cacheEntries = new Map()
    const menus = { ...fullMenus, own: { categories: [] } }
    await build(restaurants, cacheEntries, { menus })
    assert.equal(cacheEntries.has('own'), false)
    assert.deepEqual((await build(restaurants, cacheEntries, { menus })).downloaded, ['own'])
  }))

test('the saved file holds no KBJU, prices or compositions', () =>
  quiet(async () => {
    const cacheEntries = new Map()
    await build(restaurants, cacheEntries)
    withTempDir((dir) => {
      const file = join(dir, 'menus.json.gz')
      saveMenuCache(file, cacheEntries, restaurants.map((r) => r.slug))
      const text = gunzipSync(readFileSync(file)).toString('utf-8')
      assert.match(text, /Борщ/)
      assert.doesNotMatch(text, /kcal|proteins|fats|carbs|431\.7|12\.34|price|990|composition|секретный/)
    })
  }))

test('a missing or broken cache file means a full download, not a failed build', () =>
  quiet(() => {
    withTempDir((dir) => {
      assert.equal(loadMenuCache(join(dir, 'absent.gz')).size, 0)
      writeFileSync(join(dir, 'broken.gz'), 'not gzip')
      assert.equal(loadMenuCache(join(dir, 'broken.gz')).size, 0)
      saveMenuCache(join(dir, 'broken.gz', 'no-such-dir'), new Map(), [])
    })
    assert.notEqual(menuCacheKey(restaurants[0]), menuCacheKey(restaurants[1]))
  }))
