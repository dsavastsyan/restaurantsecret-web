#!/usr/bin/env node
// Часть Г: боевые серверы без браузера - отвечают ли, как быстро, не истекают ли сертификаты.
// Только чтение (GET/HEAD). Проверку «не бот» не обходим: для закрытых страниц ждём именно её.
//   node tests/health/server-check.mjs [--json out.json] [--previous prev.json]
import { readFileSync, writeFileSync } from 'node:fs'
import tls from 'node:tls'

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
const results = []
const add = (group, name, ok, detail, ms) => results.push({ group, name, ok, detail, ms })

async function get(url, { redirect = 'manual', timeout = 20_000 } = {}) {
  const started = performance.now()
  const res = await fetch(url, { redirect, signal: AbortSignal.timeout(timeout) })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, ms: Math.round(performance.now() - started) }
}

async function check(group, name, url, { status = 200, maxMs = 3000, body, opts } = {}) {
  try {
    const r = await get(url, opts)
    const wanted = [status].flat()
    const bodyProblem = body && wanted.includes(r.status) ? body(r) : null
    const problems = []
    if (!wanted.includes(r.status)) problems.push(`код ${r.status}, ждали ${wanted.join('/')}`)
    if (bodyProblem) problems.push(bodyProblem)
    if (r.ms > maxMs) problems.push(`медленно: ${r.ms} мс при норме ${maxMs}`)
    add(group, name, problems.length === 0, problems.join('; ') || `${r.status}`, r.ms)
    return r
  } catch (e) {
    add(group, name, false, `не ответил: ${e.cause?.code || e.name}`)
    return null
  }
}

const SITE = 'https://restaurantsecret.ru'
const PD = 'https://pd.restaurantsecret.ru'
const json = (test) => (r) => { try { return test(JSON.parse(r.text)) } catch { return 'ответ не JSON' } }

// ── Открытые страницы и файлы сайта ──
await check('Сайт', 'соглашение открывается без проверки «не бот»', `${SITE}/legal/`, { body: (r) => (r.text.includes('<h1') ? null : 'нет заголовка') })
await check('Сайт', 'политика открывается', `${SITE}/privacy/`)
for (const file of ['favicon.svg', 'favicon.ico', 'manifest.webmanifest', 'preview.png', 'llms.txt']) {
  await check('Сайт', `файл ${file}`, `${SITE}/${file}`, { status: file === 'manifest.webmanifest' ? [200, 404] : 200 })
}
await check('Сайт', 'режим обслуживания выключен', `${SITE}/maintenance.json`, { body: json((j) => (j.enabled ? 'ВКЛЮЧЁН режим обслуживания' : null)) })
await check('Сайт', 'robots.txt с картой сайта', `${SITE}/robots.txt`, { body: (r) => (r.text.includes('Sitemap:') && !/Disallow: \/\s*$/m.test(r.text) ? null : 'нет Sitemap или закрыт весь сайт') })
await check('Сайт', 'http переводит на https', 'http://restaurantsecret.ru/', { status: [301, 308] })
await check('Сайт', 'www переводит на основной адрес', 'https://www.restaurantsecret.ru/', { status: [301, 308], body: (r) => (r.headers.get('location')?.startsWith(SITE) ? null : `ведёт на ${r.headers.get('location')}`) })
await check('Сайт', 'главная отвечает (проверка «не бот» жива)', `${SITE}/`, { status: [200, 307], maxMs: 2500 })
await check('Сайт', 'каталог отдаётся через проверку «не бот»', `${SITE}/catalog/`, { status: [200, 307] })
await check('Защита', 'каталог API закрыт от автоматических запросов', `${SITE}/api/catalog/restaurants?limit=1`, { status: [307, 401, 403] })
await check('Защита', 'служебный путь сборки без ключа не отвечает', `${SITE}/_build/catalog/restaurants`, { status: 404 })
await check('Защита', 'прямой доступ к каталогу мимо сайта закрыт', `${PD}/cf/restaurants`, { status: 404 })
await check('Защита', 'HSTS включён', `${SITE}/legal/`, { body: (r) => (r.headers.get('strict-transport-security') ? null : 'нет заголовка HSTS') })

// ── Карта сайта ──
const previous = arg('--previous') ? JSON.parse(readFileSync(arg('--previous'), 'utf8')) : null
let sitemapUrls = 0
const index = await check('Карта сайта', 'sitemap.xml', `${SITE}/sitemap.xml`)
for (const loc of [...(index?.text.matchAll(/<loc>(.*?)<\/loc>/g) || [])].map((m) => m[1])) {
  const child = await check('Карта сайта', loc.split('/').pop(), loc, { maxMs: 5000 })
  sitemapUrls += child?.text.match(/<loc>/g)?.length || 0
}
const lastmod = index?.text.match(/<lastmod>(.*?)<\/lastmod>/)?.[1]
const age = lastmod ? Math.floor((Date.now() - Date.parse(lastmod)) / 86_400_000) : null
add('Карта сайта', 'обновлялась в последние 3 дня', age !== null && age <= 3, `дата ${lastmod}`)
const before = previous?.sitemapUrls
add('Карта сайта', 'страниц не стало резко меньше', sitemapUrls > 1000 && (!before || sitemapUrls >= before * 0.9), `${sitemapUrls} адресов${before ? `, в прошлый раз ${before}` : ''}`)

// ── Серверы, от которых зависит сайт ──
await check('Серверы', 'pd-api жив', `${PD}/health`, { maxMs: 1500 })
await check('Серверы', 'Worker жив', 'https://tg.restaurantsecret.ru/health', { maxMs: 1500 })
await check('Серверы', 'вход жив', `${PD}/auth/ping`, { maxMs: 1500 })
await check('Серверы', 'ключи входа отдаются', `${PD}/.well-known/jwks.json`, { maxMs: 1500 })
await check('Серверы', 'настройки приложения', `${PD}/api/v1/mobile-config`, { maxMs: 1500 })
await check('Серверы', 'цены подписки на месте', `${PD}/api/subscriptions/prices`, { maxMs: 1500, body: (r) => (/299/.test(r.text) && /1490|149000/.test(r.text) ? null : 'не видно цен 299 и 1490') })
await check('Серверы', 'личные данные без входа закрыты', `${PD}/me`, { status: 401 })
await check('Серверы', 'тестовый сайт жив', 'https://develop.restaurantsecret-web.pages.dev/', { maxMs: 3000 })
await check('Соседи', 'лендинг anyeat.ru', 'https://anyeat.ru/', { opts: { redirect: 'follow' } })
await check('Соседи', 'AnyEat в App Store', 'https://apps.apple.com/ru/app/id6799767816', { maxMs: 6000, opts: { redirect: 'follow' } })

// ── Сертификаты ──
const certDays = (host) => new Promise((resolve) => {
  const socket = tls.connect({ host, port: 443, servername: host }, () => {
    const to = Date.parse(socket.getPeerCertificate().valid_to)
    socket.end()
    resolve(Math.floor((to - Date.now()) / 86_400_000))
  })
  socket.setTimeout(10_000, () => { socket.destroy(); resolve(null) })
  socket.on('error', () => resolve(null))
})
for (const host of ['restaurantsecret.ru', 'www.restaurantsecret.ru', 'pd.restaurantsecret.ru', 'tg.restaurantsecret.ru', 'staging-pd.restaurantsecret.ru', 'anyeat.ru']) {
  const days = await certDays(host)
  add('Сертификаты', host, days !== null && days >= 14, days === null ? 'не проверился' : `ещё ${days} дн.`)
}

const failed = results.filter((r) => !r.ok)
let group = ''
for (const r of results) {
  if (r.group !== group) console.log(`\n## ${(group = r.group)}`)
  console.log(`${r.ok ? '✓' : '✗'} ${r.name} - ${r.detail}${r.ms ? ` (${r.ms} мс)` : ''}`)
}
console.log(`\nИтого: ${results.length - failed.length} из ${results.length} прошли`)
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ at: new Date().toISOString(), sitemapUrls, results }, null, 1))
process.exitCode = failed.length ? 1 : 0
