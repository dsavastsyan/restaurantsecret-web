import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })
test.describe.configure({ mode: 'serial' })

const restaurant = {
  id: 'coffee-1',
  slug: 'coffee-test',
  name: 'Кофемания Тестовая',
  cuisine: 'Европейская',
  chainSlug: 'coffeemania',
  chainName: 'Кофемания',
  primary_venue_type: 'coffee_tea',
  metro: 'Тверская',
  metroNames: ['Тверская', 'Лубянка'],
  metroStations: [
    { name: 'Тверская', lineColorHex: '7E57C2', distanceMeters: 500 },
    { name: 'Лубянка', lineColorHex: 'E53935', distanceMeters: 750 },
    { name: 'Кузнецкий Мост', lineColorHex: '43A047', distanceMeters: 900 },
  ],
  lat: 55.7645,
  lon: 37.6055,
  dishesCount: 42,
  instagramUrl: 'https://instagram.com/coffee-test?igsh=tracking',
  dishes: [
    { name: 'Суп', kcal: 220 },
    { name: 'Паста', kcal: 480 },
    { name: 'Десерт', kcal: 720 },
  ],
  autoUpdated: true,
}

const sheRestaurant = {
  ...restaurant,
  id: 'she-1',
  slug: 'she-test',
  name: 'She Тестовая',
  chainSlug: 'she',
  chainName: 'She',
}

const isCatalogApi = (url) => (
  url.hostname === 'restaurantsecret-api-staging.dsavastyan.workers.dev'
  || /^\/api(?:\/catalog)?\//.test(url.pathname)
)

const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+Xw4AAAAASUVORK5CYII=',
  'base64',
)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('catalog_city', 'Москва')
    window.localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      updatedAt: new Date().toISOString(),
      policyVersion: 'cookies_v1_2026-01-16',
    }))
  })

  await page.route('**/maintenance.json?*', (route) => route.fulfill({ json: { enabled: false } }))
  await page.route('https://tiles.openfreemap.org/styles/positron*', (route) => route.fulfill({
    json: {
      version: 8,
      sources: {},
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f4f4f1' } }],
    },
  }))

  await page.route((url) => isCatalogApi(url), (route) => {
    const path = new URL(route.request().url()).pathname

    if (path.endsWith('/restaurants/map')) return route.fulfill({ json: { items: [restaurant] } })
    if (path.endsWith('/restaurants')) return route.fulfill({ json: { items: [restaurant], total: 1 } })
    if (path.endsWith('/metro')) {
      return route.fulfill({
        json: {
          lines: [
            { id: 1, name_ru: 'Тестовая линия', color_hex: 'E53935' },
            { id: 2, name_ru: 'Другая линия', color_hex: '2563EB' },
          ],
          stations: [
            { id: 1, city: 'Москва', name_ru: 'Тверская', line_id: 1, lat: 55.7653, lon: 37.6038 },
            { id: 2, city: 'Москва', name_ru: 'Лубянка', line_id: 2, lat: 55.7597, lon: 37.6272 },
            { id: 3, city: 'Москва', name_ru: 'Выхино', line_id: 2, lat: 55.7163, lon: 37.8186 },
          ],
        },
      })
    }
    if (path.endsWith('/cities')) {
      return route.fulfill({
        json: {
          items: [{ id: 'Москва', name: 'Москва', center: { lat: 55.751244, lon: 37.618423 }, recommendedZoom: 11 }],
        },
      })
    }
    if (path.endsWith('/filters')) {
      return route.fulfill({
        json: {
          cuisines: ['Европейская'],
          calorie_ranges: [
            { key: 'lt300', label: '< 300 kcal', min: 0, max: 299 },
            { key: '300to600', label: '300–600 kcal', min: 300, max: 600 },
            { key: 'gt600', label: '> 600 kcal', min: 601, max: 5000 },
          ],
          venue_types: [
            { id: 'restaurant', name: 'Рестораны' },
            { id: 'cafe', name: 'Кафе' },
            { id: 'coffee_tea', name: 'Кофе и чай' },
            { id: 'fast_food', name: 'Быстрая еда' },
            { id: 'bar', name: 'Бары' },
          ],
        },
      })
    }
    if (path.endsWith('/search')) return route.fulfill({ json: { restaurants: [], dishes: [], otherCities: [] } })

    return route.fulfill({ json: {} })
  })
})

test('opens on the map, shows a restaurant card and keeps the mobile list open and persists the collapsed state in the URL', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const mapRuntimeErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error' && /Worker failed to load|Map has no maxZoom/i.test(message.text())) {
      mapRuntimeErrors.push(message.text())
    }
  })
  page.on('pageerror', (error) => {
    if (/Worker failed to load|Map has no maxZoom/i.test(error.message)) mapRuntimeErrors.push(error.message)
  })

  await page.goto('/catalog/moskva/')

  await expect(page.locator('.catalog-map-panel')).toBeVisible()
  await expect(page.locator('.catalog-map-panel .maplibregl-canvas')).toBeVisible()
  await expect(page.locator('.catalog-map-panel .leaflet-control-attribution')).toContainText('OpenFreeMap')
  await expect(page.locator('.catalog-map-panel .leaflet-tile-pane img')).toHaveCount(0)
  await page.waitForTimeout(1000)
  expect(mapRuntimeErrors).toEqual([])
  await expect(page.locator('.catalog-map-panel .rs-metro-marker')).toHaveCount(3, { timeout: 15_000 })
  await expect(page.locator('.catalog-map-pin-wrapper')).toHaveCount(1)

  await page.getByRole('button', { name: 'Свернуть список' }).click()
  await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe('map')
  await page.locator('.catalog-map-pin-wrapper').click()
  const mapCard = page.locator('.catalog-map-card')
  await expect(mapCard.getByRole('heading', { name: restaurant.name })).toBeVisible()
  await expect(mapCard.locator('.metro-stations__list')).toHaveText('м Тверская (500м), м Лубянка (750м)')
  await expect(mapCard).not.toContainText('Кузнецкий Мост')
  await mapCard.getByRole('button', { name: 'Развернуть все' }).click()
  await expect(mapCard).toContainText('м Кузнецкий Мост (900м)')
  await expect(mapCard.getByRole('button', { name: 'Открыть меню' })).toBeVisible()
  await expect(mapCard.getByRole('link', { name: 'Открыть Instagram' })).toHaveAttribute(
    'href',
    'https://www.instagram.com/coffee-test/',
  )

  await page.getByRole('button', { name: 'Развернуть список' }).click()
  await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe(null)
  await expect(page.locator('.catalog-card')).toHaveCount(1)
  await expect(page.locator('.catalog-card__metro')).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('button', { name: 'Свернуть список' })).toBeVisible()
  await expect(page.locator('.catalog-grid')).toBeVisible()
})

test('keeps the wide catalog container on city routes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/catalog/sankt-peterburg/')

  const catalogContainer = page.locator('.container--catalog')
  await expect(catalogContainer).toHaveCount(1)
  await expect(catalogContainer).toHaveCSS('max-width', '1360px')
})

test('clears a previous geolocation error after a later successful location request', async ({ page }) => {
  await page.addInitScript(() => {
    let requestCount = 0
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition(success, failure) {
          requestCount += 1
          if (requestCount === 1) {
            failure({ code: 1 })
            return
          }
          success({ coords: { latitude: 55.751244, longitude: 37.618423, accuracy: 30 } })
        },
      },
    })
  })
  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('button', { name: /Где удобно/ }).click()
  await page.getByRole('button', { name: /Рядом с точкой/ }).click()

  await page.getByRole('button', { name: 'Выбрать' }).click()
  await expect(page.getByText('Не удалось определить местоположение.', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Выбрать' }).click()
  await expect(page.locator('.catalog-location-filter__status')).toHaveText('Выбрано: моё местоположение')
  await expect(page.getByText('Не удалось определить местоположение.', { exact: false })).toHaveCount(0)
})

test('opens without a location filter; the center filter can be applied and cleared', async ({ page }) => {
  await page.goto('/catalog/moskva/?view=list')
  const locationFilter = page.getByRole('button', { name: /Где удобно/ })
  await expect(locationFilter).toContainText('Весь город')
  await expect(page.locator('.catalog-applied-filter')).toHaveCount(0)
  await page.goto('/catalog/moskva/?view=list&catalog_location=center&catalog_radius=3')
  await expect(locationFilter).toContainText('В центре')
  await expect(locationFilter).toContainText('3 км')

  await locationFilter.click()
  await expect(page.getByRole('button', { name: 'В центре', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '3 км', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Без ограничения', exact: true })).toHaveCount(0)

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click()
  await expect(page.getByText('Место не выбрано.', { exact: false })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Допустимый радиус' })).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.get('catalog_location')).toBe('none')
  await expect.poll(() => new URL(page.url()).searchParams.get('catalog_radius')).toBeNull()

  await page.keyboard.press('Escape')

  await expect(locationFilter).toContainText('Весь город')
  await expect(locationFilter).not.toContainText('3 км')
  await expect(page.locator('.catalog-applied-filter')).toHaveCount(0)
})

test('groups metro stations under expandable colored lines', async ({ page }) => {
  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('button', { name: /Где удобно/ }).click()
  await page.getByRole('button', { name: 'У метро', exact: true }).click()

  const line = page.getByRole('button', { name: /Тестовая линия/ })
  await expect(line).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('checkbox', { name: 'Тверская' })).toHaveCount(0)
  await expect(line.locator('.catalog-location-filter__line-color')).toHaveCSS('background-color', 'rgb(229, 57, 53)')

  await line.click()
  await expect(line).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('checkbox', { name: 'Тверская' })).toBeVisible()
})

test('falls back to raster tiles when the vector base map cannot load', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/styles/positron*', (route) => route.fulfill({
    json: {
      version: 8,
      sources: {
        openmaptiles: {
          type: 'vector',
          tiles: ['https://tiles.openfreemap.org/broken/{z}/{x}/{y}.pbf'],
        },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#f4f4f1' } },
        { id: 'roads', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
      ],
    },
  }))
  await page.route('https://tiles.openfreemap.org/broken/**', (route) => route.abort('failed'))
  await page.route('https://*.tile.openstreetmap.org/**', (route) => route.fulfill({
    body: transparentPng,
    contentType: 'image/png',
  }))

  await page.goto('/catalog/moskva/')

  await expect(page.locator('.catalog-map-panel .leaflet-tile-pane img')).not.toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('.catalog-map-panel .maplibregl-canvas')).toHaveCount(0)
  await expect(page.locator('.catalog-map-panel .leaflet-control-attribution')).toContainText('OpenStreetMap')
})

test('falls back to raster tiles when the vector style request stalls', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/styles/positron*', () => new Promise(() => {}))
  await page.route('https://*.tile.openstreetmap.org/**', (route) => route.fulfill({
    body: transparentPng,
    contentType: 'image/png',
  }))

  await page.goto('/catalog/moskva/')

  await expect(page.locator('.catalog-map-panel .leaflet-tile-pane img')).not.toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('.catalog-map-panel .maplibregl-canvas')).toHaveCount(0)
  await expect(page.locator('.catalog-map-panel .leaflet-control-attribution')).toContainText('OpenStreetMap')
})

test('falls back to raster tiles when WebGL context is lost', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('https://*.tile.openstreetmap.org/**', (route) => route.fulfill({
    body: transparentPng,
    contentType: 'image/png',
  }))

  await page.goto('/catalog/moskva/')

  const canvas = page.locator('.catalog-map-panel .maplibregl-canvas')
  await expect(canvas).toBeVisible({ timeout: 15_000 })
  await canvas.evaluate((element) => {
    element.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
  })

  await expect(page.locator('.catalog-map-panel .leaflet-tile-pane img')).not.toHaveCount(0, { timeout: 15_000 })
  await expect(canvas).toHaveCount(0)
  await expect(page.locator('.catalog-map-panel .leaflet-control-attribution')).toContainText('OpenStreetMap')
})

test('filters both map and list by the primary venue type', async ({ page }) => {
  await page.goto('/catalog/moskva/')

  await page.getByRole('button', { name: /Какое место/ }).click()
  const coffee = page.getByRole('button', { name: 'Кофейня', exact: true })
  await coffee.click()
  await expect(page.locator('.catalog-map-pin-wrapper')).toHaveCount(1)

  await coffee.click()
  await page.getByRole('button', { name: 'Ресторан', exact: true }).click()
  await expect(page.locator('.catalog-map-pin-wrapper')).toHaveCount(0)

  await expect(page.locator('.catalog-card')).toHaveCount(0)
})

test('shows six popular cuisines first and expands the full list on demand', async ({ page }) => {
  const cuisines = [
    'Европейская',
    'Итальянская',
    'Японская',
    'Грузинская',
    'Азиатская',
    'Американская',
    'Аргентинская',
    'Вьетнамская',
  ]
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/filters')
  ), (route) => route.fulfill({
    json: { cuisines, venue_types: [{ id: 'restaurant', name: 'Рестораны' }] },
  }))
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /Какое место/ }).click()
  const cuisineOptions = page.locator('.catalog-place-filter__cuisines input[type="checkbox"]')
  await expect(cuisineOptions).toHaveCount(6)
  await expect(page.getByRole('button', { name: 'Показать все кухни' })).toBeVisible()

  await page.getByRole('button', { name: 'Показать все кухни' }).click()
  await expect(cuisineOptions).toHaveCount(8)
  await expect(page.getByRole('button', { name: 'Скрыть кухни' })).toBeVisible()
})

test('shows the filtered restaurant count above the list', async ({ page }) => {
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants')
  ), (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('venue_type') === 'restaurant') {
      return route.fulfill({ json: { items: [], total: 0 } })
    }
    return route.fallback()
  })

  await page.goto('/catalog/moskva/?view=list')

  // The summary row also holds the sort control, so take only the counter.
  const summary = page.locator('.catalog-results__summary > span')
  await expect(summary).toHaveText('Найдено: 1 ресторан')

  await page.getByRole('button', { name: /Какое место/ }).click()
  await page.getByRole('button', { name: 'Ресторан', exact: true }).click()
  await expect(summary).toHaveText('Найдено: 0 ресторанов')
})

test('filters restaurants by dish calories and shows only the matching dish count', async ({ page }) => {
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants')
  ), (route) => {
    const { dishes, ...restaurantWithoutDishes } = restaurant
    return route.fulfill({
      json: { items: [{ ...restaurantWithoutDishes, chainSlug: null, chainName: null }], total: 1 },
    })
  })
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/coffee-test/menu')
  ), (route) => route.fulfill({ json: { items: restaurant.dishes } }))
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /КБЖУ блюд/ }).click()
  await page.getByRole('button', { name: /До 400 ккал/ }).click()

  await expect(page.locator('.catalog-card')).toHaveCount(1)
  await expect(page.locator('.catalog-card__label')).toHaveText('1 подходящее блюдо')
  await expect(page.locator('.catalog-card__dish')).toHaveCount(0)
})

test('does not fetch a full menu when the catalog API already returns the matching count', async ({ page }) => {
  let menuRequests = 0
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants')
  ), (route) => {
    const { dishes, ...restaurantWithoutDishes } = restaurant
    return route.fulfill({
      json: {
        items: [{
          ...restaurantWithoutDishes,
          matchingDishesCount: 1,
          chainSlug: null,
          chainName: null,
        }],
        total: 1,
      },
    })
  })
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/coffee-test/menu')
  ), (route) => {
    menuRequests += 1
    return route.fulfill({ json: { items: restaurant.dishes } })
  })
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /КБЖУ блюд/ }).click()
  await page.getByRole('button', { name: /До 400 ккал/ }).click()

  await expect(page.locator('.catalog-card__label')).toHaveText('1 подходящее блюдо')
  expect(menuRequests).toBe(0)
})

test('nutrition presets, custom values and reset stay functional', async ({ page }) => {
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /КБЖУ блюд/ }).click()
  const calories = page.getByRole('button', { name: 'До 400 ккал', exact: true })
  await calories.click()
  await expect(calories).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /По блюдам/ })).toContainText('до 400 ккал')

  await page.getByRole('button', { name: 'Задать свои значения' }).click()
  const proteinMin = page.locator('#catalog-nutrition-protein-min')
  await proteinMin.fill('25')
  await expect(proteinMin).toHaveValue('25')
  await expect(page.getByRole('button', { name: 'Белка от 25 г', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Сбросить' }).click()
  await expect(calories).toHaveAttribute('aria-pressed', 'false')
  await expect(proteinMin).toHaveValue('')
})

test('updates filter URLs without reloading the catalog page', async ({ page }) => {
  await page.goto('/catalog/moskva/?view=list')
  let loadEvents = 0
  page.on('load', () => { loadEvents += 1 })

  await page.getByRole('button', { name: /КБЖУ блюд/ }).click()
  await page.getByRole('button', { name: 'До 400 ккал', exact: true }).click()
  await page.getByRole('button', { name: 'Задать свои значения' }).click()
  await page.locator('#catalog-nutrition-protein-min').fill('25')

  await expect(page).toHaveURL(/catalog_calories_max=400/)
  await expect(page).toHaveURL(/catalog_protein_min=25/)
  expect(loadEvents).toBe(0)
})

test('keeps catalog nutrition filters on the restaurant menu and on return', async ({ page }) => {
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants')
  ), (route) => {
    const { dishes, ...restaurantWithoutDishes } = restaurant
    return route.fulfill({
      json: {
        items: [{ ...restaurantWithoutDishes, chainSlug: null, chainName: null }],
        total: 1,
      },
    })
  })
  // Same shapes as the API: map points carry no dishes, the menu has both `categories` and a flat `items`.
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants/map')
  ), (route) => {
    const { dishes, ...point } = restaurant
    return route.fulfill({ json: { items: [point] } })
  })
  const menuDishes = [
    { id: 1, name: 'Белковый суп', menuSection: 'food', kcal: 220, protein: 30, fat: 8, carbs: 20 },
    { id: 2, name: 'Паста', menuSection: 'food', kcal: 520, protein: 12, fat: 24, carbs: 60 },
  ]
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants/coffee-test/menu')
  ), (route) => route.fulfill({
    json: {
      name: 'Кофемания Тестовая',
      categories: [{ name: 'Основные блюда', menuSection: 'food', dishes: menuDishes }],
      items: menuDishes,
    },
  }))

  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('button', { name: /КБЖУ блюд/ }).click()
  await page.getByRole('button', { name: 'До 400 ккал', exact: true }).click()
  await page.getByRole('button', { name: 'Задать свои значения' }).click()
  await page.locator('#catalog-nutrition-protein-min').fill('25')
  await expect(page).toHaveURL(/\/catalog\/moskva\/\?[^#]*catalog_calories_max=400[^#]*catalog_protein_min=25/)
  const catalogUrl = page.url()

  // The subscription window opens over the current page, the address stays.
  const paywall = page.getByRole('dialog', { name: 'Вход или регистрация' })
  await page.locator('.catalog-card:not(.catalog-card--chain)').first().getByRole('button', { name: 'Посмотреть подходящие блюда' }).click()
  await expect(paywall).toBeVisible()

  const menuUrl = new URL('/restaurants/coffee-test/menu/', page.url())
  menuUrl.search = new URL(catalogUrl).search
  menuUrl.searchParams.set('city', 'Москва')
  await page.goto(menuUrl.toString())
  // The first-visit menu tour takes the first click on the page, so close it first.
  await page.locator('.rsm2-guide__dismiss').click()
  await expect(page.getByRole('button', { name: /Мало калорий/ })).toHaveClass(/is-on/)
  await expect(page.getByRole('button', { name: /Много белка/ })).toHaveClass(/is-on/)
  await expect(page.locator('.rsm2-filtered-access')).toContainText('1 ПОЗИЦИЯ')
  await expect(page.getByRole('button', { name: 'Посмотреть бесплатно' })).toBeVisible()
  await expect(page.locator('.rsm2-grid')).toHaveCount(0)

  await page.getByRole('button', { name: 'Посмотреть бесплатно' }).click()
  await expect(paywall).toBeVisible()

  await page.goto(catalogUrl)
  await expect(page.getByRole('button', { name: /По блюдам/ })).toContainText('до 400 ккал')
  await expect(page.locator('.catalog-applied-filter')).toContainText(['До 400 ккал', 'Белок от 25 г'])
})

test('shows applied filter chips on mobile and removes individual choices', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /Любое место/ }).click()
  await page.getByRole('button', { name: 'Ресторан', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.locator('.catalog-compact-filter').filter({ hasText: 'Где удобно?' }).click()
  await page.getByRole('button', { name: 'У метро', exact: true }).click()
  await page.getByRole('button', { name: /Тестовая линия/ }).click()
  await page.getByRole('checkbox', { name: 'Тверская' }).check()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^КБЖУ/ }).click()
  await page.getByRole('button', { name: 'До 400 ккал', exact: true }).click()

  const chips = page.locator('.catalog-applied-filter')
  await expect(chips).toHaveCount(4)
  await expect(chips).toContainText(['Тверская', 'до 3 км', 'Ресторан', 'До 400 ккал'])

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Убрать фильтр «Ресторан»' }).click()
  await expect(page.getByRole('button', { name: 'Убрать фильтр «Ресторан»' })).toHaveCount(0)
  await expect(chips).toHaveCount(3)
})

test('closes the mobile filter sheet with the apply action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /Любое место/ }).click()
  await expect(page.getByRole('button', { name: 'Применить', exact: true })).toBeVisible()

  const sheet = page.locator('#catalog-place-popover')
  await expect(sheet).toBeVisible()
  await page.getByRole('button', { name: 'Применить', exact: true }).click()

  await expect(sheet).toBeHidden()
  await expect(page.getByRole('combobox', { name: 'Поиск по ресторанам' })).toBeVisible()
})

test('keeps the auto-update badge next to the restaurant name', async ({ page }) => {
  await page.route((url) => (
    isCatalogApi(url) && new URL(url).pathname.endsWith('/restaurants')
  ), (route) => route.fulfill({
    json: {
      items: [{ ...restaurant, chainSlug: null, chainName: null }],
      total: 1,
    },
  }))
  await page.goto('/catalog/moskva/?view=list')

  const title = page.locator('.catalog-card__title')
  const name = title.locator('.catalog-card__title-text')
  const badge = title.locator('.catalog-card__auto-updated')

  await expect(badge).toBeVisible()
  await expect(page.locator('.catalog-card__metro .metro-stations__list')).toHaveText('м Тверская (500м), м Лубянка (750м)')
  await expect(page.locator('.catalog-card')).not.toContainText('Кузнецкий Мост')
  await page.getByRole('button', { name: 'Развернуть все' }).click()
  await expect(page.locator('.catalog-card__metro')).toContainText('м Кузнецкий Мост (900м)')
  await page.getByRole('button', { name: 'Свернуть' }).click()
  await expect(page.locator('.catalog-card')).not.toContainText('Кузнецкий Мост')
  await expect(page.locator('.catalog-card__metro .metro-stations__symbol').first()).toHaveCSS('color', 'rgb(126, 87, 194)')
  await expect(title).toHaveCSS('display', 'flex')
  await expect(page.locator('.catalog-card').getByRole('link', { name: 'Открыть Instagram' })).toHaveAttribute(
    'href',
    'https://www.instagram.com/coffee-test/',
  )

  const [nameBox, badgeBox] = await Promise.all([
    name.boundingBox(),
    badge.boundingBox(),
  ])

  expect(nameBox).not.toBeNull()
  expect(badgeBox).not.toBeNull()
  expect(Math.abs(
    (nameBox.y + nameBox.height / 2) - (badgeBox.y + badgeBox.height / 2),
  )).toBeLessThanOrEqual(1)
  expect(badgeBox.x - (nameBox.x + nameBox.width)).toBeLessThanOrEqual(14)
})

test('list includes restaurants whose map point is near the selected metro', async ({ page }) => {
  await page.goto('/catalog/moskva/?view=list')

  await page.getByRole('button', { name: /Где удобно/ }).click()
  await page.getByRole('button', { name: 'У метро', exact: true }).click()
  await page.getByPlaceholder('Найти станцию метро').fill('Лубянка')
  await page.getByRole('checkbox', { name: 'Лубянка' }).check()

  await expect(page.locator('.catalog-card')).toHaveCount(1)
  await expect(page.locator('.catalog-card')).toContainText(restaurant.chainName)
})

test('metro radius includes nearby restaurants without matching station metadata', async ({ page }) => {
  const nearbyRestaurant = {
    ...restaurant,
    id: 'nearby-metro-1',
    slug: 'nearby-metro-test',
    name: 'Ресторан рядом с метро',
    chainSlug: 'nearby-metro-test',
    chainName: 'Ресторан рядом с метро',
    metro: 'Другая станция',
    metroNames: ['Другая станция'],
    lat: 55.7598,
    lon: 37.627,
  }

  await page.route((url) => {
    const parsed = new URL(url)
    return isCatalogApi(url) && (
      parsed.pathname.endsWith('/restaurants') || parsed.pathname.endsWith('/restaurants/map')
    )
  }, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/restaurants/map')) {
      return route.fulfill({ json: { items: [restaurant, nearbyRestaurant] } })
    }
    return route.fulfill({ json: { items: [restaurant, nearbyRestaurant], total: 2 } })
  })

  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('button', { name: /Где удобно/ }).click()
  await page.getByRole('button', { name: 'У метро', exact: true }).click()
  await page.getByPlaceholder('Найти станцию метро').fill('Лубянка')
  await page.getByRole('checkbox', { name: 'Лубянка' }).check()

  await expect(page.locator('.catalog-card')).toHaveCount(2)
  await expect(page.locator('.catalog-card').filter({ hasText: nearbyRestaurant.name })).toHaveCount(1)
})

test('suggests a matching chain and leaves only nearby metro markers after selection', async ({ page }) => {
  await page.goto('/catalog/moskva/')
  await expect(page.locator('#rs-splash')).toHaveAttribute('data-state', 'hidden', { timeout: 10_000 })

  const search = page.getByRole('combobox', { name: 'Поиск по ресторанам' })
  await search.fill('Кофе')

  const suggestion = page.getByRole('option', { name: /Кофемания/ })
  await expect(suggestion).toBeVisible()
  await expect(suggestion).toContainText('Сеть · 1 ресторан')
  await suggestion.click()

  await expect(search).toHaveValue('Кофемания')
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('Кофемания')
  await expect(page.locator('.catalog-map-pin-wrapper')).toHaveCount(1)
  await expect(page.locator('.catalog-map-panel .rs-metro-marker')).toHaveCount(2)
})

test('retries catalog search after a captcha challenge', async ({ page }) => {
  let searchRequests = 0

  await page.addInitScript(() => {
    window.turnstile = {
      render(_container, options) {
        options.callback('test-captcha-token')
        return 'test-widget'
      },
      remove() {},
    }
  })
  await page.route((url) => {
    const path = new URL(url).pathname
    return isCatalogApi(url) && path.endsWith('/search')
  }, (route) => {
    searchRequests += 1
    if (searchRequests === 1) {
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'captcha_required', sitekey: 'test-sitekey' }),
      })
    }
    return route.fulfill({ json: { restaurants: [], dishes: [], otherCities: [] } })
  })

  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('combobox', { name: 'Поиск по ресторанам' }).fill('sur')

  await expect.poll(() => searchRequests).toBe(2)
  await expect(page.locator('.err')).toHaveCount(0)
})

test('does not send catalog search for a one-character query', async ({ page }) => {
  let searchRequests = 0
  await page.route((url) => {
    const path = new URL(url).pathname
    return isCatalogApi(url) && path.endsWith('/search')
  }, (route) => {
    searchRequests += 1
    return route.fulfill({ json: { restaurants: [], dishes: [], otherCities: [] } })
  })

  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('combobox', { name: 'Поиск по ресторанам' }).fill('s')
  await page.waitForTimeout(500)

  expect(searchRequests).toBe(0)
})

test('finds the She chain by the Cyrillic query ши', async ({ page }) => {
  await page.route((url) => {
    const path = new URL(url).pathname
    return isCatalogApi(url) && path.endsWith('/restaurants') && !path.endsWith('/restaurants/map')
  }, (route) => route.fulfill({ json: { items: [sheRestaurant], total: 1 } }))

  await page.goto('/catalog/moskva/?view=list')
  await page.getByRole('combobox', { name: 'Поиск по ресторанам' }).fill('ши')

  await expect(page.getByRole('option', { name: /She/ })).toBeVisible()
})

test('highlights only stations selected through the metro filter', async ({ page }) => {
  const restaurantRequests = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (isCatalogApi(url) && url.pathname.endsWith('/restaurants')) restaurantRequests.push(url)
  })

  await page.goto('/catalog/moskva/')

  await expect(page.locator('.catalog-map-panel .rs-metro-marker')).toHaveCount(3, { timeout: 15_000 })
  await page.getByRole('button', { name: /Где удобно/ }).click()
  await page.getByRole('button', { name: 'У метро', exact: true }).click()
  await page.getByPlaceholder('Найти станцию метро').fill('Тверская')
  await page.getByRole('checkbox', { name: 'Тверская' }).check()

  await expect.poll(() => restaurantRequests.length).toBeGreaterThan(1)
  const metroRequest = restaurantRequests.at(-1)
  expect(metroRequest.searchParams.has('near_lat')).toBe(false)
  expect(metroRequest.searchParams.has('near_lon')).toBe(false)
  expect(metroRequest.toString().length).toBeLessThan(512)
  await expect(page.locator('.catalog-map-panel .rs-metro-marker.is-selected')).toHaveCount(1)
  await expect(page.locator('.catalog-map-panel .rs-metro-marker.is-muted')).toHaveCount(2)
})
