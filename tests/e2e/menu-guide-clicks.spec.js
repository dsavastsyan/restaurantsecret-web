import { expect, test } from '@playwright/test'

// Подсказки меню перехватывают нажатия по всей странице. Окно согласия на cookie
// и плашка приложения должны при этом срабатывать с первого раза.

test.use({ serviceWorkers: 'block' })

const menu = {
  name: 'Тестовое меню',
  categories: [
    {
      name: 'Закуски',
      dishes: [{ id: 1, name: 'Хумус', per: 'portion', kcal: 200, protein: 10, fat: 8, carbs: 20 }],
    },
  ],
}

const isApiRequest = (url, suffix) => (
  url.hostname === 'restaurantsecret-api-staging.dsavastyan.workers.dev'
    || /^\/api(?:\/catalog)?\//.test(url.pathname)
) && url.pathname.endsWith(suffix)

async function openMenuAsNewVisitor(page) {
  await page.route((url) => isApiRequest(url, '/restaurants/test-menu/menu'), (route) => route.fulfill({ json: menu }))
  await page.route((url) => isApiRequest(url, '/restaurants/map'), (route) => route.fulfill({ json: { items: [] } }))
  await page.route((url) => url.pathname.endsWith('/analytics/event'), (route) => route.fulfill({ json: { ok: true } }))
  await page.goto('/restaurants/test-menu/menu')
}

const guide = (page, step) => page.locator(`.rsm2-guide--${step}`)
const consentStatus = (page) => page.evaluate(
  () => JSON.parse(localStorage.getItem('rs_consent_v1') || 'null')?.analytics ?? 'unset',
)

for (const [button, status] of [['Принять', 'granted'], ['Отклонить', 'denied']]) {
  test(`@smoke cookie button «${button}» works on the first click while the menu guide is open`, async ({ page }) => {
    // В preview-сборке аналитика выключена и окна согласия нет.
    test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), 'Нужен локальный dev-сервер')
    await openMenuAsNewVisitor(page)
    await expect(guide(page, 'filters')).toBeVisible()
    // Окно согласия появляется через 5 секунд.
    const banner = page.locator('.rs-banner')
    await expect(banner).toBeVisible({ timeout: 15_000 })

    await banner.getByRole('button', { name: button }).click()

    await expect(banner).toHaveCount(0)
    expect(await consentStatus(page)).toBe(status)
    // Подсказка осталась на своём шаге.
    await expect(guide(page, 'filters')).toBeVisible()
  })
}

test('@smoke app banner works on the first click while the menu guide is open', async ({ page }) => {
  await openMenuAsNewVisitor(page)
  await expect(guide(page, 'filters')).toBeVisible()
  const banner = page.locator('.rs-anyeat-banner')
  const download = banner.getByRole('link', { name: 'Скачать' })
  await expect(download).toBeVisible()

  // Сам переход по ссылке не нужен: проверяем, что нажатие дошло до неё
  // и подсказки его не отменили.
  await download.evaluate((link) => {
    window.__downloadClicks = []
    link.addEventListener('click', (event) => {
      window.__downloadClicks.push(event.defaultPrevented)
      event.preventDefault()
    })
  })
  await download.click()
  expect(await page.evaluate(() => window.__downloadClicks)).toEqual([false])
  await expect(guide(page, 'filters')).toBeVisible()

  await banner.getByRole('button', { name: 'Закрыть' }).click()
  await expect(banner).toHaveCount(0)
  await expect(guide(page, 'filters')).toBeVisible()
})

test('@smoke menu guide still goes through its three steps', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      updatedAt: new Date().toISOString(),
      policyVersion: 'cookies_v1_2026-01-16',
    }))
  })
  await openMenuAsNewVisitor(page)

  const title = page.getByRole('heading', { level: 1 })
  await expect(guide(page, 'filters')).toBeVisible()
  await title.click()
  await expect(guide(page, 'dish')).toBeVisible()
  await title.click()
  await expect(guide(page, 'restaurants')).toBeVisible()
  // Карточка третьего шага закрывает заголовок, поэтому жмём по её тексту.
  await guide(page, 'restaurants').locator('.rsm2-guide__text').first().click()
  await expect(page.locator('.rsm2-guide-scrim')).toHaveCount(0)
})

// Листать во время подсказок нельзя, поэтому каждая должна сама оказаться на экране.
for (const [width, height] of [[390, 664], [360, 560]]) {
  test(`menu guide cards fit a ${width}x${height} phone screen`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => {
      localStorage.setItem('rs_consent_v1', JSON.stringify({
        analytics: 'denied',
        updatedAt: new Date().toISOString(),
        policyVersion: 'cookies_v1_2026-01-16',
      }))
    })
    await openMenuAsNewVisitor(page)

    const title = page.getByRole('heading', { level: 1 })
    for (const step of ['filters', 'dish', 'restaurants']) {
      await expect(guide(page, step)).toBeInViewport({ ratio: 1 })
      if (step !== 'restaurants') await title.click({ force: true })
    }
  })
}

// Встроенные браузеры (Telegram) прячут свои панели при прокрутке, и окно
// становится выше. Прокрутка в ответ на это однажды зациклилась.
test('@smoke menu guide does not shake when scrolling changes the window height', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await page.addInitScript(() => {
    localStorage.setItem('rs_consent_v1', JSON.stringify({
      analytics: 'denied',
      updatedAt: new Date().toISOString(),
      policyVersion: 'cookies_v1_2026-01-16',
    }))
    window.__scrollCount = 0
    let extra = 0
    Object.defineProperty(window.visualViewport, 'height', { get: () => window.innerHeight + extra })
    window.addEventListener('scroll', () => {
      window.__scrollCount += 1
      const next = window.scrollY > 150 ? 90 : 0
      if (next === extra) return
      extra = next
      window.setTimeout(() => window.dispatchEvent(new Event('resize')), 50)
    })
  })
  await openMenuAsNewVisitor(page)

  await expect(guide(page, 'filters')).toBeInViewport({ ratio: 1 })
  await page.waitForTimeout(2000)
  expect(await page.evaluate(() => window.__scrollCount)).toBeLessThanOrEqual(2)
})
