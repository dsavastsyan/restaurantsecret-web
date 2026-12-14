import assert from 'node:assert/strict'
import test from 'node:test'

import {
  STATE_FILE, contentHash, loadPreviousState, parseSitemapIndex, parseUrlset, renderSitemapIndex, renderUrlset,
  resolveEntry, serializeState,
} from '../scripts/sitemap-state.js'
import { pingIndexNow } from '../scripts/indexnow-ping.mjs'
import { planSitemap } from '../scripts/generate-sitemap.js'

const TODAY = '2026-12-14'
const BASE = 'https://restaurantsecret.ru'

test('contentHash ignores snapshot timestamps and ids, reacts to real menu changes', () => {
  const r = { slug: 'a', name: 'A', city: 'Москва', dishesCount: 2 }
  const menu = (kcal, captured) => ({ capturedAt: captured, snapshot: { id: captured }, sections: [{ name: 'x', dishes: [{ name: 'Суп', kcal }] }] })
  assert.equal(contentHash(r, menu(100, '2026-12-01')), contentHash(r, menu(100, '2026-12-11')))
  assert.notEqual(contentHash(r, menu(100, '2026-12-01')), contentHash(r, menu(120, '2026-12-01')))
})

test('resolveEntry: unchanged hash keeps the old date even if the API date is newer', () => {
  const e = resolveEntry({ previous: { hash: 'h', lastmod: '2026-10-20' }, hash: 'h', apiDate: '2026-12-11', today: TODAY })
  assert.deepEqual(e, { lastmod: '2026-10-20', changed: false, hash: 'h' })
})

test('resolveEntry: changed hash takes the API date, never a future date', () => {
  assert.equal(resolveEntry({ previous: { hash: 'a', lastmod: '2026-10-20' }, hash: 'b', apiDate: '2026-12-11', today: TODAY }).lastmod, '2026-12-11')
  assert.equal(resolveEntry({ previous: { hash: 'a', lastmod: '2026-10-20' }, hash: 'b', apiDate: undefined, today: TODAY }).lastmod, TODAY)
  assert.equal(resolveEntry({ previous: { hash: 'a', lastmod: '2026-10-20' }, hash: 'b', apiDate: '2027-01-01', today: TODAY }).lastmod, TODAY)
  // API date older than what we already published cannot move lastmod backwards
  assert.equal(resolveEntry({ previous: { hash: 'a', lastmod: '2026-12-12' }, hash: 'b', apiDate: '2026-12-01', today: TODAY }).lastmod, TODAY)
})

test('resolveEntry: new URL is changed; seeded URL (no hash yet) keeps its date and is not changed', () => {
  assert.deepEqual(resolveEntry({ previous: undefined, hash: 'h', apiDate: '2026-12-10', today: TODAY }), { lastmod: '2026-12-10', changed: true, hash: 'h' })
  assert.deepEqual(resolveEntry({ previous: { lastmod: '2026-11-26' }, hash: 'h', apiDate: '2026-12-11', today: TODAY }), { lastmod: '2026-11-26', changed: false, hash: 'h' })
  assert.deepEqual(resolveEntry({ previous: { lastmod: undefined }, hash: 'h', apiDate: '2026-12-11', today: TODAY }), { lastmod: undefined, changed: false, hash: 'h' })
})

test('sitemap xml round trip: urlset, index, state', () => {
  const esc = (v) => String(v)
  const urlset = renderUrlset([
    { loc: `${BASE}/a/`, priority: '0.8', changefreq: 'weekly', lastmod: '2026-12-01' },
    { loc: `${BASE}/b/`, priority: '0.8', changefreq: 'weekly' },
  ], esc)
  const parsed = parseUrlset(urlset)
  assert.equal(parsed.get(`${BASE}/a/`).lastmod, '2026-12-01')
  assert.equal(parsed.get(`${BASE}/b/`).lastmod, undefined)
  const index = renderSitemapIndex([{ loc: `${BASE}/sitemap-main.xml`, lastmod: '2026-12-01' }, { loc: `${BASE}/sitemap-menu-plain.xml` }], esc)
  assert.deepEqual(parseSitemapIndex(index), [`${BASE}/sitemap-main.xml`, `${BASE}/sitemap-menu-plain.xml`])
  const state = JSON.parse(serializeState(new Map([[`${BASE}/a/`, { hash: 'h', lastmod: '2026-12-01' }]])))
  assert.deepEqual(state.urls[`${BASE}/a/`], { h: 'h', d: '2026-12-01' })
})

const reply = (status, body = '') => ({ status, ok: status >= 200 && status < 300, statusText: String(status), text: async () => body })

test('loadPreviousState: prefers the state file', async () => {
  const fetchImpl = async (url) => url.endsWith(STATE_FILE)
    ? reply(200, JSON.stringify({ version: 1, urls: { [`${BASE}/a/`]: { h: 'h', d: '2026-12-01' } } }))
    : reply(500)
  const { entries, source } = await loadPreviousState(BASE, { fetchImpl })
  assert.equal(source, STATE_FILE)
  assert.deepEqual(entries.get(`${BASE}/a/`), { hash: 'h', lastmod: '2026-12-01' })
})

test('loadPreviousState: seeds dates from the live sitemap (urlset, then index) when there is no state file', async () => {
  const urlset = renderUrlset([{ loc: `${BASE}/a/`, priority: '0.8', changefreq: 'weekly', lastmod: '2026-10-20' }], String)
  const flat = await loadPreviousState(BASE, { fetchImpl: async (url) => (url.endsWith(STATE_FILE) ? reply(404) : reply(200, urlset)) })
  assert.equal(flat.source, 'sitemap.xml')
  assert.deepEqual(flat.entries.get(`${BASE}/a/`), { lastmod: '2026-10-20' })

  const index = renderSitemapIndex([{ loc: `${BASE}/sitemap-main.xml` }], String)
  const nested = await loadPreviousState(BASE, {
    fetchImpl: async (url) => (url.endsWith(STATE_FILE) ? reply(404) : url.endsWith('/sitemap.xml') ? reply(200, index) : reply(200, urlset)),
  })
  assert.equal(nested.entries.size, 1)
})

test('loadPreviousState: 404 everywhere is a first deploy; a server error throws instead of guessing', async () => {
  assert.equal((await loadPreviousState(BASE, { fetchImpl: async () => reply(404) })).entries.size, 0)
  await assert.rejects(loadPreviousState(BASE, { fetchImpl: async () => reply(503), retries: 0 }))
})

test('loadPreviousState: SPA HTML instead of the state file is "no state yet"; HTML instead of a sitemap is an error', async () => {
  const html = '<!doctype html><html></html>'
  const urlset = renderUrlset([{ loc: `${BASE}/a/`, priority: '0.8', changefreq: 'weekly', lastmod: '2026-10-20' }], String)
  const ok = await loadPreviousState(BASE, { fetchImpl: async (url) => (url.endsWith(STATE_FILE) ? reply(200, html) : reply(200, urlset)) })
  assert.equal(ok.source, 'sitemap.xml')
  await assert.rejects(loadPreviousState(BASE, { fetchImpl: async () => reply(200, html), retries: 0 }), /not a sitemap/)
})

test('pingIndexNow sends only what it is given, in batches, and reports HTTP failures', async () => {
  const calls = []
  const fetchImpl = async (url, init) => { calls.push(JSON.parse(init.body)); return { status: 200 } }
  const quiet = { log() {}, warn() {} }
  assert.deepEqual(await pingIndexNow([], { baseUrl: BASE, fetchImpl, log: quiet }), { sent: 0, ok: true })
  assert.equal(calls.length, 0)
  const urls = Array.from({ length: 10001 }, (_, i) => `${BASE}/r/${i}/`)
  const res = await pingIndexNow(urls, { baseUrl: BASE, fetchImpl, log: quiet })
  assert.equal(res.sent, 10001)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].host, 'restaurantsecret.ru')
  const bad = await pingIndexNow([`${BASE}/x/`], { baseUrl: BASE, fetchImpl: async () => ({ status: 403 }), log: quiet })
  assert.equal(bad.ok, false)
})

// --- planSitemap -----------------------------------------------------------------

const rest = (slug, extra = {}) => ({ slug, name: slug, city: 'Москва', updatedAt: '2026-12-11T05:00:00Z', dishesCount: 3, ...extra })
const menuOf = (kcal) => ({ capturedAt: 'x', sections: [{ dishes: [{ name: 'd', kcal }] }] })

function plan(restaurants, menus, previousEntries) {
  const menuBySlug = new Map(Object.entries(menus))
  return planSitemap({
    restaurants, menuBySlug, chains: new Map(), resolvableChainSlugs: new Set(), previousEntries, today: TODAY,
  })
}

test('planSitemap splits plain menus into their own list and keeps them out of the main one', () => {
  const p = plan(
    [rest('own'), rest('plain', { kbjuKind: 'estimated' })],
    { own: menuOf(1), plain: menuOf(2) },
    new Map(),
  )
  assert.deepEqual(p.mainUrls.filter((u) => u.loc.includes('/menu/')).map((u) => u.loc), [`${BASE}/restaurants/own/menu/`])
  assert.deepEqual(p.plainUrls.map((u) => u.loc), [`${BASE}/restaurants/plain/menu/`])
})

test('planSitemap: unchanged menus keep their published lastmod and are not sent to IndexNow', () => {
  const restaurants = [rest('a'), rest('b')]
  const menus = { a: menuOf(1), b: menuOf(2) }
  const first = plan(restaurants, menus, new Map())
  assert.equal(first.changedMainUrls.length >= 2, true) // everything is new on the first run

  // Next build: API says "updated 2026-12-13" (new snapshot) but the menus are identical.
  const previous = new Map([...first.state].map(([loc, v]) => [loc, { ...v, lastmod: '2026-11-26' }]))
  const second = plan(restaurants.map((r) => ({ ...r, updatedAt: '2026-12-13T05:00:00Z' })), menus, previous)
  assert.deepEqual(second.changedMainUrls, [])
  assert.ok(second.mainUrls.filter((u) => u.loc.includes('/menu/')).every((u) => u.lastmod === '2026-11-26'))
  // static pages carry no invented lastmod
  assert.ok(second.mainUrls.slice(0, 6).every((u) => u.lastmod === undefined))
})

test('planSitemap: only the page whose menu changed gets a new lastmod and goes to IndexNow', () => {
  const restaurants = [rest('a'), rest('b')]
  const first = plan(restaurants, { a: menuOf(1), b: menuOf(2) }, new Map())
  const previous = new Map([...first.state].map(([loc, v]) => [loc, { ...v, lastmod: '2026-11-26' }]))
  const second = plan(
    restaurants.map((r) => ({ ...r, updatedAt: '2026-12-13T05:00:00Z' })),
    { a: menuOf(1), b: menuOf(999) },
    previous,
  )
  assert.deepEqual(second.changedMainUrls, [`${BASE}/restaurants/b/menu/`])
  const byLoc = Object.fromEntries(second.mainUrls.map((u) => [u.loc, u.lastmod]))
  assert.equal(byLoc[`${BASE}/restaurants/a/menu/`], '2026-11-26')
  assert.equal(byLoc[`${BASE}/restaurants/b/menu/`], '2026-12-13')
})

test('planSitemap: seeded dates (previous sitemap only) are kept and nothing is pinged', () => {
  const previous = new Map([
    [`${BASE}/restaurants/a/menu/`, { lastmod: '2026-10-20' }],
    [`${BASE}/catalog/moskva/`, { lastmod: '2026-12-11' }],
  ])
  const p = plan([rest('a')], { a: menuOf(1) }, previous)
  assert.equal(p.mainUrls.find((u) => u.loc.endsWith('/a/menu/')).lastmod, '2026-10-20')
  assert.equal(p.changedMainUrls.includes(`${BASE}/restaurants/a/menu/`), false)
})

test('planSitemap: a new restaurant in a city bumps that city page and pings it', () => {
  const a = plan([rest('a')], { a: menuOf(1) }, new Map())
  const previous = new Map([...a.state].map(([loc, v]) => [loc, { ...v, lastmod: '2026-11-26' }]))
  const b = plan([rest('a'), rest('b')], { a: menuOf(1), b: menuOf(2) }, previous)
  const city = b.mainUrls.find((u) => u.loc === `${BASE}/catalog/moskva/`)
  assert.equal(city.lastmod, TODAY)
  assert.ok(b.changedMainUrls.includes(`${BASE}/catalog/moskva/`))
  assert.ok(b.changedMainUrls.includes(`${BASE}/restaurants/b/menu/`))
  assert.equal(b.changedMainUrls.includes(`${BASE}/restaurants/a/menu/`), false)
})
