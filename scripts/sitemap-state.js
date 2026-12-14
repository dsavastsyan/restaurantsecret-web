// scripts/sitemap-state.js
// Honest <lastmod> and "only what changed" IndexNow, without a database.
//
// The API's updatedAt is the capture time of the current menu snapshot, and parsers
// create a new snapshot on every run even when the menu is identical — so using it
// as <lastmod> made hundreds of unchanged pages look freshly modified (SEO plan
// П3, statistika С4). Instead every build hashes each page's real content and
// compares it with the state the previous deploy published (sitemap-state.json on
// the live site). <lastmod> moves only when the hash moves, and only new or
// changed URLs go to IndexNow (П4).

import { createHash } from 'crypto'

export const STATE_FILE = 'sitemap-state.json'
export const STATE_VERSION = 1

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// Keys that change on every snapshot without the menu itself changing.
const VOLATILE_KEY_RE = /(captured|updated|generated|created|fetched|snapshot|timestamp|checked|synced)/i

function stripVolatile(value) {
  if (Array.isArray(value)) return value.map(stripVolatile)
  if (value && typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value).sort()) {
      if (VOLATILE_KEY_RE.test(key)) continue
      out[key] = stripVolatile(value[key])
    }
    return out
  }
  return value
}

export function sha1(text) {
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
}

// Hash of what a restaurant page actually shows: its list-row facts plus the menu,
// minus timestamps and snapshot ids.
export function contentHash(restaurant, menu) {
  const facts = {
    slug: restaurant?.slug ?? null,
    name: restaurant?.name ?? null,
    city: restaurant?.city ?? null,
    metro: restaurant?.metro ?? null,
    cuisine: restaurant?.cuisine ?? null,
    kbjuKind: restaurant?.kbjuKind ?? null,
    dishesCount: restaurant?.dishesCount ?? null,
  }
  return sha1(JSON.stringify([stripVolatile(facts), stripVolatile(menu ?? null)]))
}

export function dateOnly(value) {
  const date = typeof value === 'string' ? value.split('T')[0] : ''
  return DATE_RE.test(date) ? date : undefined
}

// previous: { hash?, lastmod? } for this URL, or undefined when the URL was not in
// the previous sitemap. Returns the new lastmod, whether the page counts as
// changed (for IndexNow) and the hash to store.
export function resolveEntry({ previous, hash, apiDate, today }) {
  if (!previous) {
    // First time we see this URL: it appeared today, the API date says when its menu was captured.
    return { lastmod: apiDate && apiDate <= today ? apiDate : today, changed: true, hash }
  }
  if (!previous.hash) {
    // Known URL, state is only a seeded date (first run of this mechanism, or the
    // URL had no date): record the hash, keep the date, do not claim a change.
    return { lastmod: previous.lastmod, changed: false, hash }
  }
  if (previous.hash === hash) {
    return { lastmod: previous.lastmod, changed: false, hash }
  }
  const candidate = apiDate && apiDate <= today ? apiDate : today
  const lastmod = previous.lastmod && candidate < previous.lastmod ? today : candidate
  return { lastmod, changed: true, hash }
}

export function latestDate(dates) {
  return dates.filter(Boolean).sort().at(-1)
}

// <loc> -> { lastmod? } from a <urlset> document.
export function parseUrlset(xml) {
  const entries = new Map()
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(match[1])?.[1]?.trim()
    if (!loc) continue
    const lastmod = dateOnly(/<lastmod>([^<]+)<\/lastmod>/.exec(match[1])?.[1]?.trim())
    entries.set(loc, { lastmod })
  }
  return entries
}

export function parseSitemapIndex(xml) {
  return [...xml.matchAll(/<sitemap>[\s\S]*?<loc>([^<]+)<\/loc>[\s\S]*?<\/sitemap>/g)].map((m) => m[1].trim())
}

class MissingError extends Error {}

async function getText(fetchImpl, url, { timeoutMs, retries }) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(url, { signal: controller.signal })
      if (res.status === 404) throw new MissingError(url)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return await res.text()
    } catch (error) {
      if (error instanceof MissingError) throw error
      lastError = error
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(`${url}: ${lastError?.message ?? String(lastError)}`)
}

// Loads what the previous deploy published. Returns { entries: Map<loc, {hash?, lastmod?}>, source }.
// A real 404 on both files means "first ever deploy" (empty state); any other
// failure throws, so the caller can refuse to guess.
export async function loadPreviousState(baseUrl, { fetchImpl = fetch, timeoutMs = 15000, retries = 2 } = {}) {
  const opts = { timeoutMs, retries }
  try {
    // # A missing file is not always a 404: the host answers unknown paths with the SPA's
    // # HTML page (HTTP 200 after a redirect). Anything that is not our JSON counts as "no state yet".
    const state = JSON.parse(await getText(fetchImpl, `${baseUrl}/${STATE_FILE}`, opts))
    if (state?.version === STATE_VERSION && state.urls && typeof state.urls === 'object') {
      const entries = new Map(Object.entries(state.urls).map(([loc, v]) => [loc, { hash: v.h, lastmod: dateOnly(v.d) }]))
      return { entries, source: STATE_FILE }
    }
  } catch (error) {
    if (!(error instanceof MissingError) && !(error instanceof SyntaxError)) throw error
  }

  let indexXml
  try {
    indexXml = await getText(fetchImpl, `${baseUrl}/sitemap.xml`, opts)
  } catch (error) {
    if (error instanceof MissingError) return { entries: new Map(), source: 'none' }
    throw error
  }
  if (!/<urlset[\s>]|<sitemapindex[\s>]/.test(indexXml)) {
    throw new Error(`${baseUrl}/sitemap.xml is not a sitemap document`)
  }
  const children = parseSitemapIndex(indexXml)
  const documents = children.length
    ? await Promise.all(children.map((child) => getText(fetchImpl, child, opts)))
    : [indexXml]
  const entries = new Map()
  for (const doc of documents) {
    for (const [loc, value] of parseUrlset(doc)) entries.set(loc, { lastmod: value.lastmod })
  }
  return { entries, source: 'sitemap.xml' }
}

export function serializeState(entries) {
  const urls = {}
  for (const loc of [...entries.keys()].sort()) {
    const { hash, lastmod } = entries.get(loc)
    urls[loc] = { ...(hash ? { h: hash } : {}), ...(lastmod ? { d: lastmod } : {}) }
  }
  return JSON.stringify({ version: STATE_VERSION, urls })
}

export function renderUrlset(urls, escapeXml) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>
${u.lastmod ? `    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n` : ''}  </url>`,
  )
  .join('\n')}
</urlset>`
}

export function renderSitemapIndex(children, escapeXml) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${children
  .map(
    (c) => `  <sitemap>
    <loc>${escapeXml(c.loc)}</loc>
${c.lastmod ? `    <lastmod>${escapeXml(c.lastmod)}</lastmod>\n` : ''}  </sitemap>`,
  )
  .join('\n')}
</sitemapindex>`
}
