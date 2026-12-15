// scripts/indexnow-ping.mjs
// Sends URLs to Yandex/Bing via IndexNow (https://yandex.ru/support/webmaster/ru/indexing-options/index-now).
// Used two ways:
//   - imported by generate-sitemap.js (local/staging runs, immediate ping);
//   - CLI after the production deploy: node scripts/indexnow-ping.mjs indexnow-urls.json
//     (the build only writes the list, so engines never fetch pages that are not live yet).
// Best-effort: a failure never fails the build or the deploy.

import { readFileSync } from 'fs'
import { pathToFileURL } from 'url'

// Not a secret — IndexNow keys are published at <site>/<key>.txt on purpose,
// so engines can verify site ownership. The matching file lives at
// public/8d5bab7bc21a1fbe825eed5f83c91fa8.txt.
export const INDEXNOW_KEY = '8d5bab7bc21a1fbe825eed5f83c91fa8'
export const INDEXNOW_BATCH = 10000 // protocol limit per request

export async function pingIndexNow(urls, { baseUrl, fetchImpl = fetch, timeoutMs = 10000, log = console } = {}) {
  if (!urls.length) {
    log.log('ℹ️  IndexNow: nothing new or changed, no ping')
    return { sent: 0, ok: true }
  }
  const base = baseUrl.replace(/\/+$/, '')
  let sent = 0
  let ok = true
  for (let i = 0; i < urls.length; i += INDEXNOW_BATCH) {
    const batch = urls.slice(i, i + INDEXNOW_BATCH)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl('https://yandex.com/indexnow', {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          host: new URL(base).host,
          key: INDEXNOW_KEY,
          keyLocation: `${base}/${INDEXNOW_KEY}.txt`,
          urlList: batch,
        }),
        signal: controller.signal,
      })
      if (res.status >= 200 && res.status < 300) {
        sent += batch.length
        log.log(`✅ IndexNow: pinged ${batch.length} URLs (HTTP ${res.status})`)
      } else {
        ok = false
        log.warn(`⚠️  IndexNow rejected ${batch.length} URLs (HTTP ${res.status}), non-fatal`)
      }
    } catch (error) {
      ok = false
      log.warn(`⚠️  IndexNow ping failed (non-fatal): ${error?.message ?? String(error)}`)
    } finally {
      clearTimeout(timer)
    }
  }
  return { sent, ok }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2]
  if (!file) {
    console.error('usage: node scripts/indexnow-ping.mjs <indexnow-urls.json>')
    process.exit(2)
  }
  const { baseUrl, urls } = JSON.parse(readFileSync(file, 'utf-8'))
  await pingIndexNow(urls, { baseUrl })
}
