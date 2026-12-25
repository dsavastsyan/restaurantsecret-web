import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

// Регрессия: страница грузилась по очереди. Сначала ответ о сохранённом городе,
// потом код страницы, потом настройки функций и только потом данные.

const CENTER = { lat: 55.751244, lon: 37.618423 }
const restaurant = { id: 'coffee-1', slug: 'coffee-test', name: 'Кофемания Тестовая', lat: 55.7645, lon: 37.6055, dishesCount: 3 }
// Личный API на превью выключен: ожидание города проверяется только на dev-сервере.
const ON_PREVIEW = Boolean(process.env.PLAYWRIGHT_BASE_URL)

function gate() {
  let open
  const opened = new Promise((resolve) => { open = resolve })
  return { open, opened }
}

async function setup(page, baseURL, { holds = {}, storage = {} } = {}) {
  await page.addInitScript((values) => {
    window.localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      policyVersion: 'cookies_v1_2026-01-16',
    }))
    for (const [key, value] of Object.entries(values)) window.localStorage.setItem(key, value)
  }, storage)
  const requests = []
  page.on('request', (request) => requests.push(request.url()))

  const siteHost = new URL(baseURL).host
  const isApi = (url) => url.host !== siteHost || url.pathname.startsWith('/api/') || url.pathname === '/maintenance.json'
  await page.route(isApi, async (route) => {
    const path = new URL(route.request().url()).pathname
    for (const [suffix, held] of Object.entries(holds)) {
      if (path.endsWith(suffix)) await held
    }
    if (path === '/maintenance.json') return route.fulfill({ json: { enabled: false } })
    if (path.endsWith('/city-preference')) return route.fulfill({ json: { selected_city: 'Санкт-Петербург' } })
    if (path.endsWith('/cities')) return route.fulfill({ json: { items: [{ id: 'Москва', name: 'Москва', center: CENTER }] } })
    if (path.endsWith('/restaurants/map')) return route.fulfill({ json: { items: [restaurant] } })
    if (path.endsWith('/restaurants')) return route.fulfill({ json: { items: [restaurant], total: 1 } })
    return route.fulfill({ json: {} })
  })
  return requests
}

const cityRequests = (requests) => requests.filter((url) => url.includes('/api/city-preference?'))

test('@smoke a new visitor does not ask for a saved city', async ({ page, baseURL }) => {
  const requests = await setup(page, baseURL)
  await page.goto('/catalog/')

  await expect(page.getByRole('heading', { name: 'Кофемания Тестовая' })).toBeVisible()
  expect(cityRequests(requests)).toEqual([])
})

test('@smoke a returning visitor with a city does not wait for the server', async ({ page, baseURL }) => {
  const city = gate()
  await setup(page, baseURL, {
    holds: { '/city-preference': city.opened },
    storage: { catalog_city: 'Москва', rs_city_visitor_id: '11111111-1111-4111-8111-111111111111' },
  })
  await page.goto('/catalog/')

  // Ответа о городе ещё нет, а каталог уже на месте.
  await expect(page.getByRole('heading', { name: 'Кофемания Тестовая' })).toBeVisible({ timeout: 2500 })
  city.open()
})

test('@smoke a known visitor without a city still waits for the saved one', async ({ page, baseURL }) => {
  test.skip(ON_PREVIEW, 'на превью личный API выключен')
  const city = gate()
  await setup(page, baseURL, {
    holds: { '/city-preference': city.opened },
    storage: { rs_city_visitor_id: '11111111-1111-4111-8111-111111111111' },
  })
  const asked = page.waitForRequest((request) => request.url().includes('/api/city-preference?'))
  await page.goto('/catalog/')
  await asked
  await expect(page.locator('.catalog-page')).toHaveCount(0)

  city.open()
  await expect(page.locator('.catalog-page')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('catalog_city'))).toBe('Санкт-Петербург')
})

test('@smoke page code and feature flags are requested before the first render', async ({ page, baseURL }) => {
  const maintenance = gate()
  await setup(page, baseURL, { holds: { '/maintenance.json': maintenance.opened } })
  // Dev-сервер отдаёт исходник страницы, сборка - файл в assets.
  const code = page.waitForRequest((request) => /\/pages\/Menu\.jsx|\/assets\/Menu-[\w-]+\.js/.test(request.url()))
  const flags = page.waitForRequest((request) => request.url().includes('/api/v1/mobile-config'))
  await page.goto('/restaurants/coffee-test/menu/')

  await Promise.all([code, flags])
  // Страница ещё не отрисована: запросы ушли, не дожидаясь ответа о технических работах.
  await expect(page.locator('#root > *')).toHaveCount(0, { timeout: 0 })
  maintenance.open()
})

test('@smoke the catalog asks for restaurants once, with the city centre', async ({ page, baseURL }) => {
  const cities = gate()
  const requests = await setup(page, baseURL, {
    holds: { '/cities': cities.opened },
    storage: { catalog_city: 'Москва' },
  })
  await page.goto('/catalog/')
  await expect(page.getByText('Загружаем рестораны…')).toBeVisible()

  cities.open()
  await expect(page.getByRole('heading', { name: 'Кофемания Тестовая' })).toBeVisible()
  await page.waitForTimeout(500)
  const lists = requests.filter((url) => new URL(url).pathname.endsWith('/restaurants') && url.includes('limit='))
  expect(lists).toHaveLength(1)
  expect(lists[0]).toContain('near_lat=')
})

test('@smoke a returning visitor does not wait for feature flags before asking for the menu', async ({ page, baseURL }) => {
  const flags = gate()
  await setup(page, baseURL, {
    holds: { '/mobile-config': flags.opened },
    storage: {
      catalog_city: 'Москва',
      rs_feature_flags: JSON.stringify({ at: Date.now(), flags: { plain_menus: true } }),
    },
  })
  const times = {}
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/mobile-config')) times.flags ??= Date.now()
    if (request.url().includes('/restaurants/coffee-test/menu?')) times.menu ??= Date.now()
  })
  const menu = page.waitForRequest((request) => request.url().includes('/restaurants/coffee-test/menu?'))
  await page.goto('/restaurants/coffee-test/menu/')

  expect((await menu).url()).toContain('plain=1')
  // Без запомненных настроек меню ушло бы только после 5 секунд ожидания сервера.
  expect(times.menu - times.flags).toBeLessThan(4000)
  flags.open()
})
