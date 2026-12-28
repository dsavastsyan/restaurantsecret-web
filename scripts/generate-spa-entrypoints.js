import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const distDir = resolve('dist')
const source = resolve(distDir, 'index.html')
const spaRoutes = [
  'auth/handoff',
  'subscription/checkout',
  'pay/done',
  'privacy',
  'privacy/versions/2025-11-25',
  'privacy/versions/2026-09-03',
  'privacy/versions/2026-09-16',
  'privacy/versions/2026-10-24',
  'privacy/versions/2026-11-14',
  'privacy/versions/2026-11-16',
  'privacy/versions/2026-11-19',
  'privacy/versions/2026-11-29',
  'privacy/versions/2026-12-25',
  'privacy/versions/2026-12-28',
  'legal',
  'legal/versions/2025-11-20',
  'legal/versions/2026-11-19',
  'legal/versions/2026-12-25',
  'legal/app-analytics-consent',
  'legal/ios/privacy',
  'partners',
  'partners/login',
  'partners/dashboard',
  'partners/upload',
  'partners/photos',
  'admin',
  'admin/login',
  'admin/restaurants/collection',
  'admin/restaurants/quality/not-loaded',
  'admin/restaurants/freshness/manual',
  'admin/restaurants/freshness/auto',
  'admin/restaurants/quality/accuracy/kbju',
  'admin/restaurants/quality/accuracy/attributes',
  'admin/restaurants/quality/accuracy/google-places',
  'admin/restaurants/publication',
  'admin/products/freshness/duplicates',
  'admin/products/quality/accuracy/kbju',
  'admin/costs/google',
  'admin/menu-revisions',
  'admin/restaurant-reviews',
  'admin/google-place-reviews',
  'admin/google-costs',
  // City catalog pages (/catalog/:city) are NOT listed here — generate-sitemap.js
  // writes a fully prerendered entrypoint for each real city (title/H1/meta,
  // not just the bare SPA shell), and runs after this script in `npm run build`.
]

await Promise.all(
  spaRoutes.map(async (route) => {
    const routeDir = resolve(distDir, route)
    await mkdir(routeDir, { recursive: true })
    await copyFile(source, resolve(routeDir, 'index.html'))
  }),
)

console.log(`Generated ${spaRoutes.length} portal SPA entrypoints`)
