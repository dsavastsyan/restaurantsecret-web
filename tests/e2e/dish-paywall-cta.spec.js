import { expect, test } from '@playwright/test'

// Кнопка «Попробовать бесплатно» у закрытого блюда открывает окно «Вход и подписка» поверх меню,
// а не уводит гостя на /login: гость сначала оставляет почту (тарифы после кода), после входа человек остаётся в меню.

test.use({ serviceWorkers: 'block' })

const MENU_PATH = '/restaurants/test-menu/menu'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('rs_menu_guide_v1', 'dismissed')
    localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      updatedAt: new Date().toISOString(),
      policyVersion: 'cookies_v1_2026-01-16',
    }))
  })
  await page.route('**/api/v1/mobile-config*', (route) => route.fulfill({ json: { feature_flags: { plain_menus: true } } }))
  await page.route('**/api/subscriptions/prices*', (route) => route.fulfill({
    json: { ok: true, monthly: 299, annual: 1490, trial_days: 3 },
  }))
})

const isApiRequest = (url, suffix) => (
  url.hostname === 'restaurantsecret-api-staging.dsavastyan.workers.dev'
    || /^\/api(?:\/catalog)?\//.test(url.pathname)
) && url.pathname.endsWith(suffix)

async function openMenu(page, payload) {
  await page.route((url) => isApiRequest(url, '/restaurants/test-menu/menu'), (route) => route.fulfill({ json: payload }))
  await page.route((url) => isApiRequest(url, '/restaurants/map'), (route) => route.fulfill({ json: { items: [] } }))
  await page.route((url) => isApiRequest(url, '/cities'), (route) => route.fulfill({ json: { items: [] } }))
  await page.goto(MENU_PATH)
  const dismiss = page.locator('.rsm2-guide__dismiss')
  await expect(dismiss).toBeVisible()
  await dismiss.click()
  await expect(page.locator('.rsm2-guide-scrim')).toHaveCount(0)
}

// Первые три позиции меню бесплатны, четвёртая закрыта.
const names = ['Брускетта', 'Хумус', 'Цезарь', 'Тартар']

const venueMenu = {
  name: 'Тестовое меню',
  categories: [{
    name: 'Закуски',
    dishes: names.map((name, index) => ({
      id: index + 1, name, per: 'portion', kcal: 200, protein: 10, fat: 8, carbs: 20,
    })),
  }],
}

const plainMenu = {
  kbjuKind: 'estimated',
  name: 'Тестовое меню',
  categories: [],
  plainMenu: {
    sections: [{
      title: 'Закуски',
      items: names.map((name, index) => ({
        id: `p${index + 1}`,
        name,
        composition: 'томаты, масло',
        portion: { g: 200 },
        kbju: { status: 'estimated', basis: 'per_portion', amount: 200, unit: 'g', kcal: 200, protein_g: 10, fat_g: 8, carbs_g: 20 },
      })),
    }],
    no_data: [],
  },
}

// Плитка целиком тоже role="button", и её имя содержит текст кнопки, поэтому только точное совпадение.
const trialButton = (scope) => scope.getByRole('button', { name: 'Попробовать бесплатно', exact: true })

async function expectSubscribeWindow(page) {
  const dialog = page.getByRole('dialog', { name: 'Вход или регистрация' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Ваша почта' })).toBeVisible()
  await expect(dialog.getByRole('radiogroup', { name: 'Тариф' })).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).pathname).toBe(MENU_PATH)
  await dialog.getByRole('button', { name: 'Закрыть' }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).pathname).toBe(MENU_PATH)
}

const viewports = [
  { device: 'desktop', size: { width: 1280, height: 800 } },
  { device: 'phone', size: { width: 390, height: 844 } },
]

for (const { device, size } of viewports) {
  for (const [kind, payload] of [['venue menu', venueMenu], ['estimated menu', plainMenu]]) {
    test(`@smoke ${device}: locked dish button on a ${kind} opens the subscribe window`, async ({ page }) => {
      await page.setViewportSize(size)
      await openMenu(page, payload)
      await trialButton(page).filter({ visible: true }).first().click()
      await expectSubscribeWindow(page)
    })
  }

  test(`@smoke ${device}: button inside a locked dish card opens the subscribe window`, async ({ page }) => {
    await page.setViewportSize(size)
    await openMenu(page, venueMenu)
    const locked = device === 'desktop' ? '.rsm2-tile' : '.rsm2-row'
    await page.locator(locked).filter({ hasText: 'Тартар', visible: true }).click({ position: { x: 20, y: 20 } })
    const card = page.locator('.rsm2-modal')
    await trialButton(card).click()
    await expect(card).toHaveCount(0)
    await expectSubscribeWindow(page)
  })
}
