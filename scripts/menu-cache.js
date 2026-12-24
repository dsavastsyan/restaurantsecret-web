// scripts/menu-cache.js
// Menus kept between production builds, so a build only downloads the ones that changed.
//
// An entry is reused while the restaurant's row in the list stays the same, and is read
// again every MENU_CACHE_REFRESH_DAYS anyway: an in-place edit (a renamed dish, corrected
// numbers) changes neither the menu date nor the counts.
//
// The repository is public, so the cache must hold only what the pages already show (see
// digestMenu in generate-sitemap.js): no KBJU numbers, prices or compositions.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import { gunzipSync, gzipSync } from 'zlib'
import { sha1 } from './sitemap-state.js'

export const MENU_CACHE_REFRESH_DAYS = 14
const MENU_CACHE_FORMAT = 1

// Everything in the list row that the menu page or its <lastmod> hash depends on. Ratings,
// price ranges and distances are left out: they change on their own and are not used.
const KEY_FIELDS = [
  'id', 'slug', 'name', 'city', 'metro', 'cuisine', 'instagramUrl', 'chainSlug', 'chainName',
  'kbjuKind', 'kbjuPending', 'menuPositions', 'dishesCount', 'nutritionCounts', 'updatedAt',
]

export function menuCacheKey(restaurant) {
  return sha1(JSON.stringify(KEY_FIELDS.map((field) => restaurant?.[field] ?? null)))
}

export function dayNumber(timeMs) {
  return Math.floor(timeMs / 86_400_000)
}

// Each slug has its own day in the cycle, so the periodic reads are spread evenly (about
// 1/14 of the catalog a day) instead of all coming due at once after a full download.
export function nextRefreshDay(slug, fetchedDay) {
  const slot = parseInt(sha1(slug).slice(0, 8), 16) % MENU_CACHE_REFRESH_DAYS
  const wait = (((slot - fetchedDay) % MENU_CACHE_REFRESH_DAYS) + MENU_CACHE_REFRESH_DAYS) % MENU_CACHE_REFRESH_DAYS
  return fetchedDay + (wait || MENU_CACHE_REFRESH_DAYS)
}

export function isFreshEntry(entry, { slug, key, today }) {
  return Boolean(entry) && entry.key === key && today >= entry.day && today < nextRefreshDay(slug, entry.day)
}

// Map<slug, { key, day, menu }>. A missing or unreadable file only means a full download.
export function loadMenuCache(path) {
  try {
    const data = JSON.parse(gunzipSync(readFileSync(path)).toString('utf-8'))
    if (data?.format !== MENU_CACHE_FORMAT) return new Map()
    return new Map(Object.entries(data.entries))
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.warn(`⚠️  Menu cache is unreadable, downloading every menu: ${error?.message ?? String(error)}`)
    }
    return new Map()
  }
}

// Writes the entries of `slugs` only, so retired restaurants drop out. Never fails the build.
export function saveMenuCache(path, entries, slugs) {
  try {
    const kept = Object.fromEntries(slugs.filter((slug) => entries.has(slug)).map((slug) => [slug, entries.get(slug)]))
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(`${path}.tmp`, gzipSync(JSON.stringify({ format: MENU_CACHE_FORMAT, entries: kept })))
    renameSync(`${path}.tmp`, path)
  } catch (error) {
    console.warn(`⚠️  Menu cache not saved: ${error?.message ?? String(error)}`)
  }
}
