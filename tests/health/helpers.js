// @ts-check
import { expect, test } from '@playwright/test'

/** Следит за ошибками страницы и неудачными запросами. */
export function watch(page) {
  const log = { jsErrors: [], badRequests: [], captcha: false }
  page.on('pageerror', (e) => log.jsErrors.push(e.message))
  page.on('response', (r) => {
    const status = r.status()
    if (status < 400) return
    const req = r.request()
    // Документ SPA-маршрута без своей HTML-копии отдаётся с кодом 404: это отдельный сценарий.
    if (req.resourceType() === 'document') return
    if (status === 403 && /restaurants|search/.test(r.url())) log.captcha = true
    log.badRequests.push(`${status} ${r.url().split('?')[0]}`)
  })
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText || ''
    if (why.includes('ERR_ABORTED')) return
    if (/mc\.yandex|sentry\.io|analytics/.test(r.url())) return
    log.badRequests.push(`${why} ${r.url().split('?')[0]}`)
  })
  return log
}

/** Ждёт, пока уйдёт заставка. Возвращает, через сколько мс человек увидел страницу. */
export async function seePage(page, timeout = 30_000) {
  await page.waitForFunction(() => {
    // Сразу после перехода заставки в документе ещё нет: это не «ушла», а «не появилась».
    if (document.readyState === 'loading') return false
    const root = document.getElementById('root')
    if (root && !root.innerText.trim()) return false
    const s = document.getElementById('rs-splash')
    // Пока страница разбирается, заставки в ней может ещё не быть: это не «уже видно».
    if (!s) return document.readyState !== 'loading'
    return s.classList.contains('rs-splash--hide') || getComputedStyle(s).display === 'none'
  }, null, { timeout })
  return Math.round(await page.evaluate(() => performance.now()))
}

export async function open(page, path) {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  const ms = await seePage(page)
  await page.waitForTimeout(600)
  return ms
}

/** Окна, которые всплывают поверх страницы и мешают нажимать. */
export async function quiet(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('rs_consent_v1', JSON.stringify({ necessary: true, analytics: false, marketing: false, timestamp: Date.now() }))
    } catch {}
    // Панель выбора персоны есть только на тестовом сайте и на телефоне закрывает кнопки.
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = '.preview-persona-panel { display: none !important; }'
      document.head.appendChild(style)
    })
  })
}

export async function dismissHints(page) {
  for (const name of ['Отклонить', 'Не сейчас', 'Да, это мой город']) {
    const b = page.getByRole('button', { name }).first()
    if (await b.isVisible().catch(() => false)) await b.click().catch(() => {})
  }
}

/** Проверку «не робот» не проходим: сценарий помечается непроверенным. */
export function skipIfCaptcha(log) {
  test.skip(log.captcha, 'Тестовый сайт попросил «я не робот», сценарий не проверен')
}

export async function noSidewaysScroll(page) {
  const wide = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth <= vw + 1) return []
    return [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > vw + 1)
      .slice(0, 5)
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`)
  })
  expect(wide, 'страница уезжает вбок').toEqual([])
}

export async function noBrokenImages(page) {
  const broken = await page.evaluate(() => [...document.images]
    .filter((i) => i.complete && i.naturalWidth === 0 && i.getClientRects().length && i.currentSrc)
    .map((i) => i.currentSrc.slice(0, 120)))
  expect(broken, 'битые картинки').toEqual([])
}

export async function noJunkText(page) {
  const text = await page.locator('body').innerText()
  const junk = text.match(/.{0,30}(\bundefined\b|\bNaN\b|\[object Object\]|\bnull\b).{0,30}/g) || []
  expect(junk, 'в тексте мусор вместо значения').toEqual([])
}

// Закрытое блюдо: на компьютере плитка, на телефоне строка; кнопка подписки есть в обеих.
export const dishesLocked = (page) => page.locator('.rsm2-paywall__cta, .rsm2-row__open-btn').filter({ visible: true })
// Именно <button>: у самой карточки тоже роль кнопки и тот же текст внутри.
export const dishesOpen = (page) => page.locator('button', { hasText: 'Как посчитали' }).filter({ visible: true })
