// @ts-check
// Часть А: каждая страница на компьютере и телефоне. Поведение, внешний вид и скорость раздельно.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { noBrokenImages, noJunkText, noSidewaysScroll, open, quiet, seePage, skipIfCaptcha, watch } from './helpers.js'

const pages = JSON.parse(readFileSync(new URL('./pages.json', import.meta.url), 'utf8'))
// Через сколько после перехода человек должен видеть страницу (а не заставку).
const BUDGET_MS = 4000

for (const p of pages) {
  test.describe(p.name, () => {
    test.beforeEach(async ({ page }) => { await quiet(page) })

    test(`${p.id}: открывается без ошибок`, async ({ page }) => {
      const log = watch(page)
      await open(page, p.path)
      await page.waitForTimeout(1500)
      skipIfCaptcha(log)
      expect(log.jsErrors, 'ошибки JavaScript').toEqual([])
      expect(log.badRequests, 'неудачные запросы').toEqual([])
      expect((await page.locator('body').innerText()).length, 'страница пустая').toBeGreaterThan(20)
    })

    test(`${p.id}: выглядит нормально`, async ({ page }, info) => {
      const log = watch(page)
      await open(page, p.path)
      skipIfCaptcha(log)
      if (p.h1) await expect(page.locator('h1').first()).toContainText(p.h1, { ignoreCase: true })
      expect(await page.title(), 'пустой заголовок вкладки').not.toBe('')
      await noSidewaysScroll(page)
      await noBrokenImages(page)
      await noJunkText(page)
      // Снимок для глаз: пустые провалы и наезды машина не видит.
      await page.screenshot({ path: `test-results/health-shots/${info.project.name}-${p.id}.png` })
    })

    if (p.speed) {
      test(`${p.id}: видна не позже ${BUDGET_MS / 1000} секунд`, async ({ page }, info) => {
        const log = watch(page)
        await page.goto(p.path, { waitUntil: 'commit' })
        const ms = await seePage(page, 30_000)
        skipIfCaptcha(log)
        info.annotations.push({ type: 'speed', description: `${info.project.name} ${p.id} ${ms}` })
        expect(ms, `заставка ушла только через ${ms} мс`).toBeLessThanOrEqual(BUDGET_MS)
      })
    }
  })
}
