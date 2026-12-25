import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

// Регрессия: заставка стояла до потолка 5 с, потому что постоянные подписи
// («Ищем рестораны в», подсказка поиска) и карта считались загрузкой.
// Поэтому ждём её ухода меньше, чем потолок.
const LEAVES = { timeout: 3000 }
// Сколько настоящая загрузка держится в проверке: заметно меньше потолка.
const HELD_MS = 1500

const restaurant = { id: 'coffee-1', slug: 'coffee-test', name: 'Кофемания Тестовая', lat: 55.7645, lon: 37.6055, dishesCount: 3 }

function gate() {
  let open
  const opened = new Promise((resolve) => { open = resolve })
  return { open, opened }
}

async function setup(page, holds = {}) {
  await page.addInitScript(() => {
    window.localStorage.setItem('catalog_city', 'Москва')
    window.localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      policyVersion: 'cookies_v1_2026-01-16',
    }))
  })
  // Всё, что не сам dev-сервер, отвечает здесь: в настоящий API проверка не ходит.
  await page.route((url) => new URL(url).hostname !== '127.0.0.1' && new URL(url).hostname !== 'localhost', async (route) => {
    const path = new URL(route.request().url()).pathname
    for (const [suffix, held] of Object.entries(holds)) {
      if (path.endsWith(suffix)) await held
    }
    if (path.endsWith('/cities')) return route.fulfill({ json: { items: [{ id: 'Москва', name: 'Москва' }] } })
    if (path.endsWith('/restaurants/map')) return route.fulfill({ json: { items: [restaurant] } })
    if (path.endsWith('/restaurants')) return route.fulfill({ json: { items: [restaurant], total: 1 } })
    if (path.endsWith('/search')) return route.fulfill({ json: { restaurants: [restaurant], dishes: [], otherCities: [] } })
    return route.fulfill({ json: {} })
  })
  await page.route('**/maintenance.json?*', (route) => route.fulfill({ json: { enabled: false } }))
}

const splash = (page) => page.locator('#rs-splash')

test('@smoke splash leaves the landing page as soon as it is drawn', async ({ page }) => {
  await setup(page)
  await page.goto('/')
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(splash(page)).toHaveClass(/rs-splash--hide/, LEAVES)
})

test('@smoke splash does not wait on the search hint but covers a running search', async ({ page }) => {
  const search = gate()
  await setup(page, { '/search': search.opened })
  // Саму страницу /search отдаёт dev-сервер, держим только запрос к API.
  await page.goto('/search')
  await expect(page.getByText('Введите название блюда или ресторана')).toBeVisible()
  await expect(splash(page)).toHaveClass(/rs-splash--hide/, LEAVES)

  // Переход на другой адрес показывает заставку снова.
  await page.evaluate(() => {
    window.history.pushState({ usr: null, key: 'next' }, '', '/search?q=кофе')
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  })
  await expect(page.getByText('Ищем…', { exact: true })).toBeVisible()
  await page.waitForTimeout(HELD_MS)
  await expect(splash(page)).not.toHaveClass(/rs-splash--hide/)

  search.open()
  await expect(splash(page)).toHaveClass(/rs-splash--hide/, LEAVES)
})

test('@smoke splash leaves the catalog with the cards, without waiting for map points', async ({ page }) => {
  const points = gate()
  await setup(page, { '/restaurants/map': points.opened })
  await page.goto('/catalog/')
  // Карта ещё грузится: либо её код, либо точки.
  await expect(page.getByText(/Загружаем (карту|точки)…/).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Кофемания Тестовая' })).toBeVisible()
  await expect(splash(page)).toHaveClass(/rs-splash--hide/, LEAVES)
  points.open()
})

test('@smoke splash stays while catalog cards are loading', async ({ page }) => {
  const cards = gate()
  await setup(page, { '/restaurants': cards.opened })
  await page.goto('/catalog/')
  await expect(page.getByText('Загружаем рестораны…')).toBeVisible()
  await page.waitForTimeout(HELD_MS)
  await expect(splash(page)).not.toHaveClass(/rs-splash--hide/)

  cards.open()
  await expect(splash(page)).toHaveClass(/rs-splash--hide/, LEAVES)
})
